// maze-gen.js — procedural maze carving (recursive backtracker + braiding),
// solution-path finding, and placement of keys, gates and cracked walls.
// A maze is cells with four walls each; edges between cells can also carry a
// portcullis (silver-key gate) or a cracked, smashable wall.

import { makeRng, shuffle } from './random.js';

export const DIRS = [
  { dx: 0, dy: -1, name: 'up' },
  { dx: 1, dy: 0, name: 'right' },
  { dx: 0, dy: 1, name: 'down' },
  { dx: -1, dy: 0, name: 'left' },
];
export const opp = (d) => (d + 2) % 4;
export const keyOf = (x, y) => `${x},${y}`;
export const edgeKey = (x, y, d) => {
  const nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
  return x < nx || (x === nx && y < ny) ? `${x},${y}|${nx},${ny}` : `${nx},${ny}|${x},${y}`;
};

export function generateMaze(cfg, seed) {
  const rng = makeRng(seed);
  const { w, h } = cfg;
  const cells = [];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) cells.push({ x, y, walls: [true, true, true, true], seen: false });
  }
  const at = (x, y) => cells[y * w + x];
  const inside = (x, y) => x >= 0 && y >= 0 && x < w && y < h;

  // Recursive backtracker (iterative): carves a perfect maze.
  const stack = [at(0, h - 1)];
  stack[0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = [];
    for (let d = 0; d < 4; d++) {
      const nx = cur.x + DIRS[d].dx, ny = cur.y + DIRS[d].dy;
      if (inside(nx, ny) && !at(nx, ny).seen) options.push(d);
    }
    if (!options.length) { stack.pop(); continue; }
    const d = options[Math.floor(rng() * options.length)];
    const nxt = at(cur.x + DIRS[d].dx, cur.y + DIRS[d].dy);
    cur.walls[d] = false;
    nxt.walls[opp(d)] = false;
    nxt.seen = true;
    stack.push(nxt);
  }

  const start = { x: 0, y: h - 1 };
  const exit = { x: w - 1, y: 0 };
  const solution = solve(cells, w, h, start, exit);

  // Braiding: knock through some dead-end walls so loops exist. Loops are
  // where portcullises live — a gate on a loop is a shortcut, never a lock
  // on the only route, so the maze can never soft-lock.
  const loopEdges = [];
  const deadEnds = cells.filter((c) => c.walls.filter(Boolean).length === 3);
  for (const c of shuffle(rng, deadEnds)) {
    if (rng() > cfg.braid) continue;
    const closed = [0, 1, 2, 3].filter((d) => {
      const nx = c.x + DIRS[d].dx, ny = c.y + DIRS[d].dy;
      return c.walls[d] && inside(nx, ny);
    });
    if (!closed.length) continue;
    const d = closed[Math.floor(rng() * closed.length)];
    const nxt = at(c.x + DIRS[d].dx, c.y + DIRS[d].dy);
    c.walls[d] = false;
    nxt.walls[opp(d)] = false;
    loopEdges.push(edgeKey(c.x, c.y, d));
  }

  // Portcullises on loop edges (silver keys open them).
  const gates = new Set(shuffle(rng, loopEdges).slice(0, cfg.silver + 1));

  // Cracked walls: remaining interior walls a smash charge can break.
  const cracked = new Set();
  const wallEdges = [];
  for (const c of cells) {
    for (const d of [1, 2]) {
      const nx = c.x + DIRS[d].dx, ny = c.y + DIRS[d].dy;
      if (inside(nx, ny) && c.walls[d]) wallEdges.push(edgeKey(c.x, c.y, d));
    }
  }
  for (const e of shuffle(rng, wallEdges).slice(0, cfg.smash + 4)) cracked.add(e);

  // Placement: brass keys hide in dead ends far from the solution's start,
  // so finding them is the detour that makes a run. Silver keys and oil
  // flasks sit in other dead ends / quiet corners.
  const dist = distances(cells, w, h, start);
  const onSolution = new Set(solution.map((p) => keyOf(p.x, p.y)));
  const ends = cells
    .filter((c) => c.walls.filter(Boolean).length >= 3)
    .filter((c) => !(c.x === start.x && c.y === start.y) && !(c.x === exit.x && c.y === exit.y))
    .sort((a, b) => (dist[b.y * w + b.x] || 0) - (dist[a.y * w + a.x] || 0));
  const used = new Set([keyOf(start.x, start.y), keyOf(exit.x, exit.y)]);
  const take = (pool, n, minDist) => {
    const out = [];
    for (const c of pool) {
      if (out.length >= n) break;
      const k = keyOf(c.x, c.y);
      if (used.has(k)) continue;
      if (out.some((o) => Math.abs(o.x - c.x) + Math.abs(o.y - c.y) < minDist)) continue;
      used.add(k);
      out.push({ x: c.x, y: c.y });
    }
    return out;
  };
  const farEnds = ends.filter((c) => !onSolution.has(keyOf(c.x, c.y)));
  const brassKeys = take(farEnds.length >= cfg.brass ? farEnds : ends, cfg.brass, 4);
  const silverKeys = take(shuffle(rng, ends), cfg.silver, 3);
  const oilFlasks = take(shuffle(rng, cells.filter((c) => (dist[c.y * w + c.x] || 0) > 6)), 3, 5);
  const chalkPiles = take(shuffle(rng, ends), 2, 4);

  // Warden spawns: far from the entrance, spread out.
  const wardenSpawns = take(
    shuffle(rng, cells.filter((c) => (dist[c.y * w + c.x] || 0) > Math.floor((w + h) * 0.7))),
    cfg.wardens, 6,
  );

  return {
    w, h, cells, start, exit, solution, gates, cracked,
    brassKeys, silverKeys, oilFlasks, chalkPiles, wardenSpawns,
    parSteps: solution.length + brassKeys.length * 14,
  };
}

// Breadth-first shortest path through open passages (gates count as open
// here: they only ever sit on loops).
export function solve(cells, w, h, from, to) {
  const prev = new Map();
  const queue = [from];
  prev.set(keyOf(from.x, from.y), null);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    const cell = cells[cur.y * w + cur.x];
    for (let d = 0; d < 4; d++) {
      if (cell.walls[d]) continue;
      const nx = cur.x + DIRS[d].dx, ny = cur.y + DIRS[d].dy;
      const k = keyOf(nx, ny);
      if (!prev.has(k)) { prev.set(k, cur); queue.push({ x: nx, y: ny }); }
    }
  }
  const path = [];
  let cur = to;
  while (cur) { path.push(cur); cur = prev.get(keyOf(cur.x, cur.y)); }
  return path.reverse();
}

export function distances(cells, w, h, from) {
  const dist = new Array(w * h).fill(-1);
  const queue = [from];
  dist[from.y * w + from.x] = 0;
  while (queue.length) {
    const cur = queue.shift();
    const cell = cells[cur.y * w + cur.x];
    for (let d = 0; d < 4; d++) {
      if (cell.walls[d]) continue;
      const nx = cur.x + DIRS[d].dx, ny = cur.y + DIRS[d].dy;
      if (dist[ny * w + nx] < 0) { dist[ny * w + nx] = dist[cur.y * w + cur.x] + 1; queue.push({ x: nx, y: ny }); }
    }
  }
  return dist;
}

// Path for click-to-walk: respects closed portcullises unless told not to.
export function findPath(maze, from, to, openGates) {
  const prev = new Map();
  const queue = [from];
  prev.set(keyOf(from.x, from.y), null);
  while (queue.length) {
    const cur = queue.shift();
    if (cur.x === to.x && cur.y === to.y) break;
    const cell = maze.cells[cur.y * maze.w + cur.x];
    for (let d = 0; d < 4; d++) {
      if (cell.walls[d]) continue;
      if (!openGates.has(edgeKey(cur.x, cur.y, d)) && maze.gates.has(edgeKey(cur.x, cur.y, d))) continue;
      const nx = cur.x + DIRS[d].dx, ny = cur.y + DIRS[d].dy;
      const k = keyOf(nx, ny);
      if (!prev.has(k)) { prev.set(k, cur); queue.push({ x: nx, y: ny }); }
    }
  }
  if (!prev.has(keyOf(to.x, to.y))) return null;
  const path = [];
  let cur = to;
  while (cur && !(cur.x === from.x && cur.y === from.y)) { path.push(cur); cur = prev.get(keyOf(cur.x, cur.y)); }
  return path.reverse();
}
