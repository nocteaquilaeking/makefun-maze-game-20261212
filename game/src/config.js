// config.js — the twelve named depths of LANTERNDEEP and the shared palette.
// Depth is countable on purpose: bigger mazes, more keys, more wardens, a
// smaller lantern and a tighter par the deeper you go. Depth 1 is gentle;
// depth 12 is a genuine ordeal that is still always solvable.

export const VIEW = { w: 1280, h: 800 };

export const PALETTE = {
  abyss: '#0a0d1d',
  ink: '#10142b',
  panel: '#151a38',
  panelEdge: '#2b3468',
  stone: '#39406e',
  stoneDark: '#262c52',
  stoneLight: '#4d5690',
  floorA: '#1b2145',
  floorB: '#171d3c',
  explored: '#232a56',
  chalk: '#e8e4cf',
  amber: '#ffb347',
  lantern: '#ffd27a',
  ember: '#ff7a45',
  exit: '#52ffa8',
  exitDeep: '#0e7a4d',
  key: '#ffd23e',
  silver: '#cfd8ff',
  oil: '#4dd8ff',
  warden: '#ff4d6d',
  wardenBody: '#2a1030',
  text: '#f2eedd',
  dim: '#a7add6',
  faint: '#6f76a8',
};

// w/h: maze cells. braid: fraction of dead ends opened into loops.
// brass: keys the exit demands. silver: keys for shortcut portcullises.
// wardens: patrolling shadows. lantern: light radius in cells.
// smash: cracked-wall charges. par: seconds for gold (silver = 1.5x).
export const DEPTHS = [
  { name: 'The Threshold',   w: 15, h: 11, braid: 0.30, brass: 1, silver: 1, wardens: 0, wardenSpeed: 1.4, lantern: 4.6, smash: 2, par: 45,  hue: 0 },
  { name: 'Mosslight Halls', w: 17, h: 12, braid: 0.26, brass: 1, silver: 1, wardens: 1, wardenSpeed: 1.5, lantern: 4.3, smash: 2, par: 60,  hue: 1 },
  { name: 'The Cistern',     w: 19, h: 13, braid: 0.24, brass: 2, silver: 1, wardens: 1, wardenSpeed: 1.6, lantern: 4.1, smash: 2, par: 80,  hue: 2 },
  { name: 'Chalk Warrens',   w: 21, h: 14, braid: 0.22, brass: 2, silver: 2, wardens: 1, wardenSpeed: 1.8, lantern: 3.9, smash: 3, par: 100, hue: 3 },
  { name: 'The Tollgate',    w: 21, h: 15, braid: 0.20, brass: 2, silver: 2, wardens: 2, wardenSpeed: 1.8, lantern: 3.7, smash: 3, par: 115, hue: 4 },
  { name: 'Widow’s Stair',   w: 23, h: 15, braid: 0.19, brass: 2, silver: 2, wardens: 2, wardenSpeed: 2.0, lantern: 3.5, smash: 3, par: 130, hue: 5 },
  { name: 'The Drowned Bell',w: 25, h: 16, braid: 0.18, brass: 3, silver: 2, wardens: 2, wardenSpeed: 2.1, lantern: 3.4, smash: 3, par: 150, hue: 6 },
  { name: 'Ember Galleries', w: 25, h: 17, braid: 0.17, brass: 3, silver: 2, wardens: 2, wardenSpeed: 2.2, lantern: 3.2, smash: 4, par: 165, hue: 7 },
  { name: 'The Ninth Door',  w: 27, h: 17, braid: 0.16, brass: 3, silver: 3, wardens: 3, wardenSpeed: 2.2, lantern: 3.1, smash: 4, par: 185, hue: 8 },
  { name: 'Salt and Shadow', w: 29, h: 18, braid: 0.15, brass: 3, silver: 3, wardens: 3, wardenSpeed: 2.4, lantern: 2.9, smash: 4, par: 205, hue: 9 },
  { name: 'The Warden’s Run',w: 31, h: 19, braid: 0.14, brass: 3, silver: 3, wardens: 3, wardenSpeed: 2.6, lantern: 2.8, smash: 4, par: 230, hue: 10 },
  { name: 'LANTERNDEEP',     w: 33, h: 20, braid: 0.13, brass: 4, silver: 3, wardens: 4, wardenSpeed: 2.7, lantern: 2.6, smash: 5, par: 265, hue: 11 },
];

// Per-depth wall tint shifts so each depth reads as its own place.
export const DEPTH_TINTS = [
  ['#39406e', '#4d5690'], ['#33513f', '#4a7a5c'], ['#2c4a63', '#41739b'],
  ['#4a4266', '#6a5f94'], ['#5c4038', '#86604f'], ['#46355e', '#67518c'],
  ['#274b57', '#3a7285'], ['#5e3428', '#8c5138'], ['#3a3f6e', '#565ea3'],
  ['#4f4a63', '#767096'], ['#5c2e42', '#8c4767'], ['#2c2f6e', '#4a4fb3'],
];

export function fmtTime(sec) {
  const s = Math.max(0, Math.floor(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}
