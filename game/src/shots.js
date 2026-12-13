// Deterministic staged states for screenshots (?shot=cover|start|deep|win).
// Each one is a real run of the real game — same generator, same state,
// same renderer — walked to an honest mid-run moment by charting the route
// the bearer would have taken, collecting what lies on it, and freezing the
// clock. No mock-ups: if the game changes, the shots change with it.

import { startLevel, revealAround } from './state.js';
import { pathBetween, cellKey } from './maze.js';

function walkRoute(run, cells) {
  const level = run.level;
  for (const cell of cells) {
    level.chalk.add(cellKey(cell.x, cell.y));
    revealAround(run, cell.x, cell.y);
  }
  const last = cells[cells.length - 1];
  if (last) {
    level.player.x = last.x; level.player.y = last.y;
    level.player.px = last.x; level.player.py = last.y;
    level.player.fromX = last.x; level.player.fromY = last.y;
    level.player.moveT = 1;
  }
}

function collectOnRoute(run, cells) {
  const level = run.level;
  const onRoute = new Set(cells.map((c) => cellKey(c.x, c.y)));
  for (const gem of level.maze.gems) {
    if (!gem.taken && onRoute.has(cellKey(gem.x, gem.y))) {
      gem.taken = true; level.gemsTaken++; run.totalGems++;
    }
  }
}

function takeKey(run, index) {
  const level = run.level;
  const key = level.maze.keys[index];
  if (!key || key.taken) return [];
  const route = pathBetween(level.maze, level.maze.start, key);
  walkRoute(run, route);
  collectOnRoute(run, route);
  key.taken = true;
  level.keysHeld++;
  return route;
}

function stageMidRun(run, levelIndex, { keysToTake, progress, secondsLeft, score, steps, hearts }) {
  startLevel(run, levelIndex);
  const level = run.level;
  let route = [];
  for (let i = 0; i < keysToTake; i++) route = route.concat(takeKey(run, i));
  // Then head for the exit and stop part-way: a run in progress, not a pose.
  const toExit = pathBetween(level.maze, level.player, level.maze.exit);
  const leg = toExit.slice(0, Math.max(2, Math.floor(toExit.length * progress)));
  walkRoute(run, leg);
  collectOnRoute(run, leg);
  route = route.concat(leg);
  // Chart a couple of side branches so the minimap looks explored, not traced.
  for (const gem of level.maze.gems.slice(0, 3)) {
    walkRoute(run, pathBetween(level.maze, level.player, gem).slice(0, 4));
  }
  const back = pathBetween(level.maze, level.player, leg[leg.length - 1] ?? level.maze.start);
  walkRoute(run, back);
  level.player.facing = 'right';
  level.secondsLeft = secondsLeft;
  level.steps = steps;
  run.totalSteps = steps;
  run.score = score;
  run.hearts = hearts;
  level.exitOpen = level.keysHeld >= level.maze.keys.length;
  // Post a sentry a few cells ahead on the road to the exit, in lantern light.
  const ahead = toExit[Math.min(toExit.length - 1, leg.length + 3)];
  const sentry = level.maze.sentries[0];
  if (sentry && ahead) {
    sentry.x = ahead.x; sentry.y = ahead.y;
    sentry.px = ahead.x; sentry.py = ahead.y;
    sentry.home = { x: ahead.x, y: ahead.y };
    revealAround(run, ahead.x, ahead.y);
  }
  run.events = [];
  run.message = level.exitOpen
    ? 'The exit portal flares open — run for the green light!'
    : `Sun Key ${level.keysHeld}/${level.maze.keys.length} — the exit is still sealed.`;
  run.messageUntil = Number.POSITIVE_INFINITY;
  return route;
}

export function applyShot(run, shot) {
  if (shot === 'start') {
    startLevel(run, 0);
    const level = run.level;
    walkRoute(run, level.maze.solution.slice(0, 9));
    level.player.x = level.maze.start.x; level.player.y = level.maze.start.y;
    level.player.px = level.maze.start.x; level.player.py = level.maze.start.y;
    run.phase = 'menu';
    run.score = 0; level.steps = 0; run.totalSteps = 0;
    run.message = ''; run.events = [];
    return true;
  }
  if (shot === 'cover') {
    run.toolsOwned.add('compass');
    stageMidRun(run, 1, { keysToTake: 1, progress: 0.45, secondsLeft: 84,
                          score: 1840, steps: 96, hearts: 3 });
    run.phase = 'playing';
    return true;
  }
  if (shot === 'deep') {
    run.toolsOwned.add('compass');
    run.toolsOwned.add('bright');
    run.lanternBonus = 2;
    stageMidRun(run, 3, { keysToTake: 3, progress: 0.62, secondsLeft: 47,
                          score: 6420, steps: 231, hearts: 2 });
    run.phase = 'playing';
    return true;
  }
  if (shot === 'win') {
    run.toolsOwned.add('compass');
    run.toolsOwned.add('bright');
    run.lanternBonus = 2;
    stageMidRun(run, 2, { keysToTake: 2, progress: 0.9, secondsLeft: 63,
                          score: 5980, steps: 188, hearts: 3 });
    run.lastBonus = 1238;
    run.score += run.lastBonus;
    run.phase = 'levelComplete';
    run.message = ''; run.events = [];
    return true;
  }
  return false;
}
