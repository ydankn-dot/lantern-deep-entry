// Lantern Deep — the five depths and the three ways to walk them.
// Everything balance-shaped lives here so the rest of the code reads as rules,
// not numbers: maze size, clock, keys, sentries, traps and the palette that
// makes each depth read differently at a glance.

export const TILE = 40; // board pixels per maze cell at the design size

export const DIFFICULTIES = {
  story:   { label: 'Story',    timeScale: 1.45, sentrySpeed: 0.62, hearts: 4, scoreScale: 0.8 },
  explorer:{ label: 'Explorer', timeScale: 1.0,  sentrySpeed: 0.85, hearts: 3, scoreScale: 1.0 },
  peril:   { label: 'Peril',    timeScale: 0.78, sentrySpeed: 1.12, hearts: 3, scoreScale: 1.6 },
};

// cols/rows count maze cells (walls live between cells, so the drawn grid is
// 2*cols+1 by 2*rows+1 tiles). Later depths are bigger, need more keys, and
// braid more loops in — loops help you dodge a sentry and hurt your sense of
// "the one true corridor", which is the trade each depth is about.
export const LEVELS = [
  {
    name: 'Ember Hollow', cols: 11, rows: 8, seconds: 120, keys: 1,
    gems: 8, sentries: 1, traps: 3, loops: 3, tools: ['compass'],
    theme: { floorA: '#2b2138', floorB: '#241b30', wall: '#6e3b2a', wallTop: '#a85f3c',
             wallEdge: '#3d2015', glow: '#ffb84d', accent: '#ffd93b' },
  },
  {
    name: 'Mossbound Galleries', cols: 13, rows: 9, seconds: 150, keys: 2,
    gems: 11, sentries: 2, traps: 5, loops: 5, tools: ['bright'],
    theme: { floorA: '#1d2b26', floorB: '#182420', wall: '#2f5d46', wallTop: '#4d8a68',
             wallEdge: '#173327', glow: '#b8ff9e', accent: '#7fe8a8' },
  },
  {
    name: 'The Drowned Stair', cols: 15, rows: 10, seconds: 175, keys: 2,
    gems: 13, sentries: 2, traps: 7, loops: 7, tools: ['hourglass'],
    theme: { floorA: '#16283e', floorB: '#122033', wall: '#24507e', wallTop: '#3d7ab5',
             wallEdge: '#122a45', glow: '#7fd4ff', accent: '#5fd4ff' },
  },
  {
    name: 'Violet Undercroft', cols: 17, rows: 11, seconds: 200, keys: 3,
    gems: 16, sentries: 3, traps: 9, loops: 9, tools: ['heart'],
    theme: { floorA: '#2a1e40', floorB: '#221836', wall: '#55357e', wallTop: '#7d54b5',
             wallEdge: '#2e1c47', glow: '#d9a8ff', accent: '#c792ff' },
  },
  {
    name: 'The Gilded Dark', cols: 19, rows: 12, seconds: 235, keys: 3,
    gems: 20, sentries: 4, traps: 12, loops: 12, tools: ['bright', 'hourglass'],
    theme: { floorA: '#33291a', floorB: '#2a2114', wall: '#7a5c22', wallTop: '#b08a35',
             wallEdge: '#42320f', glow: '#ffe27a', accent: '#ffd93b' },
  },
];

export const TOOL_INFO = {
  compass:   { icon: '✦', name: 'Key Compass', blurb: 'leans toward the nearest Sun Key, then the exit' },
  bright:    { icon: '☀', name: 'Bright Wick', blurb: 'your lantern reaches two cells farther' },
  hourglass: { icon: '⧗', name: 'Hourglass', blurb: 'adds 25 seconds the moment you take it' },
  heart:     { icon: '♥', name: 'Ember Heart', blurb: 'restores a heart (and raises the cap once)' },
};

export const SCORE = {
  gem: 50, key: 250, tool: 120, chartPerCell: 2,
  exitBase: 500, perSecondLeft: 6, perHeartLeft: 150, trapPenalty: 40,
};

export const PLAYER_SPEED = 5.2;   // cells per second, walking
export const DASH_SPEED = 9.5;     // cells per second while Shift is held
export const SENTRY_SPEED = 3.1;   // cells per second before difficulty scale
export const SENTRY_SIGHT = 5;     // cells; inside this a sentry hunts, else it patrols
export const BASE_LANTERN = 4.6;   // cells of full light around the bearer
