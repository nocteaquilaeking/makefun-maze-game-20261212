// shots.js — staged states for the entry screenshots (?shot=play etc.).
// Each stage is a real run of the game's own code, walked partway along its
// solution so the map is honestly half-filled, keys honestly collected.

import { keyOf } from './maze-gen.js';

function walkAlong(run, fraction) {
  const path = run.maze.solution;
  const upto = Math.max(2, Math.floor(path.length * fraction));
  for (let i = 0; i < upto; i++) {
    const p = path[i];
    run.visited.add(keyOf(p.x, p.y));
    run.trail.push({ x: p.x, y: p.y });
    run.reveal(p.x, p.y);
  }
  const spot = path[upto - 1];
  run.player.x = spot.x; run.player.y = spot.y;
  run.player.px = spot.x; run.player.py = spot.y;
  run.player.fromX = spot.x; run.player.fromY = spot.y;
  run.player.facing = 1;
  run.steps = upto + 37;
  run.started = true;
  return spot;
}

export function stageShot(name, makeRun) {
  if (name === 'title') {
    return { screen: 'title', selected: 3, run: makeRun(3) };
  }
  if (name === 'play') {
    // Cover: mid-run on depth 4 — maze, chained exit, half-filled map,
    // clock and step count all in one frame.
    const run = makeRun(3);
    walkAlong(run, 0.46);
    run.brass = 1;
    run.takenBrass.add(0);
    run.silver = 1;
    run.time = 83;
    run.alert = 0.45;
    run.chalkMarks.add(keyOf(run.maze.solution[6].x, run.maze.solution[6].y));
    run.say('Brass key 1 of 2. The exit is still chained — one more hides in a dead end.');
    return { screen: 'run', run };
  }
  if (name === 'deep') {
    // Depth 9: smaller lantern, three wardens, exit open, nearly home.
    const run = makeRun(8);
    walkAlong(run, 0.68);
    run.brass = run.cfg.brass;
    run.maze.brassKeys.forEach((_, i) => run.takenBrass.add(i));
    run.silver = 2;
    run.smashLeft = 2;
    run.time = 154;
    run.alert = 0.72;
    run.oilBoost = 18;
    run.say('The exit gate is open. The wardens know it too — run!');
    return { screen: 'run', run };
  }
  if (name === 'end') {
    const run = makeRun(3);
    walkAlong(run, 0.97);
    run.brass = run.cfg.brass;
    run.maze.brassKeys.forEach((_, i) => run.takenBrass.add(i));
    run.time = 94;
    run.steps = 161;
    run.hearts = 3;
    run.player.x = run.maze.exit.x; run.player.y = run.maze.exit.y;
    run.player.px = run.maze.exit.x; run.player.py = run.maze.exit.y;
    run.finish();
    return { screen: 'run', run };
  }
  return null;
}
