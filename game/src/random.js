// Deterministic randomness. A seed fully decides a run: the same seed grows
// the same five mazes, hides the same keys and wakes the same sentries, on
// every machine. Nothing in the game reads the clock or Math.random for
// layout — only for sparkle, which never changes what is true.

// mulberry32: small, fast, good enough for maze carving, and identical in
// every JS engine because it only uses 32-bit integer ops.
export function makeRng(seed) {
  let state = (seed >>> 0) || 1;
  return function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Fold a level number into the run seed so depths differ but stay stable.
export function levelSeed(runSeed, levelIndex) {
  let h = (runSeed >>> 0) ^ Math.imul(levelIndex + 1, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h ^= h >>> 13;
  return h >>> 0;
}

export function randInt(rng, n) {
  return Math.floor(rng() * n);
}

export function shuffle(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = randInt(rng, i + 1);
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Pick `count` distinct items, preferring the front of an already-ranked list
// but with seeded jitter so two runs of one seed still match exactly.
export function pickSpread(rng, ranked, count) {
  const pool = ranked.slice();
  const chosen = [];
  while (chosen.length < count && pool.length > 0) {
    const windowSize = Math.min(pool.length, Math.max(3, Math.ceil(pool.length / 2)));
    const index = randInt(rng, windowSize);
    chosen.push(pool.splice(index, 1)[0]);
  }
  return chosen;
}
