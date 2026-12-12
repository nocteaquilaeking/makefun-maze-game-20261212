// main.js — LANTERNDEEP boot, screen flow and the frame loop.
// Title (depth select) → run → medal finish → next depth, all on one canvas.

import { DEPTHS, VIEW } from './config.js';
import { Run } from './world.js';
import { drawRun, drawTitle, layoutFor, titleCardRect, START_BUTTON, FINISH_BUTTONS } from './render.js';
import { attachInput } from './input.js';
import { stageShot } from './shots.js';
import { sfx, setMuted, isMuted } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
canvas.width = VIEW.w;
canvas.height = VIEW.h;

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 1) || 1;

const game = {
  screen: 'title',
  selected: 0,
  run: null,
  preview: null,
  paused: false,
  help: false,
  cleared: new Set(),
  seedCounter: seed,
};

function makeRun(depthIndex) {
  return new Run(depthIndex, game.seedCounter);
}
function refreshPreview() {
  game.preview = makeRun(game.selected);
}
function startRun(depthIndex) {
  game.selected = depthIndex;
  game.run = makeRun(depthIndex);
  game.screen = 'run';
  game.paused = false;
  game.help = false;
  status.textContent = `Depth ${depthIndex + 1}: ${DEPTHS[depthIndex].name}. Find the brass keys, then the exit.`;
}
function toTitle() {
  game.screen = 'title';
  game.paused = false;
  game.help = false;
  refreshPreview();
}

const staged = params.get('shot') ? stageShot(params.get('shot'), makeRun) : null;
if (staged) {
  game.screen = staged.screen;
  game.run = staged.run;
  if (staged.selected !== undefined) game.selected = staged.selected;
  game.preview = staged.run;
  game.cleared = new Set([0, 1, 2]);
} else {
  refreshPreview();
}

const inRect = (x, y, r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;

function onClick(x, y) {
  sfx.unlock();
  if (game.screen === 'title') {
    for (let i = 0; i < DEPTHS.length; i++) {
      if (inRect(x, y, titleCardRect(i))) {
        if (game.selected === i) { startRun(i); return; }
        game.selected = i;
        refreshPreview();
        sfx.click();
        return;
      }
    }
    if (inRect(x, y, START_BUTTON)) startRun(game.selected);
    return;
  }
  const run = game.run;
  if (!run) return;
  if (game.paused) { game.paused = false; return; }
  if (game.help) { game.help = false; return; }
  if (run.finished) {
    if (inRect(x, y, FINISH_BUTTONS.next)) {
      game.cleared.add(run.depthIndex);
      game.seedCounter += 1;
      startRun(Math.min(DEPTHS.length - 1, run.depthIndex + 1));
    } else if (inRect(x, y, FINISH_BUTTONS.retry)) {
      game.seedCounter += 1;
      startRun(run.depthIndex);
    } else if (inRect(x, y, FINISH_BUTTONS.menu)) {
      game.cleared.add(run.depthIndex);
      toTitle();
    }
    return;
  }
  if (run.dead) {
    if (inRect(x, y, { x: 480, y: 440, w: 170, h: 52 })) { game.seedCounter += 1; startRun(run.depthIndex); }
    else if (inRect(x, y, { x: 666, y: 440, w: 150, h: 52 })) toTitle();
    return;
  }
  // Click a corridor cell to walk there along the shortest known route.
  const L = layoutFor(run.maze);
  const cx = Math.floor((x - L.x) / L.cell);
  const cy = Math.floor((y - L.y) / L.cell);
  if (cx >= 0 && cy >= 0 && cx < run.maze.w && cy < run.maze.h) {
    if (!run.walkTo(cx, cy)) run.say('No open route there — a portcullis may be in the way.');
  }
}

function onAction(action) {
  sfx.unlock();
  if (action === 'mute') {
    setMuted(!isMuted());
    if (game.run) game.run.say(isMuted() ? 'Sound off.' : 'Sound on.');
    return;
  }
  if (game.screen === 'title') {
    if (action === 'confirm') startRun(game.selected);
    else if (action === 'depth-next') { game.selected = (game.selected + 1) % DEPTHS.length; refreshPreview(); }
    else if (action === 'depth-prev') { game.selected = (game.selected + DEPTHS.length - 1) % DEPTHS.length; refreshPreview(); }
    else if (action === 'help') game.help = !game.help;
    return;
  }
  const run = game.run;
  if (!run) return;
  if (action === 'pause') game.paused = !game.paused;
  else if (action === 'help') game.help = !game.help;
  else if (action === 'retry') { game.seedCounter += 1; startRun(run.depthIndex); }
  else if (game.paused || game.help || run.finished || run.dead) {
    if (action === 'confirm' && run.finished) {
      game.cleared.add(run.depthIndex);
      game.seedCounter += 1;
      startRun(Math.min(DEPTHS.length - 1, run.depthIndex + 1));
    }
  }
  else if (action === 'smash') run.smash();
  else if (action === 'chalk') run.dropChalk();
}

attachInput(canvas, {
  held(d) {
    if (game.screen === 'run' && game.run && !game.paused) {
      if (d !== null) game.run.queue = [];
      game.run.held = d;
    }
  },
  action: onAction,
  click: onClick,
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const t = now / 1000;
  if (game.screen === 'title') {
    drawTitle(ctx, game.preview, game.selected, game.cleared, t);
    if (game.help) drawRunHelpOnly(t);
  } else {
    if (!game.paused && !game.help && game.run) {
      const wasFinished = game.run.finished;
      game.run.update(dt);
      if (game.run.finished && !wasFinished) {
        game.cleared.add(game.run.depthIndex);
        status.textContent = `${game.run.cfg.name} cleared. ${game.run.medal} medal, score ${game.run.score}.`;
      }
    }
    drawRun(ctx, game.run, t, game);
  }
  requestAnimationFrame(frame);
}

function drawRunHelpOnly(t) {
  // Help over the title: reuse the run overlay by drawing a dim + lines.
  ctx.fillStyle = 'rgba(6,8,24,0.82)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.font = '800 34px Georgia, serif';
  ctx.fillStyle = '#ffd27a';
  ctx.textAlign = 'center';
  ctx.fillText('HOW TO DESCEND', VIEW.w / 2, 250);
  ctx.font = '600 19px system-ui, sans-serif';
  ctx.fillStyle = '#f2eedd';
  const lines = [
    'Find every brass key — they hide in dead ends — then reach the green EXIT arch.',
    'Silver keys open portcullis shortcuts. SPACE smashes a cracked amber wall.',
    'C drops chalk; the side map fills as you explore. Wardens cost hearts and time.',
    'Beat par for gold. Click any corridor to walk there. H closes this.',
  ];
  lines.forEach((line, i) => ctx.fillText(line, VIEW.w / 2, 312 + i * 46));
}

requestAnimationFrame(frame);

// Small handle for automated play-testing.
window.__lanterndeep = {
  game: () => game,
  run: () => game.run,
  start: (i) => startRun(i),
};
