// The run itself: where the bearer stands, what the clock says, what a step
// costs and what it pays. Rendering reads this state and never writes it;
// input asks it to move. Movement is cell-to-cell with smooth interpolation
// so walls are absolute (no corner clipping) while motion still feels alive.

import { LEVELS, DIFFICULTIES, SCORE, PLAYER_SPEED, DASH_SPEED,
         SENTRY_SPEED, SENTRY_SIGHT, BASE_LANTERN } from './config.js';
import { generateLevel, neighbours, bfs, pathBetween, cellKey, DIR_BY_NAME } from './maze.js';

export function createRun(seed, difficultyName) {
  const difficulty = DIFFICULTIES[difficultyName] ?? DIFFICULTIES.explorer;
  return {
    seed, difficultyName, difficulty,
    phase: 'menu', // menu | playing | paused | levelComplete | gameOver | victory
    levelIndex: 0, score: 0, totalSteps: 0, totalGems: 0, elapsed: 0,
    hearts: difficulty.hearts, maxHearts: difficulty.hearts,
    toolsOwned: new Set(), lanternBonus: 0,
    level: null, message: '', messageUntil: 0, events: [],
  };
}

export function startLevel(run, levelIndex) {
  const def = LEVELS[levelIndex];
  const maze = generateLevel(def, run.seed, levelIndex);
  run.levelIndex = levelIndex;
  run.level = {
    def, maze,
    player: { x: maze.start.x, y: maze.start.y, px: maze.start.x, py: maze.start.y,
              fromX: maze.start.x, fromY: maze.start.y, moveT: 1, facing: 'right',
              invulnerable: 0, bump: 0 },
    queue: [],          // click-to-walk path, consumed cell by cell
    heldDir: null,
    explored: new Set(), chalk: new Set(), charted: 0,
    keysHeld: 0, gemsTaken: 0, steps: 0,
    secondsLeft: Math.round(def.seconds * run.difficulty.timeScale),
    stamina: 1, dashing: false,
    exitOpen: false, finished: false, shake: 0, flash: 0,
  };
  revealAround(run, maze.start.x, maze.start.y);
  run.phase = 'playing';
  say(run, `${def.name} — find ${def.keys} Sun Key${def.keys > 1 ? 's' : ''}, then the exit.`);
  return run.level;
}

export function say(run, text, seconds = 3.2) {
  run.message = text;
  run.messageUntil = run.elapsed + seconds;
  run.events.push({ type: 'say', text });
}

function emit(run, type, data = {}) { run.events.push({ type, ...data }); }

export function lanternRadius(run) {
  return BASE_LANTERN + run.lanternBonus;
}

// Charting: cells within lantern reach (through corridors, not through
// walls) join the map forever and pay a trickle of score, so exploring is
// never wasted even when a corridor turns out to be a dead end.
export function revealAround(run, cx, cy) {
  const { maze } = run.level;
  const reach = Math.ceil(lanternRadius(run));
  const { dist } = bfs(maze, { x: cx, y: cy });
  for (const [key, d] of dist) {
    if (d > reach || run.level.explored.has(key)) continue;
    run.level.explored.add(key);
    run.level.charted++;
    run.score += SCORE.chartPerCell;
  }
}

export function exploredPercent(run) {
  const { maze } = run.level;
  return Math.round((run.level.explored.size / (maze.cols * maze.rows)) * 100);
}

// Ask to step one cell. Returns true when the step began. A wall answers with
// a small bump (feel) and clears any click-to-walk queue (intent changed).
export function tryStep(run, dirName) {
  const level = run.level;
  const player = level.player;
  if (run.phase !== 'playing' || player.moveT < 1) return false;
  const dir = DIR_BY_NAME[dirName];
  player.facing = dirName;
  if (level.maze.walls[player.x][player.y][dirName]) {
    player.bump = 0.16;
    level.queue = [];
    emit(run, 'bump');
    return false;
  }
  player.fromX = player.x; player.fromY = player.y;
  player.x += dir.dx; player.y += dir.dy;
  player.moveT = 0;
  level.steps++; run.totalSteps++;
  level.chalk.add(cellKey(player.fromX, player.fromY));
  return true;
}

export function walkTo(run, target) {
  const level = run.level;
  if (!level.explored.has(cellKey(target.x, target.y))) {
    say(run, 'That corridor is not charted yet — walk it first.');
    return false;
  }
  const path = pathBetween(level.maze, level.player, target);
  if (path.length === 0) return false;
  level.queue = path;
  say(run, `Walking ${path.length} step${path.length > 1 ? 's' : ''}…`, 1.4);
  return true;
}

function arrive(run) {
  const level = run.level;
  const { maze, player } = level;
  revealAround(run, player.x, player.y);

  for (const gem of maze.gems) {
    if (!gem.taken && gem.x === player.x && gem.y === player.y) {
      gem.taken = true; level.gemsTaken++; run.totalGems++;
      run.score += SCORE.gem;
      emit(run, 'gem', { x: gem.x, y: gem.y });
      say(run, `Gem +${SCORE.gem} · ${level.gemsTaken}/${maze.gems.length} this depth`, 1.6);
    }
  }
  for (const key of maze.keys) {
    if (!key.taken && key.x === player.x && key.y === player.y) {
      key.taken = true; level.keysHeld++;
      run.score += SCORE.key;
      emit(run, 'key', { x: key.x, y: key.y });
      if (level.keysHeld >= maze.keys.length) {
        level.exitOpen = true;
        say(run, 'The exit portal flares open — run for the green light!');
        emit(run, 'exitOpen');
      } else {
        say(run, `Sun Key ${level.keysHeld}/${maze.keys.length} — the exit is still sealed.`);
      }
    }
  }
  for (const tool of maze.tools) {
    if (!tool.taken && tool.x === player.x && tool.y === player.y) {
      tool.taken = true;
      run.score += SCORE.tool;
      applyTool(run, tool.kind);
      emit(run, 'tool', { x: tool.x, y: tool.y, kind: tool.kind });
    }
  }
  for (const trap of maze.traps) {
    if (!trap.sprung && trap.x === player.x && trap.y === player.y) {
      trap.sprung = true;
      level.secondsLeft = Math.max(0, level.secondsLeft - 8);
      run.score = Math.max(0, run.score - SCORE.trapPenalty);
      level.shake = 0.35; level.flash = 0.3;
      emit(run, 'trap', { x: trap.x, y: trap.y });
      say(run, 'Thorn trap! −8 seconds. Chalk marks the safe way back.');
    }
  }
  if (player.x === maze.exit.x && player.y === maze.exit.y) {
    if (level.exitOpen) finishLevel(run);
    else say(run, `Sealed. ${maze.keys.length - level.keysHeld} Sun Key(s) still hide in the dark.`);
  }
}

function applyTool(run, kind) {
  if (kind === 'compass') {
    run.toolsOwned.add('compass');
    say(run, 'Key Compass found — watch it lean toward the nearest key.');
  } else if (kind === 'bright') {
    run.lanternBonus += 2;
    run.toolsOwned.add('bright');
    revealAround(run, run.level.player.x, run.level.player.y);
    say(run, 'Bright Wick — your lantern reaches farther now.');
  } else if (kind === 'hourglass') {
    run.level.secondsLeft += 25;
    run.toolsOwned.add('hourglass');
    say(run, 'Hourglass — +25 seconds on the clock.');
  } else if (kind === 'heart') {
    run.maxHearts = Math.min(6, run.maxHearts + 1);
    run.hearts = Math.min(run.maxHearts, run.hearts + 1);
    run.toolsOwned.add('heart');
    say(run, 'Ember Heart — a heart restored, and room for one more.');
  }
}

function finishLevel(run) {
  const level = run.level;
  level.finished = true;
  const bonus = Math.round(
    (SCORE.exitBase + level.secondsLeft * SCORE.perSecondLeft +
     run.hearts * SCORE.perHeartLeft) * run.difficulty.scoreScale);
  run.score += bonus;
  emit(run, 'levelComplete', { bonus });
  run.phase = run.levelIndex >= LEVELS.length - 1 ? 'victory' : 'levelComplete';
  run.lastBonus = bonus;
}

function hurtBySentry(run, sentry) {
  const level = run.level;
  const player = level.player;
  if (player.invulnerable > 0) return;
  run.hearts--;
  player.invulnerable = 2.2;
  level.shake = 0.5; level.flash = 0.45;
  level.secondsLeft = Math.max(0, level.secondsLeft - 5);
  sentry.stun = 2.5; sentry.path = [];
  emit(run, 'hurt', { x: player.x, y: player.y });
  if (run.hearts <= 0) {
    run.phase = 'gameOver';
    run.gameOverReason = 'A sentry snuffed the lantern.';
    emit(run, 'gameOver');
    return;
  }
  // Knocked back to the depth entrance: the map and chalk you earned stay,
  // which is what makes the retry a plan instead of a repeat.
  player.x = level.maze.start.x; player.y = level.maze.start.y;
  player.px = player.x; player.py = player.y;
  player.fromX = player.x; player.fromY = player.y; player.moveT = 1;
  level.queue = [];
  revealAround(run, player.x, player.y);
  say(run, `Caught! −1 heart, −5s. Back at the entrance — your map remembers.`);
}

// One simulation tick. dt is real seconds; everything timed in the game
// (clock, sentries, dash stamina, invulnerability) advances here and only
// here, so pause is simply "do not tick".
export function tick(run, dt) {
  if (run.phase !== 'playing') return;
  const level = run.level;
  const player = level.player;
  run.elapsed += dt;

  level.secondsLeft -= dt;
  if (level.secondsLeft <= 0) {
    level.secondsLeft = 0;
    run.phase = 'gameOver';
    run.gameOverReason = 'The clock ran out and the dark closed in.';
    emit(run, 'gameOver');
    return;
  }
  if (player.invulnerable > 0) player.invulnerable -= dt;
  if (player.bump > 0) player.bump -= dt;
  if (level.shake > 0) level.shake -= dt;
  if (level.flash > 0) level.flash -= dt;

  // Dash drains stamina; standing or walking refills it.
  const wantDash = level.dashing && level.stamina > 0.02;
  level.stamina = Math.max(0, Math.min(1,
    level.stamina + (wantDash && player.moveT < 1 ? -dt * 0.55 : dt * 0.4)));

  // Player interpolation between cells; arrival triggers pickups and traps.
  if (player.moveT < 1) {
    const speed = wantDash ? DASH_SPEED : PLAYER_SPEED;
    player.moveT = Math.min(1, player.moveT + dt * speed);
    const t = player.moveT;
    const ease = t * t * (3 - 2 * t);
    player.px = player.fromX + (player.x - player.fromX) * ease;
    player.py = player.fromY + (player.y - player.fromY) * ease;
    if (player.moveT >= 1) { player.px = player.x; player.py = player.y; arrive(run); }
  } else if (level.queue.length > 0) {
    const next = level.queue[0];
    const dir = Object.keys(DIR_BY_NAME).find((name) =>
      player.x + DIR_BY_NAME[name].dx === next.x && player.y + DIR_BY_NAME[name].dy === next.y);
    if (dir && tryStep(run, dir)) level.queue.shift();
    else level.queue = [];
  } else if (level.heldDir) {
    tryStep(run, level.heldDir);
  }

  tickSentries(run, dt);
}

function tickSentries(run, dt) {
  const level = run.level;
  const { maze, player } = level;
  const speed = SENTRY_SPEED * run.difficulty.sentrySpeed;
  for (const sentry of maze.sentries) {
    if (sentry.stun > 0) { sentry.stun -= dt; continue; }
    sentry.repath -= dt;
    const hunting = Math.abs(sentry.x - player.x) + Math.abs(sentry.y - player.y) <= SENTRY_SIGHT
      && bfs(maze, sentry).dist.get(cellKey(player.x, player.y)) <= SENTRY_SIGHT;
    if (sentry.repath <= 0) {
      sentry.repath = 0.45;
      if (hunting) {
        sentry.path = pathBetween(maze, sentry, player);
      } else if (sentry.path.length === 0) {
        // Patrol: wander to a nearby junction, then drift back toward home.
        const near = neighbours(maze, sentry.x, sentry.y);
        const drift = Math.abs(sentry.x - sentry.home.x) + Math.abs(sentry.y - sentry.home.y) > 6
          ? pathBetween(maze, sentry, sentry.home)
          : [];
        sentry.path = drift.length > 0 ? drift
          : (near.length ? [near[Math.floor(Math.random() * near.length)]] : []);
      }
    }
    if (sentry.path.length > 0) {
      const target = sentry.path[0];
      const dx = target.x - sentry.px, dy = target.y - sentry.py;
      const dist = Math.hypot(dx, dy);
      const step = dt * speed * (hunting ? 1 : 0.55);
      if (dist <= step) {
        sentry.px = target.x; sentry.py = target.y;
        sentry.x = target.x; sentry.y = target.y;
        sentry.path.shift();
      } else {
        sentry.px += (dx / dist) * step;
        sentry.py += (dy / dist) * step;
      }
    }
    if (Math.hypot(sentry.px - player.px, sentry.py - player.py) < 0.45) {
      hurtBySentry(run, sentry);
      if (run.phase !== 'playing') return;
    }
  }
}

// Where the compass leans: nearest untaken key, else the exit. Null until
// the compass is found — the tool has to be earned before it helps.
export function compassTarget(run) {
  if (!run.toolsOwned.has('compass') || !run.level) return null;
  const { maze, player } = run.level;
  const { dist } = bfs(maze, player);
  let best = null, bestD = Infinity;
  for (const key of maze.keys) {
    if (key.taken) continue;
    const d = dist.get(cellKey(key.x, key.y)) ?? Infinity;
    if (d < bestD) { bestD = d; best = key; }
  }
  return best ?? maze.exit;
}

export function objectives(run) {
  const level = run.level;
  if (!level) return [];
  const { maze } = level;
  return [
    { done: level.keysHeld >= maze.keys.length,
      text: `Sun Keys ${level.keysHeld}/${maze.keys.length} — exit ${level.exitOpen ? 'open' : 'sealed'}` },
    { done: level.gemsTaken >= maze.gems.length,
      text: `Gems ${level.gemsTaken}/${maze.gems.length} (+${SCORE.gem} each)` },
    { done: exploredPercent(run) >= 80,
      text: `Chart the depth — ${exploredPercent(run)}% mapped` },
    { done: run.phase === 'levelComplete' || run.phase === 'victory',
      text: level.exitOpen ? 'Reach the green exit portal' : 'Open the exit, then reach it' },
  ];
}
