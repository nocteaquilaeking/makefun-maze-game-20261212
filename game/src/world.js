// world.js — one run of LANTERNDEEP: the keeper, the wardens, the tools,
// the clock and the count. Rendering reads this; input nudges it; nothing
// here knows about pixels.

import { DEPTHS } from './config.js';
import { DIRS, opp, edgeKey, keyOf, generateMaze, findPath } from './maze-gen.js';
import { makeRng } from './random.js';
import { sfx } from './audio.js';

const STEP_MS = 118; // one cell of travel

export class Run {
  constructor(depthIndex, seed) {
    this.depthIndex = depthIndex;
    this.cfg = DEPTHS[depthIndex];
    this.seed = seed;
    this.maze = generateMaze(this.cfg, seed * 7919 + depthIndex * 104729 + 13);
    this.rng = makeRng(seed * 31 + depthIndex * 7 + 5);
    const s = this.maze.start;
    this.player = { x: s.x, y: s.y, px: s.x, py: s.y, fromX: s.x, fromY: s.y, moveT: 1, facing: 1, moving: false };
    this.queue = [];        // queued directions (held keys / click path)
    this.held = null;       // currently held direction
    this.steps = 0;
    this.time = 0;
    this.started = false;
    this.finished = false;
    this.dead = false;
    this.hearts = 3;
    this.brass = 0;
    this.silver = 0;
    this.smashLeft = this.cfg.smash;
    this.chalkLeft = 6;
    this.oilBoost = 0;      // seconds of widened lantern
    this.alert = 0;         // warden alert 0..1 — wrong turns feed it
    this.invuln = 0;
    this.bumpT = 0;
    this.shake = 0;
    this.message = '';
    this.messageT = 0;
    this.explored = new Set();
    this.visited = new Set([keyOf(s.x, s.y)]);
    this.chalkMarks = new Set();
    this.trail = [{ x: s.x, y: s.y }];
    this.openGates = new Set();
    this.smashed = new Set();
    this.takenBrass = new Set();
    this.takenSilver = new Set();
    this.takenOil = new Set();
    this.takenChalk = new Set();
    this.wardens = this.maze.wardenSpawns.map((p, i) => ({
      x: p.x, y: p.y, px: p.x, py: p.y, fromX: p.x, fromY: p.y,
      moveT: 1, dir: i % 4, speed: this.cfg.wardenSpeed * (0.9 + i * 0.12),
      kind: i % 3, // 0 patroller, 1 hunter, 2 sentinel
    }));
    this.particles = [];
    this.reveal(s.x, s.y);
    this.say(`${this.cfg.name} — find ${this.cfg.brass} brass key${this.cfg.brass > 1 ? 's' : ''}, then the exit.`);
  }

  say(text, secs = 3.2) { this.message = text; this.messageT = secs; }
  get lanternRadius() { return this.cfg.lantern + (this.oilBoost > 0 ? 1.6 : 0); }
  get exploredPct() { return Math.round((this.explored.size / (this.maze.w * this.maze.h)) * 100); }
  get exitOpen() { return this.brass >= this.cfg.brass; }

  reveal(x, y) {
    const r = Math.ceil(this.lanternRadius);
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (dx * dx + dy * dy > (r + 0.4) * (r + 0.4)) continue;
        const cx = x + dx, cy = y + dy;
        if (cx >= 0 && cy >= 0 && cx < this.maze.w && cy < this.maze.h) this.explored.add(keyOf(cx, cy));
      }
    }
  }

  // Can the keeper step from (x,y) in direction d? Returns 'open', 'wall',
  // 'cracked' or 'gate'.
  passage(x, y, d) {
    const cell = this.maze.cells[y * this.maze.w + x];
    if (cell.walls[d]) {
      return this.maze.cracked.has(edgeKey(x, y, d)) && !this.smashed.has(edgeKey(x, y, d)) ? 'cracked' : 'wall';
    }
    const ek = edgeKey(x, y, d);
    if (this.maze.gates.has(ek) && !this.openGates.has(ek)) return 'gate';
    return 'open';
  }

  tryStep(d) {
    const p = this.player;
    p.facing = d;
    const kind = this.passage(p.x, p.y, d);
    if (kind === 'wall' || kind === 'cracked') {
      this.bumpT = 0.16;
      sfx.bump();
      if (kind === 'cracked') this.say(this.smashLeft > 0 ? 'Cracked wall — SPACE smashes through it.' : 'Cracked wall, but no smash charges left.');
      return false;
    }
    if (kind === 'gate') {
      if (this.silver > 0) {
        this.silver--;
        this.openGates.add(edgeKey(p.x, p.y, d));
        sfx.gate();
        this.say('Silver key turns. The portcullis grinds up.');
        this.burst(p.x + DIRS[d].dx / 2, p.y + DIRS[d].dy / 2, '#cfd8ff', 10);
      } else {
        sfx.locked();
        this.say('A portcullis. It wants a silver key.');
        this.bumpT = 0.16;
        return false;
      }
    }
    p.fromX = p.x; p.fromY = p.y;
    p.x += DIRS[d].dx; p.y += DIRS[d].dy;
    p.moveT = 0; p.moving = true;
    this.steps++;
    this.started = true;
    sfx.step();
    return true;
  }

  smash() {
    const p = this.player;
    // Smash the cracked wall you face, else any cracked wall beside you.
    const order = [p.facing, 0, 1, 2, 3];
    for (const d of order) {
      if (this.passage(p.x, p.y, d) !== 'cracked') continue;
      if (this.smashLeft <= 0) { sfx.locked(); this.say('No smash charges left.'); return; }
      const ek = edgeKey(p.x, p.y, d);
      this.smashed.add(ek);
      const cell = this.maze.cells[p.y * this.maze.w + p.x];
      const nx = p.x + DIRS[d].dx, ny = p.y + DIRS[d].dy;
      cell.walls[d] = false;
      this.maze.cells[ny * this.maze.w + nx].walls[opp(d)] = false;
      this.smashLeft--;
      this.shake = 0.35;
      this.alert = Math.min(1, this.alert + 0.25);
      sfx.smash();
      this.say('The cracked wall gives way. The wardens heard that.');
      this.burst(p.x + DIRS[d].dx / 2, p.y + DIRS[d].dy / 2, '#a7add6', 26);
      this.reveal(p.x, p.y);
      return;
    }
    this.say('No cracked wall within reach.');
  }

  dropChalk() {
    const k = keyOf(this.player.x, this.player.y);
    if (this.chalkMarks.has(k)) { this.say('Already chalked here.'); return; }
    if (this.chalkLeft <= 0) { sfx.locked(); this.say('Out of chalk. Find a chalk pile.'); return; }
    this.chalkLeft--;
    this.chalkMarks.add(k);
    sfx.chalk();
    this.say('Chalk mark left. Wrong turns will know themselves.');
  }

  walkTo(tx, ty) {
    const path = findPath(this.maze, { x: this.player.x, y: this.player.y }, { x: tx, y: ty }, this.openGates);
    if (!path || !path.length) return false;
    this.queue = [];
    let cx = this.player.x, cy = this.player.y;
    for (const step of path) {
      const d = DIRS.findIndex((dir) => cx + dir.dx === step.x && cy + dir.dy === step.y);
      this.queue.push(d);
      cx = step.x; cy = step.y;
    }
    return true;
  }

  arrive() {
    const p = this.player;
    const k = keyOf(p.x, p.y);
    const wasVisited = this.visited.has(k);
    this.visited.add(k);
    this.trail.push({ x: p.x, y: p.y });
    if (this.trail.length > 400) this.trail.shift();
    this.reveal(p.x, p.y);

    const grab = (list, taken, fn) => {
      list.forEach((item, i) => {
        if (item.x === p.x && item.y === p.y && !taken.has(i)) { taken.add(i); fn(); }
      });
    };
    grab(this.maze.brassKeys, this.takenBrass, () => {
      this.brass++;
      sfx.key();
      this.burst(p.x, p.y, '#ffd23e', 18);
      this.say(this.exitOpen ? 'The last brass key! The exit gate stands open — run!' : `Brass key ${this.brass} of ${this.cfg.brass}.`);
    });
    grab(this.maze.silverKeys, this.takenSilver, () => {
      this.silver++;
      sfx.silver();
      this.burst(p.x, p.y, '#cfd8ff', 12);
      this.say('Silver key — it opens one portcullis shortcut.');
    });
    grab(this.maze.oilFlasks, this.takenOil, () => {
      this.oilBoost = 25;
      sfx.oil();
      this.burst(p.x, p.y, '#4dd8ff', 14);
      this.say('Lantern oil! Your light widens for 25 seconds.');
      this.reveal(p.x, p.y);
    });
    grab(this.maze.chalkPiles, this.takenChalk, () => {
      this.chalkLeft += 6;
      sfx.chalk();
      this.say('+6 chalk.');
    });

    // A dead end you have never seen costs alert: the wardens stir.
    const cell = this.maze.cells[p.y * this.maze.w + p.x];
    const openCount = [0, 1, 2, 3].filter((d) => this.passage(p.x, p.y, d) === 'open').length;
    const isExit = p.x === this.maze.exit.x && p.y === this.maze.exit.y;
    if (openCount <= 1 && !wasVisited && !isExit && this.wardens.length) {
      this.alert = Math.min(1, this.alert + 0.18);
      sfx.deadEnd();
      this.say('Dead end. Somewhere, a warden turns its head.');
    }

    if (isExit) {
      if (this.exitOpen) this.finish();
      else {
        sfx.locked();
        this.say(`The exit gate is chained — ${this.cfg.brass - this.brass} brass key(s) still missing.`);
      }
    }
  }

  finish() {
    this.finished = true;
    this.say(`${this.cfg.name} cleared. The lantern burns on.`);
    sfx.fanfare();
    const par = this.cfg.par;
    this.medal = this.time <= par ? 'GOLD' : this.time <= par * 1.5 ? 'SILVER' : this.time <= par * 2.2 ? 'BRONZE' : 'CLEAR';
    this.score = Math.max(100, Math.round(
      1000 + this.depthIndex * 250 + Math.max(0, (par * 2 - this.time)) * 6
      + this.exploredPct * 4 - this.steps - (3 - this.hearts) * 150,
    ));
    for (let i = 0; i < 90; i++) {
      this.burst(this.maze.exit.x, this.maze.exit.y, ['#52ffa8', '#ffd23e', '#ff7a45', '#4dd8ff'][i % 4], 1);
    }
    // The whole map is revealed on the finish screen.
    for (let y = 0; y < this.maze.h; y++) for (let x = 0; x < this.maze.w; x++) this.explored.add(keyOf(x, y));
  }

  caught(warden) {
    if (this.invuln > 0 || this.finished) return;
    this.hearts--;
    this.time += 10;
    this.alert = 0;
    this.shake = 0.6;
    sfx.sting();
    sfx.heart();
    this.burst(this.player.x, this.player.y, '#ff4d6d', 30);
    if (this.hearts <= 0) {
      this.dead = true;
      this.say('The wardens take the lantern. The deep keeps it.');
      return;
    }
    const s = this.maze.start;
    this.player.x = s.x; this.player.y = s.y;
    this.player.px = s.x; this.player.py = s.y;
    this.player.fromX = s.x; this.player.fromY = s.y;
    this.player.moving = false; this.player.moveT = 1;
    this.queue = [];
    this.invuln = 2.5;
    this.say(`Caught! +10s, back to the entrance. ${this.hearts} heart(s) left.`);
    warden.x = warden.fromX; warden.y = warden.fromY;
  }

  burst(x, y, color, n) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const sp = 0.6 + this.rng() * 2.2;
      this.particles.push({
        x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.6,
        life: 0.7 + this.rng() * 0.7, t: 0, color, size: 0.05 + this.rng() * 0.09,
      });
    }
  }

  update(dt) {
    if (this.messageT > 0) this.messageT -= dt;
    if (this.bumpT > 0) this.bumpT -= dt;
    if (this.shake > 0) this.shake -= dt;
    if (this.invuln > 0) this.invuln -= dt;
    if (this.oilBoost > 0) this.oilBoost -= dt;
    this.alert = Math.max(0, this.alert - dt * 0.02);
    for (const pt of this.particles) {
      pt.t += dt;
      pt.x += pt.vx * dt; pt.y += pt.vy * dt;
      pt.vy += 2.4 * dt;
    }
    this.particles = this.particles.filter((pt) => pt.t < pt.life);
    if (this.finished || this.dead) return;
    if (this.started) this.time += dt;

    // Keeper movement: smooth tween between cells, queued steps chain.
    const p = this.player;
    if (p.moving) {
      p.moveT += (dt * 1000) / STEP_MS;
      if (p.moveT >= 1) {
        p.moveT = 1; p.moving = false;
        p.px = p.x; p.py = p.y;
        this.arrive();
      } else {
        const e = p.moveT;
        p.px = p.fromX + (p.x - p.fromX) * e;
        p.py = p.fromY + (p.y - p.fromY) * e;
      }
    }
    if (!p.moving && !this.finished && !this.dead) {
      let next = null;
      if (this.queue.length) next = this.queue.shift();
      else if (this.held !== null) next = this.held;
      if (next !== null) {
        if (!this.tryStep(next)) this.queue = [];
      }
    }

    // Wardens patrol; hunters bias toward the keeper when alert is high.
    for (const wd of this.wardens) {
      if (wd.moveT < 1) {
        wd.moveT = Math.min(1, wd.moveT + dt * wd.speed * (1 + this.alert * 0.7));
        wd.px = wd.fromX + (wd.x - wd.fromX) * wd.moveT;
        wd.py = wd.fromY + (wd.y - wd.fromY) * wd.moveT;
      } else {
        const options = [0, 1, 2, 3].filter((d) => this.passage(wd.x, wd.y, d) === 'open');
        if (!options.length) continue;
        let choice;
        const forward = options.filter((d) => d !== opp(wd.dir));
        const pool = forward.length ? forward : options;
        if (wd.kind === 1 && this.alert > 0.35 && this.rng() < 0.75) {
          choice = pool.slice().sort((a, b) => {
            const da = Math.abs(wd.x + DIRS[a].dx - p.x) + Math.abs(wd.y + DIRS[a].dy - p.y);
            const db = Math.abs(wd.x + DIRS[b].dx - p.x) + Math.abs(wd.y + DIRS[b].dy - p.y);
            return da - db;
          })[0];
        } else if (wd.kind === 2 && this.rng() < 0.55) {
          choice = pool.includes(wd.dir) ? wd.dir : pool[Math.floor(this.rng() * pool.length)];
        } else {
          choice = pool[Math.floor(this.rng() * pool.length)];
        }
        wd.dir = choice;
        wd.fromX = wd.x; wd.fromY = wd.y;
        wd.x += DIRS[choice].dx; wd.y += DIRS[choice].dy;
        wd.moveT = 0;
      }
      const dx = wd.px - p.px, dy = wd.py - p.py;
      if (dx * dx + dy * dy < 0.3) this.caught(wd);
    }
  }
}
