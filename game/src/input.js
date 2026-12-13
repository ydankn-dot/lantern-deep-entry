// Keyboard, mouse and touch, translated into intentions. This module never
// moves the player itself: it sets heldDir / dashing on the level and calls
// back for pause, restart and click-to-walk, so state.js stays the only
// place where a step is judged legal.

const KEY_DIRS = {
  ArrowUp: 'up', KeyW: 'up',
  ArrowRight: 'right', KeyD: 'right',
  ArrowDown: 'down', KeyS: 'down',
  ArrowLeft: 'left', KeyA: 'left',
};

export function bindInput({ canvas, getRun, geometry, onAction, onWalkTo }) {
  const held = new Set();

  function refreshHeld() {
    const level = getRun().level;
    if (!level) return;
    const dirs = [...held].map((code) => KEY_DIRS[code]).filter(Boolean);
    level.heldDir = dirs[dirs.length - 1] ?? null;
    level.dashing = held.has('ShiftLeft') || held.has('ShiftRight');
    if (level.heldDir) level.queue = []; // hands on keys cancel click-walking
  }

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS[event.code] || event.code.startsWith('Shift')) {
      held.add(event.code);
      refreshHeld();
      if (event.code.startsWith('Arrow')) event.preventDefault();
      return;
    }
    if (event.code === 'KeyP' || event.code === 'Escape') onAction('pause');
    else if (event.code === 'KeyR') onAction('restart');
    else if (event.code === 'KeyM') onAction('sound');
    else if (event.code === 'Enter' || event.code === 'Space') onAction('confirm');
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
    refreshHeld();
  });
  window.addEventListener('blur', () => { held.clear(); refreshHeld(); });

  canvas.addEventListener('click', (event) => {
    const run = getRun();
    if (!run.level || run.phase !== 'playing') return;
    const rect = canvas.getBoundingClientRect();
    const px = ((event.clientX - rect.left) / rect.width) * canvas.width;
    const py = ((event.clientY - rect.top) / rect.height) * canvas.height;
    const geo = geometry();
    if (!geo) return;
    const x = Math.floor((px - geo.ox) / geo.cell);
    const y = Math.floor((py - geo.oy) / geo.cell);
    const { maze } = run.level;
    if (x >= 0 && y >= 0 && x < maze.cols && y < maze.rows) onWalkTo({ x, y });
  });

  for (const button of document.querySelectorAll('#touch-pad button')) {
    const dir = button.dataset.dir;
    const press = (event) => {
      event.preventDefault();
      const run = getRun();
      if (run.level) { run.level.heldDir = dir; run.level.queue = []; }
    };
    const release = () => {
      const run = getRun();
      if (run.level && run.level.heldDir === dir) run.level.heldDir = null;
    };
    button.addEventListener('pointerdown', press);
    button.addEventListener('pointerup', release);
    button.addEventListener('pointerleave', release);
    button.addEventListener('pointercancel', release);
  }
}
