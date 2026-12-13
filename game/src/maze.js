// Maze growing and maze questions. A maze is cells with walls between them;
// carving uses an iterative recursive-backtracker (long, winding corridors
// with honest dead ends), then a few walls are braided open so a sentry can
// be looped around instead of cornering you. Placement is the design: keys
// go in far dead ends, gems reward detours, traps guard shortcuts, and the
// exit is the cell farthest from where you start — never a lucky guess.

import { makeRng, levelSeed, randInt, shuffle, pickSpread } from './random.js';

export const DIRS = [
  { name: 'up', dx: 0, dy: -1 },
  { name: 'right', dx: 1, dy: 0 },
  { name: 'down', dx: 0, dy: 1 },
  { name: 'left', dx: -1, dy: 0 },
];
export const DIR_BY_NAME = Object.fromEntries(DIRS.map((d) => [d.name, d]));

export function cellKey(x, y) { return `${x},${y}`; }

function carveCells(cols, rows, rng) {
  // walls[x][y] = {up,right,down,left} booleans, true = wall stands.
  const walls = Array.from({ length: cols }, () =>
    Array.from({ length: rows }, () => ({ up: true, right: true, down: true, left: true })));
  const seen = Array.from({ length: cols }, () => new Array(rows).fill(false));
  const stack = [{ x: 0, y: rows - 1 }];
  seen[0][rows - 1] = true;
  while (stack.length > 0) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !seen[nx][ny];
    });
    if (options.length === 0) { stack.pop(); continue; }
    const dir = options[randInt(rng, options.length)];
    const nx = cur.x + dir.dx, ny = cur.y + dir.dy;
    walls[cur.x][cur.y][dir.name] = false;
    walls[nx][ny][opposite(dir.name)] = false;
    seen[nx][ny] = true;
    stack.push({ x: nx, y: ny });
  }
  return walls;
}

function opposite(name) {
  return { up: 'down', down: 'up', left: 'right', right: 'left' }[name];
}

// Knock out a few interior walls that join two already-connected cells,
// turning some dead ends into loops. Never opens the outer border.
function braidLoops(walls, cols, rows, loops, rng) {
  let opened = 0, guard = 0;
  while (opened < loops && guard++ < loops * 60) {
    const x = randInt(rng, cols), y = randInt(rng, rows);
    const dir = DIRS[randInt(rng, DIRS.length)];
    const nx = x + dir.dx, ny = y + dir.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!walls[x][y][dir.name]) continue;
    // Only braid where it relieves a dead end or a long forced corridor.
    if (degree(walls, x, y) > 2 && degree(walls, nx, ny) > 2) continue;
    walls[x][y][dir.name] = false;
    walls[nx][ny][opposite(dir.name)] = false;
    opened++;
  }
}

export function degree(walls, x, y) {
  const w = walls[x][y];
  return (w.up ? 0 : 1) + (w.right ? 0 : 1) + (w.down ? 0 : 1) + (w.left ? 0 : 1);
}

export function neighbours(maze, x, y) {
  const out = [];
  for (const d of DIRS) {
    if (maze.walls[x][y][d.name]) continue;
    out.push({ x: x + d.dx, y: y + d.dy, dir: d.name });
  }
  return out;
}

// Breadth-first distances + parents from a cell: the one tool behind exit
// placement, key placement, sentry hunting and click-to-walk.
export function bfs(maze, from) {
  const dist = new Map([[cellKey(from.x, from.y), 0]]);
  const parent = new Map();
  const queue = [from];
  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const d = dist.get(cellKey(cur.x, cur.y));
    for (const next of neighbours(maze, cur.x, cur.y)) {
      const k = cellKey(next.x, next.y);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      parent.set(k, cur);
      queue.push(next);
    }
  }
  return { dist, parent };
}

export function pathBetween(maze, from, to) {
  const { parent, dist } = bfs(maze, from);
  if (!dist.has(cellKey(to.x, to.y))) return [];
  const path = [];
  let cur = to;
  while (cur && !(cur.x === from.x && cur.y === from.y)) {
    path.push({ x: cur.x, y: cur.y });
    cur = parent.get(cellKey(cur.x, cur.y));
  }
  return path.reverse();
}

function farthestCell(maze, dist, exclude) {
  let best = null, bestD = -1;
  for (let x = 0; x < maze.cols; x++) {
    for (let y = 0; y < maze.rows; y++) {
      if (exclude.has(cellKey(x, y))) continue;
      const d = dist.get(cellKey(x, y)) ?? -1;
      if (d > bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

// Grow one depth: layout first, then hide things in it by distance so the
// run has a shape — keys far and off the direct line, tools mid-maze,
// gems in dead ends, traps where a shortcut tempts you, sentries posted
// between you and what you want.
export function generateLevel(levelDef, runSeed, levelIndex) {
  const rng = makeRng(levelSeed(runSeed, levelIndex));
  const { cols, rows } = levelDef;
  const walls = carveCells(cols, rows, rng);
  braidLoops(walls, cols, rows, levelDef.loops, rng);
  const maze = { cols, rows, walls };

  const start = { x: 0, y: rows - 1 };
  const fromStart = bfs(maze, start);
  const taken = new Set([cellKey(start.x, start.y)]);
  const exit = farthestCell(maze, fromStart.dist, taken);
  taken.add(cellKey(exit.x, exit.y));
  const solution = pathBetween(maze, start, exit);
  const onSolution = new Set(solution.map((c) => cellKey(c.x, c.y)));

  const deadEnds = [];
  const openCells = [];
  for (let x = 0; x < cols; x++) {
    for (let y = 0; y < rows; y++) {
      if (taken.has(cellKey(x, y))) continue;
      const cell = { x, y, dist: fromStart.dist.get(cellKey(x, y)) ?? 0 };
      openCells.push(cell);
      if (degree(walls, x, y) === 1) deadEnds.push(cell);
    }
  }
  const byFar = (a, b) => b.dist - a.dist;

  // Keys: the farthest dead ends first, off the solution line when possible,
  // so each key is a deliberate expedition rather than a toll on the road.
  const keyPool = deadEnds.filter((c) => !onSolution.has(cellKey(c.x, c.y))).sort(byFar);
  const keyFallback = openCells.filter((c) => !onSolution.has(cellKey(c.x, c.y))).sort(byFar);
  const keys = [];
  for (const cell of [...pickSpread(rng, keyPool, levelDef.keys),
                      ...pickSpread(rng, keyFallback, levelDef.keys)]) {
    if (keys.length >= levelDef.keys) break;
    if (taken.has(cellKey(cell.x, cell.y))) continue;
    keys.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cellKey(cell.x, cell.y));
  }

  // Tools: mid-distance dead ends — a detour you choose, not a tax you pay.
  const midPool = deadEnds
    .filter((c) => !taken.has(cellKey(c.x, c.y)))
    .sort((a, b) => Math.abs(a.dist - solution.length * 0.55) - Math.abs(b.dist - solution.length * 0.55));
  const tools = [];
  for (const kind of levelDef.tools) {
    const cell = pickSpread(rng, midPool.filter((c) => !taken.has(cellKey(c.x, c.y))), 1)[0];
    if (!cell) break;
    tools.push({ x: cell.x, y: cell.y, kind, taken: false });
    taken.add(cellKey(cell.x, cell.y));
  }

  // Gems: dead ends first (the consolation prize that teaches exploring),
  // then anywhere off the start's doorstep.
  const gemPool = shuffle(rng, deadEnds.filter((c) => !taken.has(cellKey(c.x, c.y))));
  const gemFill = shuffle(rng, openCells.filter((c) => !taken.has(cellKey(c.x, c.y)) && c.dist > 3));
  const gems = [];
  for (const cell of [...gemPool, ...gemFill]) {
    if (gems.length >= levelDef.gems) break;
    if (taken.has(cellKey(cell.x, cell.y))) continue;
    gems.push({ x: cell.x, y: cell.y, taken: false });
    taken.add(cellKey(cell.x, cell.y));
  }

  // Traps: on or beside the solution line, past the opening stretch, so the
  // fastest route is the dangerous one and the safe route costs clock.
  const trapPool = shuffle(rng, solution.filter((c, i) =>
    i > 4 && i < solution.length - 2 && !taken.has(cellKey(c.x, c.y))));
  const traps = [];
  for (const cell of trapPool) {
    if (traps.length >= levelDef.traps) break;
    if (traps.some((t) => Math.abs(t.x - cell.x) + Math.abs(t.y - cell.y) < 3)) continue;
    traps.push({ x: cell.x, y: cell.y, sprung: false });
    taken.add(cellKey(cell.x, cell.y));
  }

  // Sentries: posted far from the start, spread apart, preferring junctions
  // they can patrol out of. Their home cell is their patrol anchor.
  const sentryPool = openCells
    .filter((c) => !taken.has(cellKey(c.x, c.y)) && c.dist > solution.length * 0.35)
    .sort((a, b) => (degree(walls, b.x, b.y) - degree(walls, a.x, a.y)) || byFar(a, b));
  const sentries = [];
  for (const cell of pickSpread(rng, sentryPool, levelDef.sentries * 3)) {
    if (sentries.length >= levelDef.sentries) break;
    if (sentries.some((s) => Math.abs(s.home.x - cell.x) + Math.abs(s.home.y - cell.y) < 5)) continue;
    sentries.push({
      home: { x: cell.x, y: cell.y }, x: cell.x, y: cell.y,
      px: cell.x, py: cell.y, path: [], repath: 0, stun: 0, phase: rng() * Math.PI * 2,
    });
  }

  return { ...maze, start, exit, solution, keys, tools, gems, traps, sentries, rngState: rng };
}
