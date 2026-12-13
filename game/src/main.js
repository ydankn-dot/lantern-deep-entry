// Bootstrap and the frame loop. Owns the DOM (HUD, panels, overlay), feeds
// real elapsed time into state.tick, drains state events into sound and
// toasts, and asks render.js to draw. With ?shot=… the run is staged by
// shots.js and frozen, which is how the entry screenshots were taken.

import { LEVELS, TOOL_INFO } from './config.js';
import { createRun, startLevel, tick, objectives, exploredPercent, compassTarget, walkTo } from './state.js';
import { drawBoard, drawMinimap, drawCompass, boardGeometry } from './render.js';
import { bindInput } from './input.js';
import { playCue, setMuted, isMuted, footstep } from './audio.js';
import { applyShot } from './shots.js';

const $ = (id) => document.getElementById(id);
const board = $('board');
const boardCtx = board.getContext('2d');
const minimapCtx = $('minimap').getContext('2d');
const compassCtx = $('compass').getContext('2d');

const params = new URLSearchParams(location.search);
const shot = params.get('shot');
let seed = Number(params.get('seed')) || 1207;
let difficulty = 'explorer';
let run = createRun(seed, difficulty);
let lastGeometry = null;
let lastSteps = 0;

function formatClock(seconds) {
  const total = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

function refreshHud() {
  const level = run.level;
  if (!level) return;
  $('level-name').textContent =
    `Level ${run.levelIndex + 1} of ${LEVELS.length} · ${level.def.name} · ${run.difficulty.label}`;
  const clock = $('hud-time');
  clock.textContent = formatClock(level.secondsLeft);
  clock.classList.toggle('danger', level.secondsLeft <= 20 && run.phase === 'playing');
  $('hud-score').textContent = run.score.toLocaleString('en-US');
  $('hud-steps').textContent = level.steps;
  $('hud-gems').textContent = `${level.gemsTaken}/${level.maze.gems.length}`;
  $('hud-keys').textContent = `${level.keysHeld}/${level.maze.keys.length}`;
  $('hud-hearts').textContent = '♥'.repeat(Math.max(0, run.hearts)) +
    '♡'.repeat(Math.max(0, run.maxHearts - run.hearts));
  $('map-percent').textContent = `${exploredPercent(run)}% charted`;
  $('stamina-fill').style.width = `${Math.round(level.stamina * 100)}%`;
  $('seed-value').textContent = run.seed;

  $('objectives').innerHTML = objectives(run)
    .map((o) => `<li class="${o.done ? 'done' : ''}">${o.text}</li>`).join('');
  const toolRows = Object.entries(TOOL_INFO).map(([kind, info]) => {
    const owned = run.toolsOwned.has(kind);
    return `<li class="${owned ? '' : 'locked'}"><b>${info.icon} ${info.name}</b> — ` +
      `${owned ? info.blurb : 'still hidden in a dead end'}</li>`;
  });
  $('tools').innerHTML = toolRows.join('');

  const target = compassTarget(run);
  drawCompass(compassCtx, $('compass'), run, target);
  $('compass-text').textContent = !run.toolsOwned.has('compass')
    ? 'Find a compass and it will lean toward the nearest key.'
    : run.level.exitOpen
      ? 'All keys held — the compass leans toward the exit.'
      : 'The compass leans toward the nearest Sun Key.';

  const toast = $('toast');
  const showToast = run.message && (shot ? true : run.elapsed < run.messageUntil);
  toast.textContent = showToast ? run.message : '';
  toast.classList.toggle('show', Boolean(showToast));
}

function showOverlay(kind) {
  const overlay = $('overlay');
  const title = $('overlay-title');
  const text = $('overlay-text');
  const kicker = $('overlay-kicker');
  const stats = $('overlay-stats');
  const startButton = $('btn-start');
  $('difficulty-row').style.display = kind === 'menu' ? '' : 'none';
  $('btn-seed').style.display = kind === 'menu' ? '' : 'none';

  if (kind === 'menu') {
    kicker.textContent = 'Five depths · one lantern · one way out';
    title.innerHTML = 'Find the Sun Keys.<br>Outrun the dark.';
    text.textContent = 'Every depth hides its keys in dead ends worth the detour. Gather them, ' +
      'open the glowing exit, and leave before the clock — or a sentry — catches you. ' +
      'Your map fills in as you walk; chalk remembers where you have been.';
    stats.textContent = '';
    startButton.textContent = 'Light the lantern';
  } else if (kind === 'paused') {
    kicker.textContent = 'The lantern rests';
    title.textContent = 'Paused';
    text.textContent = 'The sentries wait with you. The clock does too.';
    stats.textContent = `Score ${run.score.toLocaleString('en-US')} · ${exploredPercent(run)}% charted`;
    startButton.textContent = 'Keep walking';
  } else if (kind === 'levelComplete') {
    kicker.textContent = `${run.level.def.name} — escaped`;
    title.textContent = 'Depth cleared!';
    text.textContent = 'The portal closes behind you and the stairs go down. ' +
      'The next depth is larger, darker, and better guarded.';
    stats.textContent = `Exit bonus +${run.lastBonus} · Score ${run.score.toLocaleString('en-US')} · ` +
      `${formatClock(run.level.secondsLeft)} to spare · ${run.level.steps} steps`;
    startButton.textContent = `Descend to ${LEVELS[run.levelIndex + 1].name}`;
  } else if (kind === 'victory') {
    kicker.textContent = 'All five depths escaped';
    title.textContent = 'You outran the dark.';
    text.textContent = 'Every Sun Key found, every portal opened, one lantern still lit. ' +
      'Try Peril, or a new seed — the maze is never the same twice.';
    stats.textContent = `Final score ${run.score.toLocaleString('en-US')} · ${run.totalSteps} steps · ` +
      `${run.totalGems} gems · ${run.hearts} hearts left`;
    startButton.textContent = 'Run it again';
  } else if (kind === 'gameOver') {
    kicker.textContent = run.level.def.name;
    title.textContent = 'The lantern goes out.';
    text.textContent = `${run.gameOverReason} Your map and chalk survive the retry — ` +
      'the second attempt is a plan, not a repeat.';
    stats.textContent = `Score ${run.score.toLocaleString('en-US')} · reached depth ${run.levelIndex + 1} · ` +
      `${exploredPercent(run)}% charted`;
    startButton.textContent = 'Relight and retry';
  }
  overlay.hidden = false;
}

function hideOverlay() { $('overlay').hidden = true; }

function newRun() {
  run = createRun(seed, difficulty);
  startLevel(run, 0);
  hideOverlay();
  lastSteps = 0;
}

function drainEvents() {
  for (const event of run.events.splice(0)) {
    playCue(event.type);
    if (event.type === 'levelComplete') showOverlay(run.phase === 'victory' ? 'victory' : 'levelComplete');
    if (event.type === 'gameOver') showOverlay('gameOver');
  }
  if (run.level && run.level.steps !== lastSteps) {
    lastSteps = run.level.steps;
    footstep();
  }
}

function onAction(action) {
  if (action === 'pause') {
    if (run.phase === 'playing') { run.phase = 'paused'; showOverlay('paused'); }
    else if (run.phase === 'paused') { run.phase = 'playing'; hideOverlay(); }
  } else if (action === 'restart') {
    if (run.phase === 'playing' || run.phase === 'paused' || run.phase === 'gameOver') {
      const keepScore = run.score;
      const keepTools = run.toolsOwned;
      const keepBonus = run.lanternBonus;
      startLevel(run, run.levelIndex);
      run.score = keepScore; run.toolsOwned = keepTools; run.lanternBonus = keepBonus;
      run.hearts = Math.max(run.hearts, 1);
      hideOverlay();
    }
  } else if (action === 'sound') {
    setMuted(!isMuted());
    $('btn-sound').textContent = isMuted() ? 'Sound off' : 'Sound on';
  } else if (action === 'confirm') {
    if (!$('overlay').hidden) $('btn-start').click();
  }
}

$('btn-start').addEventListener('click', () => {
  if (run.phase === 'menu' || run.phase === 'victory') newRun();
  else if (run.phase === 'paused') { run.phase = 'playing'; hideOverlay(); }
  else if (run.phase === 'levelComplete') { startLevel(run, run.levelIndex + 1); hideOverlay(); }
  else if (run.phase === 'gameOver') {
    run.hearts = run.difficulty.hearts;
    startLevel(run, run.levelIndex);
    hideOverlay();
  }
});
$('btn-pause').addEventListener('click', () => onAction('pause'));
$('btn-restart').addEventListener('click', () => onAction('restart'));
$('btn-sound').addEventListener('click', () => onAction('sound'));
$('btn-seed').addEventListener('click', () => {
  seed = 1000 + Math.floor(Math.random() * 9000);
  run = createRun(seed, difficulty);
  startLevel(run, 0);
  run.phase = 'menu';
  showOverlay('menu');
});
for (const button of document.querySelectorAll('#difficulty-row button')) {
  button.addEventListener('click', () => {
    difficulty = button.dataset.difficulty;
    for (const other of document.querySelectorAll('#difficulty-row button')) {
      other.classList.toggle('chosen', other === button);
    }
    run = createRun(seed, difficulty);
    startLevel(run, 0);
    run.phase = 'menu';
  });
}

bindInput({
  canvas: board,
  getRun: () => run,
  geometry: () => lastGeometry,
  onAction,
  onWalkTo: (cell) => walkTo(run, cell),
});

// Opening state: a staged shot, or the menu over a freshly grown first depth
// so the maze is already there behind the card.
startLevel(run, 0);
if (shot && applyShot(run, shot)) {
  if (run.phase === 'menu') showOverlay('menu');
  else if (run.phase === 'levelComplete') showOverlay('levelComplete');
  else hideOverlay();
} else {
  run.phase = 'menu';
  showOverlay('menu');
}
run.events = [];

let previousMs = performance.now();
function frame(nowMs) {
  const dt = Math.min(0.05, (nowMs - previousMs) / 1000);
  previousMs = nowMs;
  if (!shot) {
    tick(run, dt);
    drainEvents();
  }
  if (run.level) {
    lastGeometry = drawBoard(boardCtx, board, run, shot ? 4200 : nowMs);
    drawMinimap(minimapCtx, $('minimap'), run);
    refreshHud();
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
