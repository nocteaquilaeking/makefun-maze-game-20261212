// render.js — every pixel of LANTERNDEEP, drawn procedurally on canvas:
// stone walls with moss, lantern fog, the keeper and the wardens, the HUD
// with its filling map, the depth-select title and the medal finish.

import { DEPTHS, DEPTH_TINTS, PALETTE as P, VIEW, fmtTime } from './config.js';
import { DIRS, edgeKey, keyOf } from './maze-gen.js';
import { hash2 } from './random.js';

export const MAZE_BOX = { x: 26, y: 86, w: 884, h: 668 };
export const PANEL = { x: 928, y: 86, w: 326, h: 668 };

export function layoutFor(maze) {
  const cell = Math.floor(Math.min(MAZE_BOX.w / maze.w, MAZE_BOX.h / maze.h));
  const w = cell * maze.w, h = cell * maze.h;
  return { cell, x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2, w, h };
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}
function text(ctx, str, x, y, size, color, align = 'left', weight = '600', font = 'system-ui, sans-serif') {
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

export function drawBackdrop(ctx, t) {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  g.addColorStop(0, '#11163a');
  g.addColorStop(0.55, P.abyss);
  g.addColorStop(1, '#060818');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  // Drifting dust motes in the dark.
  ctx.fillStyle = 'rgba(255,210,122,0.5)';
  for (let i = 0; i < 46; i++) {
    const x = (hash2(i, 7) * VIEW.w + Math.sin(t * 0.24 + i) * 14) % VIEW.w;
    const y = (hash2(i, 13) * VIEW.h + t * (4 + hash2(i, 3) * 7)) % VIEW.h;
    ctx.globalAlpha = 0.12 + hash2(i, 5) * 0.3;
    ctx.beginPath();
    ctx.arc(x, y, 1 + hash2(i, 11) * 1.8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawMaze(ctx, run, t, opts = {}) {
  const { maze, cfg } = run;
  const L = layoutFor(maze);
  const [stone, stoneLight] = DEPTH_TINTS[cfg.hue];
  const cx = (x) => L.x + (x + 0.5) * L.cell;
  const cy = (y) => L.y + (y + 0.5) * L.cell;

  // Stone slab under the maze.
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 34;
  ctx.shadowOffsetY = 10;
  rr(ctx, L.x - 14, L.y - 14, L.w + 28, L.h + 28, 16);
  ctx.fillStyle = '#121736';
  ctx.fill();
  ctx.restore();
  rr(ctx, L.x - 14, L.y - 14, L.w + 28, L.h + 28, 16);
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Floors: checker slate, brighter where the map has filled in.
  for (let y = 0; y < maze.h; y++) {
    for (let x = 0; x < maze.w; x++) {
      const seen = run.explored.has(keyOf(x, y));
      const walked = run.visited.has(keyOf(x, y));
      ctx.fillStyle = walked ? '#39427f' : seen ? ((x + y) % 2 ? '#2a3168' : '#252c5e') : ((x + y) % 2 ? '#1a2048' : '#171d42');
      ctx.fillRect(L.x + x * L.cell, L.y + y * L.cell, L.cell, L.cell);
      if (hash2(x, y, cfg.hue) > 0.86) {
        ctx.fillStyle = 'rgba(82,255,168,0.14)';
        ctx.beginPath();
        ctx.arc(cx(x) + (hash2(x, y, 1) - 0.5) * L.cell * 0.6, cy(y) + (hash2(x, y, 2) - 0.5) * L.cell * 0.6, L.cell * 0.09, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Chalk trail: a dotted line of everywhere the keeper has walked.
  ctx.fillStyle = 'rgba(232,228,207,0.4)';
  const trailSeen = new Set();
  for (const p of run.trail) {
    const k = keyOf(p.x, p.y);
    if (trailSeen.has(k)) continue;
    trailSeen.add(k);
    ctx.beginPath();
    ctx.arc(cx(p.x), cy(p.y), Math.max(2, L.cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
  }
  // Deliberate chalk marks: bright X.
  ctx.strokeStyle = P.chalk;
  ctx.lineWidth = Math.max(2, L.cell * 0.07);
  ctx.lineCap = 'round';
  for (const k of run.chalkMarks) {
    const [x, y] = k.split(',').map(Number);
    const r = L.cell * 0.22;
    ctx.beginPath();
    ctx.moveTo(cx(x) - r, cy(y) - r); ctx.lineTo(cx(x) + r, cy(y) + r);
    ctx.moveTo(cx(x) + r, cy(y) - r); ctx.lineTo(cx(x) - r, cy(y) + r);
    ctx.stroke();
  }

  // Entrance marker.
  text(ctx, 'IN', cx(maze.start.x), cy(maze.start.y), Math.max(10, L.cell * 0.3), 'rgba(167,173,214,0.8)', 'center', '800');

  drawItems(ctx, run, t, L, cx, cy);
  drawExit(ctx, run, t, L, cx, cy);
  drawWalls(ctx, run, L, stone, stoneLight);

  if (!opts.noFog) {
    // Lantern fog: bright around the keeper, deep blue dark at the edges.
    // The maze stays readable — the fog is mood, not blindness.
    const px = cx(run.player.px), py = cy(run.player.py);
    const radius = run.lanternRadius * L.cell * (1 + Math.sin(t * 2.3) * 0.02);
    const fog = ctx.createRadialGradient(px, py, radius * 0.25, px, py, radius * 2.5);
    fog.addColorStop(0, 'rgba(255,190,90,0.10)');
    fog.addColorStop(0.42, 'rgba(10,12,34,0.06)');
    fog.addColorStop(0.72, 'rgba(6,8,26,0.34)');
    fog.addColorStop(1, 'rgba(4,5,20,0.58)');
    ctx.fillStyle = fog;
    rr(ctx, L.x - 14, L.y - 14, L.w + 28, L.h + 28, 16);
    ctx.fill();
    // Exit beacon pierces the fog so the way out is always marked.
    const ex = cx(maze.exit.x), ey = cy(maze.exit.y);
    const beam = ctx.createRadialGradient(ex, ey, 2, ex, ey, L.cell * 1.7);
    beam.addColorStop(0, run.exitOpen ? 'rgba(82,255,168,0.55)' : 'rgba(255,210,62,0.42)');
    beam.addColorStop(1, 'rgba(82,255,168,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.arc(ex, ey, L.cell * 1.7, 0, Math.PI * 2);
    ctx.fill();
    drawExitSign(ctx, run, L, cx, cy);
  }

  for (const wd of run.wardens) drawWarden(ctx, wd, t, L, cx, cy);
  if (!opts.hidePlayer) drawKeeper(ctx, run, t, L, cx, cy);

  // Particles (smash rubble, key sparkle, finish confetti).
  for (const pt of run.particles) {
    ctx.globalAlpha = Math.max(0, 1 - pt.t / pt.life);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(cx(pt.x), cy(pt.y), Math.max(1.6, pt.size * L.cell), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  return L;
}

function drawItems(ctx, run, t, L, cx, cy) {
  const bob = Math.sin(t * 3) * L.cell * 0.05;
  const drawKey = (x, y, color, scale = 1) => {
    const px = cx(x), py = cy(y) + bob;
    const r = L.cell * 0.17 * scale;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2.4, L.cell * 0.09);
    ctx.beginPath(); ctx.arc(px - r * 0.7, py - r * 0.4, r * 0.72, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(px - r * 0.15, py + r * 0.1);
    ctx.lineTo(px + r * 1.15, py + r * 1.05);
    ctx.moveTo(px + r * 0.65, py + r * 0.62); ctx.lineTo(px + r * 1.05, py + r * 0.3);
    ctx.moveTo(px + r * 1.0, py + r * 0.95); ctx.lineTo(px + r * 1.4, py + r * 0.62);
    ctx.stroke();
    ctx.restore();
  };
  run.maze.brassKeys.forEach((k, i) => { if (!run.takenBrass.has(i)) drawKey(k.x, k.y, P.key, 1.15); });
  run.maze.silverKeys.forEach((k, i) => { if (!run.takenSilver.has(i)) drawKey(k.x, k.y, P.silver, 0.9); });
  run.maze.oilFlasks.forEach((f, i) => {
    if (run.takenOil.has(i)) return;
    const px = cx(f.x), py = cy(f.y) + bob;
    ctx.save();
    ctx.shadowColor = P.oil; ctx.shadowBlur = 12;
    ctx.fillStyle = P.oil;
    rr(ctx, px - L.cell * 0.13, py - L.cell * 0.2, L.cell * 0.26, L.cell * 0.42, L.cell * 0.09);
    ctx.fill();
    ctx.fillStyle = '#dff6ff';
    ctx.fillRect(px - L.cell * 0.05, py - L.cell * 0.3, L.cell * 0.1, L.cell * 0.12);
    ctx.restore();
  });
  run.maze.chalkPiles.forEach((c, i) => {
    if (run.takenChalk.has(i)) return;
    ctx.fillStyle = P.chalk;
    for (let j = 0; j < 3; j++) {
      ctx.save();
      ctx.translate(cx(c.x), cy(c.y));
      ctx.rotate(-0.5 + j * 0.45);
      ctx.fillRect(-L.cell * 0.2, -L.cell * 0.045 + j * L.cell * 0.11, L.cell * 0.4, L.cell * 0.09);
      ctx.restore();
    }
  });
}

function drawExitSign(ctx, run, L, cx, cy) {
  const ex = cx(run.maze.exit.x), ey = cy(run.maze.exit.y);
  const label = run.exitOpen ? 'EXIT' : `EXIT · ${run.brass}/${run.cfg.brass} KEYS`;
  ctx.font = `800 ${Math.max(11, L.cell * 0.3)}px system-ui, sans-serif`;
  const w = ctx.measureText(label).width + 16;
  const sx = Math.min(Math.max(ex, L.x + w / 2 + 4), L.x + L.w - w / 2 - 4);
  const sy = run.maze.exit.y === 0 ? ey + L.cell * 0.58 : Math.max(L.y + 6, ey - L.cell * 0.78);
  rr(ctx, sx - w / 2, sy, w, Math.max(18, L.cell * 0.44), 8);
  ctx.fillStyle = run.exitOpen ? 'rgba(14,122,77,0.92)' : 'rgba(90,64,8,0.92)';
  ctx.fill();
  ctx.strokeStyle = run.exitOpen ? P.exit : P.key;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  text(ctx, label, sx, sy + Math.max(18, L.cell * 0.44) / 2, Math.max(11, L.cell * 0.3), '#ffffff', 'center', '800');
}

function drawExit(ctx, run, t, L, cx, cy) {
  const ex = cx(run.maze.exit.x), ey = cy(run.maze.exit.y);
  const w = L.cell * 0.78, h = L.cell * 0.92;
  const pulse = 0.75 + Math.sin(t * 3.2) * 0.25;
  ctx.save();
  ctx.shadowColor = run.exitOpen ? P.exit : P.key;
  ctx.shadowBlur = 26 * pulse;
  // Glowing arch doorway.
  ctx.beginPath();
  ctx.moveTo(ex - w / 2, ey + h / 2);
  ctx.lineTo(ex - w / 2, ey - h * 0.08);
  ctx.quadraticCurveTo(ex, ey - h * 0.72, ex + w / 2, ey - h * 0.08);
  ctx.lineTo(ex + w / 2, ey + h / 2);
  ctx.closePath();
  const g = ctx.createLinearGradient(0, ey - h / 2, 0, ey + h / 2);
  if (run.exitOpen) { g.addColorStop(0, '#c9ffe2'); g.addColorStop(1, P.exitDeep); }
  else { g.addColorStop(0, '#ffe9a8'); g.addColorStop(1, '#8a5c08'); }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();
  if (!run.exitOpen) {
    // Chains across a locked exit.
    ctx.strokeStyle = '#2b2f4a';
    ctx.lineWidth = Math.max(2.4, L.cell * 0.09);
    ctx.beginPath();
    ctx.moveTo(ex - w / 2, ey - h * 0.18); ctx.lineTo(ex + w / 2, ey + h * 0.28);
    ctx.moveTo(ex + w / 2, ey - h * 0.18); ctx.lineTo(ex - w / 2, ey + h * 0.28);
    ctx.stroke();
    ctx.fillStyle = P.key;
    ctx.beginPath(); ctx.arc(ex, ey + h * 0.05, L.cell * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5a4008';
    ctx.beginPath(); ctx.arc(ex, ey + h * 0.05, L.cell * 0.055, 0, Math.PI * 2); ctx.fill();
  }
}

function drawWalls(ctx, run, L, stone, stoneLight) {
  const { maze } = run;
  const thick = Math.max(5, L.cell * 0.2);
  ctx.lineCap = 'round';
  const segment = (x1, y1, x2, y2, color, width) => {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  };
  // Shadow pass, body pass, top-light pass: walls read as raised stone.
  for (const pass of [0, 1, 2]) {
    for (let y = 0; y < maze.h; y++) {
      for (let x = 0; x < maze.w; x++) {
        const cell = maze.cells[y * maze.w + x];
        const x0 = L.x + x * L.cell, y0 = L.y + y * L.cell;
        const edges = [];
        if (cell.walls[0]) edges.push([x0, y0, x0 + L.cell, y0, edgeKey(x, y, 0)]);
        if (cell.walls[3]) edges.push([x0, y0, x0, y0 + L.cell, edgeKey(x, y, 3)]);
        if (y === maze.h - 1 && cell.walls[2]) edges.push([x0, y0 + L.cell, x0 + L.cell, y0 + L.cell, edgeKey(x, y, 2)]);
        if (x === maze.w - 1 && cell.walls[1]) edges.push([x0 + L.cell, y0, x0 + L.cell, y0 + L.cell, edgeKey(x, y, 1)]);
        for (const [x1, y1, x2, y2, ek] of edges) {
          const cracked = maze.cracked.has(ek) && !run.smashed.has(ek);
          if (pass === 0) segment(x1, y1 + 3, x2, y2 + 3, 'rgba(0,0,0,0.45)', thick);
          else if (pass === 1) segment(x1, y1, x2, y2, cracked ? '#7a6a4a' : stone, thick);
          else segment(x1, y1 - thick * 0.22, x2, y2 - thick * 0.22, cracked ? '#b39b62' : stoneLight, thick * 0.42);
          if (pass === 2 && cracked) {
            // Jagged crack with amber seeping through.
            const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
            ctx.strokeStyle = P.amber;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(mx - L.cell * 0.16, my - L.cell * 0.16);
            ctx.lineTo(mx - L.cell * 0.04, my - L.cell * 0.02);
            ctx.lineTo(mx + L.cell * 0.08, my - L.cell * 0.12);
            ctx.lineTo(mx + L.cell * 0.16, my + L.cell * 0.1);
            ctx.stroke();
          }
        }
        // Portcullis gates on open passages (north/west edges only, once).
        for (const d of [0, 3]) {
          const ek = edgeKey(x, y, d);
          if (!maze.gates.has(ek) || run.openGates.has(ek) || cell.walls[d]) continue;
          if (pass !== 1) continue;
          const horiz = d === 0;
          const gx = horiz ? x0 : x0, gy = horiz ? y0 : y0;
          ctx.strokeStyle = P.silver;
          ctx.lineWidth = Math.max(2, L.cell * 0.06);
          for (let i = 0; i < 5; i++) {
            const f = (i + 0.5) / 5;
            ctx.beginPath();
            if (horiz) { ctx.moveTo(gx + f * L.cell, gy - L.cell * 0.16); ctx.lineTo(gx + f * L.cell, gy + L.cell * 0.16); }
            else { ctx.moveTo(gx - L.cell * 0.16, gy + f * L.cell); ctx.lineTo(gx + L.cell * 0.16, gy + f * L.cell); }
            ctx.stroke();
          }
          ctx.strokeStyle = '#8f9bd8';
          ctx.beginPath();
          if (horiz) { ctx.moveTo(gx, gy); ctx.lineTo(gx + L.cell, gy); }
          else { ctx.moveTo(gx, gy); ctx.lineTo(gx, gy + L.cell); }
          ctx.stroke();
        }
      }
    }
  }
  // Corner studs where walls meet.
  ctx.fillStyle = stoneLight;
  for (let y = 0; y <= maze.h; y++) {
    for (let x = 0; x <= maze.w; x++) {
      if (hash2(x, y, 9) > 0.4) continue;
      ctx.beginPath();
      ctx.arc(L.x + x * L.cell, L.y + y * L.cell, thick * 0.34, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawKeeper(ctx, run, t, L, cx, cy) {
  const p = run.player;
  const bump = run.bumpT > 0 ? Math.sin(run.bumpT * 40) * 2 : 0;
  const dir = DIRS[p.facing];
  const px = cx(p.px) + dir.dx * bump, py = cy(p.py) + dir.dy * bump;
  const r = L.cell * 0.4;
  const blink = run.invuln > 0 && Math.floor(t * 9) % 2 === 0;
  ctx.save();
  if (blink) ctx.globalAlpha = 0.45;
  // Lantern glow halo.
  const halo = ctx.createRadialGradient(px, py, 2, px, py, L.cell * 1.5);
  halo.addColorStop(0, 'rgba(255,210,122,0.5)');
  halo.addColorStop(1, 'rgba(255,210,122,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(px, py, L.cell * 1.5, 0, Math.PI * 2); ctx.fill();
  // Shadow, cloak, hood, face.
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath(); ctx.ellipse(px, py + r * 0.95, r * 0.8, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  const sway = p.moving ? Math.sin(t * 18) * r * 0.08 : 0;
  ctx.fillStyle = '#e4572e';
  ctx.beginPath();
  ctx.moveTo(px, py - r * 1.05);
  ctx.quadraticCurveTo(px + r * 0.95, py - r * 0.1, px + r * 0.78 + sway, py + r * 0.95);
  ctx.quadraticCurveTo(px, py + r * 0.7, px - r * 0.78 + sway, py + r * 0.95);
  ctx.quadraticCurveTo(px - r * 0.95, py - r * 0.1, px, py - r * 1.05);
  ctx.fill();
  ctx.fillStyle = '#ffb347';
  ctx.beginPath(); ctx.arc(px, py - r * 0.42, r * 0.52, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffe3c2';
  ctx.beginPath(); ctx.arc(px + dir.dx * r * 0.14, py - r * 0.38 + dir.dy * r * 0.1, r * 0.36, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#26204a';
  ctx.beginPath();
  ctx.arc(px + dir.dx * r * 0.2 - r * 0.13, py - r * 0.42 + dir.dy * r * 0.12, r * 0.07, 0, Math.PI * 2);
  ctx.arc(px + dir.dx * r * 0.2 + r * 0.13, py - r * 0.42 + dir.dy * r * 0.12, r * 0.07, 0, Math.PI * 2);
  ctx.fill();
  // The lantern itself, swinging at the keeper's side.
  const lx = px + r * 0.95 + Math.sin(t * 3.4) * r * 0.12;
  const ly = py + r * 0.25 + Math.cos(t * 3.4) * r * 0.08;
  ctx.strokeStyle = '#5a4008';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(px + r * 0.5, py); ctx.lineTo(lx, ly - r * 0.3); ctx.stroke();
  ctx.save();
  ctx.shadowColor = P.lantern; ctx.shadowBlur = 18;
  ctx.fillStyle = P.lantern;
  rr(ctx, lx - r * 0.24, ly - r * 0.3, r * 0.48, r * 0.6, r * 0.12);
  ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#5a4008';
  ctx.lineWidth = 2;
  rr(ctx, lx - r * 0.24, ly - r * 0.3, r * 0.48, r * 0.6, r * 0.12);
  ctx.stroke();
  ctx.restore();
}

function drawWarden(ctx, wd, t, L, cx, cy) {
  const px = cx(wd.px), py = cy(wd.py);
  const r = L.cell * 0.36;
  const trims = [P.warden, '#b388ff', '#4dd8ff'];
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  ctx.beginPath(); ctx.ellipse(px, py + r * 1.05, r * 0.85, r * 0.3, 0, 0, Math.PI * 2); ctx.fill();
  // Tall shadow body with a torn hem.
  const wave = Math.sin(t * 5 + wd.x) * r * 0.1;
  ctx.fillStyle = '#5b2566';
  ctx.beginPath();
  ctx.moveTo(px, py - r * 1.35);
  ctx.quadraticCurveTo(px + r * 0.9, py - r * 0.5, px + r * 0.72, py + r * 0.95);
  ctx.lineTo(px + r * 0.3, py + r * 0.7 + wave);
  ctx.lineTo(px, py + r * 1.0);
  ctx.lineTo(px - r * 0.3, py + r * 0.7 - wave);
  ctx.lineTo(px - r * 0.72, py + r * 0.95);
  ctx.quadraticCurveTo(px - r * 0.9, py - r * 0.5, px, py - r * 1.35);
  ctx.fill();
  ctx.strokeStyle = trims[wd.kind];
  ctx.lineWidth = 2;
  ctx.stroke();
  // Horns.
  ctx.strokeStyle = trims[wd.kind];
  ctx.lineWidth = Math.max(2.4, r * 0.14);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(px - r * 0.4, py - r * 1.05); ctx.quadraticCurveTo(px - r * 0.95, py - r * 1.3, px - r * 0.85, py - r * 1.7);
  ctx.moveTo(px + r * 0.4, py - r * 1.05); ctx.quadraticCurveTo(px + r * 0.95, py - r * 1.3, px + r * 0.85, py - r * 1.7);
  ctx.stroke();
  // Burning eyes.
  ctx.save();
  ctx.shadowColor = trims[wd.kind]; ctx.shadowBlur = 12;
  ctx.fillStyle = trims[wd.kind];
  const look = DIRS[wd.dir];
  ctx.beginPath();
  ctx.arc(px - r * 0.24 + look.dx * r * 0.12, py - r * 0.72 + look.dy * r * 0.08, r * 0.1, 0, Math.PI * 2);
  ctx.arc(px + r * 0.24 + look.dx * r * 0.12, py - r * 0.72 + look.dy * r * 0.08, r * 0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawMinimap(ctx, run, x, y, w, h) {
  const { maze } = run;
  rr(ctx, x, y, w, h, 12);
  ctx.fillStyle = '#0d1129';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 1.6;
  ctx.stroke();
  const cell = Math.min((w - 16) / maze.w, (h - 16) / maze.h);
  const ox = x + (w - cell * maze.w) / 2, oy = y + (h - cell * maze.h) / 2;
  for (let cyi = 0; cyi < maze.h; cyi++) {
    for (let cxi = 0; cxi < maze.w; cxi++) {
      const k = keyOf(cxi, cyi);
      if (!run.explored.has(k)) continue;
      ctx.fillStyle = run.visited.has(k) ? '#4d5690' : '#2b346e';
      ctx.fillRect(ox + cxi * cell + 0.5, oy + cyi * cell + 0.5, cell - 1, cell - 1);
    }
  }
  // Keys the keeper has seen, the exit beacon, the keeper.
  const dot = (px, py, color, r) => {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(ox + (px + 0.5) * cell, oy + (py + 0.5) * cell, r, 0, Math.PI * 2);
    ctx.fill();
  };
  maze.brassKeys.forEach((k, i) => {
    if (!run.takenBrass.has(i) && run.explored.has(keyOf(k.x, k.y))) dot(k.x, k.y, P.key, Math.max(2.6, cell * 0.3));
  });
  for (const wd of run.wardens) {
    if (run.explored.has(keyOf(wd.x, wd.y))) dot(wd.px, wd.py, P.warden, Math.max(2.6, cell * 0.3));
  }
  dot(maze.exit.x, maze.exit.y, P.exit, Math.max(3.4, cell * 0.42));
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(ox + (maze.exit.x + 0.5) * cell, oy + (maze.exit.y + 0.5) * cell, Math.max(4.6, cell * 0.55), 0, Math.PI * 2);
  ctx.stroke();
  dot(run.player.px, run.player.py, P.amber, Math.max(3.4, cell * 0.42));
  ctx.strokeStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(ox + (run.player.px + 0.5) * cell, oy + (run.player.py + 0.5) * cell, Math.max(4.6, cell * 0.55), 0, Math.PI * 2);
  ctx.stroke();
}

function bar(ctx, x, y, w, frac, color) {
  rr(ctx, x, y, w, 10, 5);
  ctx.fillStyle = '#0d1129';
  ctx.fill();
  if (frac > 0) {
    rr(ctx, x, y, Math.max(10, w * Math.min(1, frac)), 10, 5);
    ctx.fillStyle = color;
    ctx.fill();
  }
}

function keyIcon(ctx, x, y, color, filled) {
  ctx.save();
  ctx.globalAlpha = filled ? 1 : 0.28;
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x + 5, y + 5); ctx.lineTo(x + 16, y + 16);
  ctx.moveTo(x + 11, y + 11); ctx.lineTo(x + 17, y + 6);
  ctx.stroke();
  ctx.restore();
}

function heartIcon(ctx, x, y, filled) {
  ctx.save();
  ctx.globalAlpha = filled ? 1 : 0.22;
  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.moveTo(x, y + 9);
  ctx.bezierCurveTo(x - 14, y - 2, x - 8, y - 13, x, y - 5);
  ctx.bezierCurveTo(x + 8, y - 13, x + 14, y - 2, x, y + 9);
  ctx.fill();
  ctx.restore();
}

function drawHud(ctx, run) {
  const { x, y, w } = PANEL;
  rr(ctx, x, y, w, PANEL.h, 16);
  ctx.fillStyle = 'rgba(21,26,56,0.94)';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  const pad = x + 20;
  let cy = y + 30;
  text(ctx, `DEPTH ${run.depthIndex + 1} OF 12`, pad, cy, 14, P.faint, 'left', '800');
  cy += 30;
  text(ctx, run.cfg.name, pad, cy, 27, P.text, 'left', '800', 'Georgia, serif');
  cy += 34;
  // Clock and count — the run is timed and counted, big and unmissable.
  text(ctx, fmtTime(run.time), pad, cy + 12, 44, run.time <= run.cfg.par ? P.lantern : P.ember, 'left', '800');
  text(ctx, `PAR ${fmtTime(run.cfg.par)}`, x + w - 20, cy, 15, P.dim, 'right', '800');
  text(ctx, `STEPS ${run.steps}`, x + w - 20, cy + 26, 19, P.text, 'right', '800');
  cy += 58;
  text(ctx, 'MAP FILLED', pad, cy, 13, P.faint, 'left', '800');
  text(ctx, `${run.exploredPct}%`, x + w - 20, cy, 15, P.exit, 'right', '800');
  cy += 14;
  bar(ctx, pad, cy, w - 40, run.exploredPct / 100, P.exit);
  cy += 30;
  drawMinimap(ctx, run, pad, cy, w - 40, 196);
  cy += 196 + 26;
  // Keys, hearts, tools.
  text(ctx, 'BRASS KEYS', pad, cy, 13, P.faint, 'left', '800');
  for (let i = 0; i < run.cfg.brass; i++) keyIcon(ctx, pad + 112 + i * 31, cy, P.key, i < run.brass);
  for (let i = 0; i < 3; i++) heartIcon(ctx, x + w - 92 + i * 34, cy, i < run.hearts);
  cy += 34;
  text(ctx, `SILVER ${run.silver}`, pad, cy, 16, P.silver, 'left', '800');
  text(ctx, `SMASH ${run.smashLeft}`, pad + 104, cy, 16, P.amber, 'left', '800');
  text(ctx, `CHALK ${run.chalkLeft}`, pad + 204, cy, 16, P.chalk, 'left', '800');
  cy += 32;
  if (run.oilBoost > 0) {
    text(ctx, `LANTERN OIL ${Math.ceil(run.oilBoost)}s`, pad, cy, 15, P.oil, 'left', '800');
  } else if (run.wardens.length) {
    text(ctx, 'WARDEN ALERT', pad, cy, 13, P.faint, 'left', '800');
    bar(ctx, pad + 118, cy - 5, w - 158, run.alert, P.warden);
  } else {
    text(ctx, 'NO WARDENS ON THIS DEPTH', pad, cy, 13, P.faint, 'left', '800');
  }
  cy += 36;
  // Objective / message.
  rr(ctx, pad, cy - 16, w - 40, 62, 10);
  ctx.fillStyle = '#0d1129';
  ctx.fill();
  ctx.strokeStyle = P.panelEdge;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  wrapText(ctx, run.messageT > 0 ? run.message : objective(run), pad + 12, cy - 2, w - 64, 16, P.text);
  cy += 66;
  text(ctx, 'WASD / arrows move · click walks', pad, cy, 13.5, P.dim, 'left', '600');
  cy += 20;
  text(ctx, 'SPACE smash · C chalk · P pause · R retry', pad, cy, 13.5, P.dim, 'left', '600');
}

function objective(run) {
  if (run.finished) return 'Depth cleared.';
  if (!run.exitOpen) return `Find ${run.cfg.brass - run.brass} more brass key(s). Gold keys hide in dead ends.`;
  return 'The exit gate is open. Reach the green arch!';
}

function wrapText(ctx, str, x, y, maxW, size, color) {
  ctx.font = `600 ${size}px system-ui, sans-serif`;
  ctx.fillStyle = color;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = str.split(' ');
  let line = '';
  let ly = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      ctx.fillText(line, x, ly);
      ly += size + 5;
      line = word;
    } else line = test;
  }
  if (line) ctx.fillText(line, x, ly);
}

function drawHeader(ctx, run) {
  text(ctx, 'LANTERNDEEP', 28, 40, 30, P.lantern, 'left', '800', 'Georgia, serif');
  text(ctx, 'twelve depths · four tools · three kinds of warden', 28, 66, 14.5, P.dim);
  const label = run.exitOpen ? 'EXIT OPEN — GO!' : `EXIT CHAINED · ${run.brass}/${run.cfg.brass} BRASS KEYS`;
  ctx.font = '800 16px system-ui, sans-serif';
  const w = ctx.measureText(label).width + 34;
  rr(ctx, VIEW.w - 28 - w, 22, w, 38, 19);
  ctx.fillStyle = run.exitOpen ? 'rgba(14,122,77,0.95)' : 'rgba(90,64,8,0.95)';
  ctx.fill();
  ctx.strokeStyle = run.exitOpen ? P.exit : P.key;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, label, VIEW.w - 28 - w / 2, 42, 16, '#ffffff', 'center', '800');
}

export function drawRun(ctx, run, t, ui) {
  drawBackdrop(ctx, t);
  ctx.save();
  if (run.shake > 0) {
    const s = run.shake * 14;
    ctx.translate((Math.random() - 0.5) * s, (Math.random() - 0.5) * s);
  }
  drawHeader(ctx, run);
  drawMaze(ctx, run, t);
  drawHud(ctx, run);
  ctx.restore();
  if (run.finished) drawFinish(ctx, run, t);
  else if (run.dead) drawDead(ctx, run);
  else if (ui.paused) drawPause(ctx);
  else if (ui.help) drawHelp(ctx);
}

export const FINISH_BUTTONS = {
  next: { x: 362, y: 562, w: 190, h: 52, label: 'NEXT DEPTH ▸' },
  retry: { x: 568, y: 562, w: 150, h: 52, label: 'RETRY' },
  menu: { x: 734, y: 562, w: 150, h: 52, label: 'DEPTHS' },
};

function button(ctx, b, primary = false) {
  rr(ctx, b.x, b.y, b.w, b.h, 12);
  ctx.fillStyle = primary ? '#e4572e' : '#232a56';
  ctx.fill();
  ctx.strokeStyle = primary ? P.amber : P.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();
  text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2, 17, '#ffffff', 'center', '800');
}

function drawFinish(ctx, run, t) {
  ctx.fillStyle = 'rgba(6,8,24,0.55)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const bw = 620, bh = 492, bx = (VIEW.w - bw) / 2, by = 138;
  rr(ctx, bx, by, bw, bh, 22);
  ctx.fillStyle = 'rgba(18,22,52,0.97)';
  ctx.fill();
  ctx.strokeStyle = P.key;
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Medal.
  const mx = VIEW.w / 2, my = by + 92;
  const medalColors = { GOLD: '#ffd23e', SILVER: '#cfd8ff', BRONZE: '#e08a4c', CLEAR: '#52ffa8' };
  ctx.save();
  ctx.shadowColor = medalColors[run.medal];
  ctx.shadowBlur = 30;
  ctx.fillStyle = medalColors[run.medal];
  ctx.beginPath(); ctx.arc(mx, my, 46, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(mx, my, 46, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(mx, my, 34, 0, Math.PI * 2); ctx.stroke();
  text(ctx, '✦', mx, my + 2, 40, '#5a4008', 'center', '800');
  text(ctx, `${run.medal} — ${run.cfg.name.toUpperCase()} CLEARED`, mx, by + 176, 30, P.text, 'center', '800', 'Georgia, serif');
  const rows = [
    ['TIME', `${fmtTime(run.time)}  (par ${fmtTime(run.cfg.par)})`],
    ['STEPS', `${run.steps}  (par ${run.maze.parSteps})`],
    ['MAP FILLED', `${run.exploredPct}%`],
    ['HEARTS LEFT', `${run.hearts} of 3`],
    ['SCORE', `${run.score}`],
  ];
  rows.forEach(([k, v], i) => {
    const ry = by + 222 + i * 34;
    text(ctx, k, bx + 90, ry, 16, P.faint, 'left', '800');
    text(ctx, v, bx + bw - 90, ry, 19, P.text, 'right', '800');
  });
  if (run.depthIndex < DEPTHS.length - 1) {
    text(ctx, `Next: ${DEPTHS[run.depthIndex + 1].name} — bigger, darker, more wardens.`, mx, by + bh - 96, 15.5, P.dim, 'center', '600');
  }
  button(ctx, FINISH_BUTTONS.next, true);
  button(ctx, FINISH_BUTTONS.retry);
  button(ctx, FINISH_BUTTONS.menu);
}

function drawDead(ctx, run) {
  ctx.fillStyle = 'rgba(20,4,14,0.68)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'THE LANTERN GOES OUT', VIEW.w / 2, 300, 46, P.warden, 'center', '800', 'Georgia, serif');
  text(ctx, `${run.cfg.name} keeps its keeper — for now.`, VIEW.w / 2, 352, 20, P.text, 'center', '600');
  text(ctx, `Survived ${fmtTime(run.time)} · ${run.steps} steps · map ${run.exploredPct}% filled`, VIEW.w / 2, 390, 17, P.dim, 'center', '600');
  button(ctx, { ...FINISH_BUTTONS.retry, x: 480, y: 440, w: 170, label: 'TRY AGAIN' }, true);
  button(ctx, { ...FINISH_BUTTONS.menu, x: 666, y: 440, w: 150 });
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(6,8,24,0.62)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  text(ctx, 'PAUSED', VIEW.w / 2, 360, 52, P.lantern, 'center', '800', 'Georgia, serif');
  text(ctx, 'P or click to keep descending', VIEW.w / 2, 412, 18, P.dim, 'center', '600');
}

function drawHelp(ctx) {
  ctx.fillStyle = 'rgba(6,8,24,0.78)';
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  const lines = [
    ['HOW TO DESCEND', 34, P.lantern],
    ['Find every brass key — they hide in dead ends — then reach the green EXIT arch.', 19, P.text],
    ['Silver keys open portcullis shortcuts. SPACE smashes a cracked amber wall (limited charges).', 19, P.text],
    ['C drops a chalk mark; your dotted trail and the side map fill in as you explore.', 19, P.text],
    ['Wardens patrol the corridors. A dead end stirs them; a catch costs a heart and +10 seconds.', 19, P.text],
    ['Beat par time for gold. Click any corridor to walk there. H closes this.', 19, P.text],
  ];
  lines.forEach(([str, size, color], i) => {
    text(ctx, str, VIEW.w / 2, 250 + i * 52, size, color, 'center', i === 0 ? '800' : '600', i === 0 ? 'Georgia, serif' : 'system-ui, sans-serif');
  });
}

// ---- Title / depth select -------------------------------------------------

export function titleCardRect(i) {
  const col = i % 4, row = Math.floor(i / 4);
  return { x: 116 + col * 272, y: 282 + row * 104, w: 256, h: 92 };
}
export const START_BUTTON = { x: 490, y: 706, w: 300, h: 52, label: 'LIGHT THE LANTERN ▸' };

export function drawTitle(ctx, preview, selected, cleared, t) {
  drawBackdrop(ctx, t);
  // The selected depth's maze glows behind the title.
  ctx.save();
  ctx.globalAlpha = 0.72;
  drawMaze(ctx, preview, t, { hidePlayer: false });
  ctx.restore();
  const shade = ctx.createLinearGradient(0, 0, 0, VIEW.h);
  shade.addColorStop(0, 'rgba(8,10,30,0.88)');
  shade.addColorStop(0.42, 'rgba(8,10,30,0.72)');
  shade.addColorStop(1, 'rgba(8,10,30,0.92)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);

  text(ctx, 'LANTERNDEEP', VIEW.w / 2, 92, 84, P.lantern, 'center', '800', 'Georgia, serif');
  text(ctx, 'a maze descent in twelve depths — keys in the dead ends, wardens in the dark', VIEW.w / 2, 150, 20, P.text, 'center', '600');
  const stats = '12 NAMED DEPTHS  ·  4 TOOLS  ·  3 KINDS OF WARDEN  ·  PAR TIMES + MEDALS  ·  A MAP THAT FILLS AS YOU GO';
  ctx.font = '800 16px system-ui, sans-serif';
  const sw = ctx.measureText(stats).width + 44;
  rr(ctx, (VIEW.w - sw) / 2, 178, sw, 40, 20);
  ctx.fillStyle = 'rgba(21,26,56,0.95)';
  ctx.fill();
  ctx.strokeStyle = P.amber;
  ctx.lineWidth = 1.8;
  ctx.stroke();
  text(ctx, stats, VIEW.w / 2, 199, 16, P.amber, 'center', '800');

  text(ctx, 'CHOOSE YOUR DEPTH — every one is a fresh procedural maze', VIEW.w / 2, 258, 16, P.dim, 'center', '800');
  DEPTHS.forEach((cfg, i) => {
    const r = { x: 116 + (i % 4) * 272, y: 282 + Math.floor(i / 4) * 104, w: 256, h: 92 };
    const sel = i === selected;
    rr(ctx, r.x, r.y, r.w, r.h, 14);
    ctx.fillStyle = sel ? 'rgba(58,42,20,0.97)' : 'rgba(21,26,56,0.94)';
    ctx.fill();
    ctx.strokeStyle = sel ? P.amber : P.panelEdge;
    ctx.lineWidth = sel ? 3 : 1.6;
    ctx.stroke();
    text(ctx, `${i + 1}`, r.x + 18, r.y + 26, 24, sel ? P.amber : P.faint, 'left', '800', 'Georgia, serif');
    text(ctx, cfg.name, r.x + 48, r.y + 26, 18.5, P.text, 'left', '800');
    if (cleared.has(i)) text(ctx, '✦ CLEARED', r.x + r.w - 14, r.y + 76, 12.5, P.exit, 'right', '800');
    text(ctx, `${cfg.w}×${cfg.h} maze · ${cfg.brass} brass keys`, r.x + 18, r.y + 54, 14.5, P.dim, 'left', '600');
    text(ctx, cfg.wardens ? `${cfg.wardens} warden${cfg.wardens > 1 ? 's' : ''} · par ${fmtTime(cfg.par)}` : `no wardens · par ${fmtTime(cfg.par)}`, r.x + 18, r.y + 76, 14.5, cfg.wardens ? '#ff8fa5' : P.dim, 'left', '600');
  });
  button(ctx, START_BUTTON, true);
  text(ctx, 'WASD / arrows or click to walk · SPACE smash · C chalk · H help · M mute', VIEW.w / 2, 780, 14.5, P.faint, 'center', '600');
}
