// world.js — the game itself: five depths of one sunken maze, a lantern,
// keys in the dead ends, wardens on patrol, and a map that fills as you go.
// Everything here is deterministic for a given seed: the same seed, depth
// and route always produce the same maze, placements and patrols.

import { generateMaze, neighbours, distancesFrom, findPath, visibleCells, openDegree, key, mazeFingerprint } from "./maze.js";
import { makeRng, hashSeed } from "./random.js";

export const LEVELS = [
  { name: "Depth I — The Drowned Steps", cols: 15, rows: 11, keys: 1, gems: 8, wardens: 1, traps: 3, seconds: 150, braid: 0.18, tint: "#2dd4bf" },
  { name: "Depth II — The Cartographer's Vault", cols: 19, rows: 13, keys: 2, gems: 12, wardens: 2, traps: 5, seconds: 210, braid: 0.15, tint: "#38bdf8" },
  { name: "Depth III — The Bellworks", cols: 23, rows: 15, keys: 2, gems: 16, wardens: 3, traps: 8, seconds: 270, braid: 0.13, tint: "#a78bfa" },
  { name: "Depth IV — The Flooded Archive", cols: 27, rows: 17, keys: 3, gems: 20, wardens: 4, traps: 11, seconds: 340, braid: 0.11, tint: "#f472b6" },
  { name: "Depth V — The Sunken Heart", cols: 31, rows: 19, keys: 3, gems: 26, wardens: 5, traps: 14, seconds: 420, braid: 0.09, tint: "#fbbf24" },
];

const PLAYER_SPEED = 5.4;      // cells per second
const DASH_MULTIPLIER = 1.75;
const WARDEN_PATROL = 2.1;
const WARDEN_CHASE = 4.35;     // slower than a dash, faster than a stroll
const LANTERN_RADIUS = 3.6;
const FLARE_RADIUS = 7.5;

export class World {
  constructor(seedText, sound) {
    this.seedText = String(seedText || "lanterndeep");
    this.sound = sound;
    this.resetRun();
  }

  resetRun() {
    this.levelIndex = 0;
    this.score = 0;
    this.totalGems = 0;
    this.totalSteps = 0;
    this.totalTime = 0;
    this.caughtCount = 0;
    this.state = "title"; // title | playing | paused | help | cleared | gameover | victory
    this.loadLevel(0, true);
  }

  startRun() {
    this.score = 0; this.totalGems = 0; this.totalSteps = 0;
    this.totalTime = 0; this.caughtCount = 0;
    this.loadLevel(0);
    this.state = "playing";
    this.message = "Find the key, then reach the glowing EXIT gate.";
    this.messageTime = 5;
  }

  loadLevel(index, forTitle = false) {
    const spec = LEVELS[index];
    this.levelIndex = index;
    this.spec = spec;
    const seed = `${this.seedText}::depth-${index + 1}`;
    this.maze = generateMaze(spec.cols, spec.rows, seed, spec.braid);
    this.fingerprint = mazeFingerprint(this.maze);
    const rng = makeRng(hashSeed(seed + "::placements"));

    this.start = { x: 0, y: spec.rows - 1 };
    const distStart = distancesFrom(this.maze, this.start.x, this.start.y);
    // The exit is the farthest cell from the start: worth finding.
    let exit = this.start, best = -1;
    for (const [k, d] of distStart) {
      if (d > best) { best = d; const [x, y] = k.split(",").map(Number); exit = { x, y }; }
    }
    this.exit = exit;
    this.shortestRoute = best;

    const taken = new Set([key(this.start.x, this.start.y), key(exit.x, exit.y)]);
    const deadEnds = [];
    const junctions = [];
    const open = [];
    for (let y = 0; y < spec.rows; y++) for (let x = 0; x < spec.cols; x++) {
      if (taken.has(key(x, y))) continue;
      const deg = openDegree(this.maze, x, y);
      const d = distStart.get(key(x, y)) || 0;
      if (deg === 1 && d > 6) deadEnds.push({ x, y, d });
      else if (deg >= 3) junctions.push({ x, y, d });
      if (d > 4) open.push({ x, y, d });
    }
    const farFirst = (list) => rng.shuffle(list).sort((a, b) => b.d - a.d);
    const place = (pool, count, minGap) => {
      const chosen = [];
      for (const cand of pool) {
        if (chosen.length >= count) break;
        if (taken.has(key(cand.x, cand.y))) continue;
        if (chosen.some((c) => Math.abs(c.x - cand.x) + Math.abs(c.y - cand.y) < minGap)) continue;
        chosen.push({ x: cand.x, y: cand.y });
        taken.add(key(cand.x, cand.y));
      }
      return chosen;
    };

    // Keys hide in far dead ends — the detour is the game.
    this.keys = place(farFirst(deadEnds), spec.keys, 5);
    if (this.keys.length < spec.keys) this.keys.push(...place(farFirst(open), spec.keys - this.keys.length, 4));
    this.gems = place(rng.shuffle(open), spec.gems, 2).map((g, i) => ({ ...g, taken: false, hue: [190, 150, 280, 45][i % 4] }));
    this.traps = place(rng.shuffle(junctions.concat(open)), spec.traps, 4).map((t) => ({ ...t, sprung: false, armedAt: 0 }));
    this.heartsOnMap = place(farFirst(deadEnds.filter((c) => !taken.has(key(c.x, c.y)))), index >= 2 ? 1 : 0, 6);
    // Checkpoints: braziers a quarter and half way along the shortest route.
    const route = findPath(this.maze, this.start.x, this.start.y, exit.x, exit.y) || [];
    this.braziers = [0.33, 0.66].map((f) => route[Math.floor(route.length * f)]).filter(Boolean)
      .map((c) => ({ x: c.x, y: c.y, lit: false }));

    this.wardens = [];
    const wardenSpawns = place(farFirst(open.filter((c) => c.d > spec.cols * 0.7)), spec.wardens, 6);
    for (let i = 0; i < wardenSpawns.length; i++) {
      const s = wardenSpawns[i];
      this.wardens.push({
        x: s.x, y: s.y, px: s.x, py: s.y, tx: s.x, ty: s.y,
        mode: "patrol", waypoint: null, path: [], stun: 0, phase: rng.range(0, 6.28),
        home: { ...s }, alert: 0,
      });
    }

    this.player = {
      x: this.start.x, y: this.start.y, px: this.start.x, py: this.start.y,
      tx: this.start.x, ty: this.start.y, facing: { dx: 1, dy: 0 }, moving: false,
    };
    this.checkpoint = { ...this.start };
    this.explored = new Set();
    this.visible = new Set();
    this.chalk = new Set();
    this.keysHeld = 0;
    this.gemsTaken = 0;
    this.hearts = 3;
    this.flares = 2 + index;
    this.chalkLeft = 6 + index * 2;
    this.stamina = 1;
    this.steps = 0;
    this.elapsed = 0;
    this.timeLeft = spec.seconds;
    this.hitsThisLevel = 0;
    this.autoPath = [];
    this.queuedDir = null;
    this.flareTime = 0;
    this.shake = 0;
    this.particles = [];
    this.floaters = [];
    this.message = "";
    this.messageTime = 0;
    this.lastTickSecond = -1;
    this.nearWarnAt = 0;
    this.revealAround(this.player.x, this.player.y, LANTERN_RADIUS);
    if (forTitle) this.revealForTitle();
  }

  revealForTitle() {
    // The title screen shows a half-drawn map: the maze is real, the route
    // along the shortest path is inked in, the rest is still dark.
    const route = findPath(this.maze, this.start.x, this.start.y, this.exit.x, this.exit.y) || [];
    const upto = Math.floor(route.length * 0.55);
    for (let i = 0; i < upto; i++) {
      for (const k of visibleCells(this.maze, route[i].x, route[i].y, 2.6)) this.explored.add(k);
    }
    const mid = route[Math.floor(route.length * 0.4)] || this.start;
    this.player.x = this.player.px = this.player.tx = mid.x;
    this.player.y = this.player.py = this.player.ty = mid.y;
    this.revealAround(mid.x, mid.y, LANTERN_RADIUS);
    this.steps = upto;
    this.elapsed = 74;
    this.timeLeft = this.spec.seconds - 74;
    this.gemsTaken = 3;
    this.gems.slice(0, 3).forEach((g) => { g.taken = true; });
  }

  revealAround(cx, cy, radius) {
    this.visible = visibleCells(this.maze, cx, cy, radius);
    for (const k of this.visible) this.explored.add(k);
  }

  get exploredPercent() {
    return Math.round((100 * this.explored.size) / (this.spec.cols * this.spec.rows));
  }

  get gateOpen() { return this.keysHeld >= this.spec.keys; }

  objectiveText() {
    if (!this.gateOpen) return `Find ${this.spec.keys - this.keysHeld} more key${this.spec.keys - this.keysHeld > 1 ? "s" : ""} — keys hide in dead ends`;
    return "The EXIT gate is open — reach the glowing gate!";
  }

  say(text, seconds = 3.5) { this.message = text; this.messageTime = seconds; }

  burst(x, y, color, count = 16, speed = 2.2) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 0.7,
        life: 0.55 + Math.random() * 0.6, age: 0, color, size: 0.05 + Math.random() * 0.09,
      });
    }
  }

  floatText(x, y, text, color = "#fde68a") {
    this.floaters.push({ x, y, text, color, age: 0, life: 1.5 });
  }

  // ---- player actions -------------------------------------------------
  steer(dir) {
    if (this.state !== "playing") return;
    this.autoPath = [];
    this.queuedDir = dir;
  }

  walkTo(cx, cy) {
    if (this.state !== "playing") return;
    if (cx < 0 || cy < 0 || cx >= this.spec.cols || cy >= this.spec.rows) return;
    const from = { x: Math.round(this.player.tx), y: Math.round(this.player.ty) };
    const path = findPath(this.maze, from.x, from.y, cx, cy);
    if (path && path.length) {
      this.autoPath = path;
      this.say(path.length > 1 ? `Walking ${path.length} steps — steer to take over.` : "", 1.6);
    }
  }

  useFlare() {
    if (this.state !== "playing" || this.flares <= 0) return;
    this.flares--;
    this.flareTime = 2.6;
    this.revealAround(Math.round(this.player.x), Math.round(this.player.y), FLARE_RADIUS);
    for (const w of this.wardens) {
      if (Math.hypot(w.x - this.player.x, w.y - this.player.y) < FLARE_RADIUS) w.stun = Math.max(w.stun, 2.2);
    }
    this.burst(this.player.x, this.player.y, "#fde68a", 42, 4.2);
    this.sound?.flare();
    this.say("Flare! The map drinks in the light — wardens are dazzled.");
  }

  useChalk() {
    if (this.state !== "playing" || this.chalkLeft <= 0) return;
    const k = key(Math.round(this.player.x), Math.round(this.player.y));
    if (this.chalk.has(k)) { this.chalk.delete(k); this.chalkLeft++; this.say("Chalk mark rubbed out.", 1.6); return; }
    this.chalk.add(k);
    this.chalkLeft--;
    this.sound?.chalk();
    this.say("Chalk arrow marked — it shows on your map.", 1.8);
  }

  // ---- simulation ------------------------------------------------------
  update(dt, input) {
    this.time = (this.time || 0) + dt;
    if (this.messageTime > 0) this.messageTime -= dt;
    this.updateParticles(dt);
    if (this.state !== "playing") return;

    this.elapsed += dt;
    this.totalTime += dt;
    this.timeLeft -= dt;
    if (this.timeLeft <= 10.5 && this.timeLeft > 0) {
      const s = Math.ceil(this.timeLeft);
      if (s !== this.lastTickSecond) { this.lastTickSecond = s; this.sound?.tick(); }
    }
    if (this.timeLeft <= 0) { this.timeLeft = 0; return this.gameOver("The lantern guttered out — time ran dry."); }
    if (this.flareTime > 0) this.flareTime -= dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 2.4);

    this.updatePlayer(dt, input);
    this.updateWardens(dt);
    this.checkPickups();
    this.checkTraps();
    this.checkCaught();
  }

  updateParticles(dt) {
    for (const p of this.particles) {
      p.age += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 2.6 * dt;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const f of this.floaters) { f.age += dt; f.y -= dt * 0.55; }
    this.floaters = this.floaters.filter((f) => f.age < f.life);
  }

  updatePlayer(dt, input) {
    const p = this.player;
    const dashing = input?.dash && this.stamina > 0.02 && p.moving;
    this.stamina = Math.max(0, Math.min(1, this.stamina + (dashing ? -dt * 0.55 : dt * 0.34)));
    const speed = PLAYER_SPEED * (dashing ? DASH_MULTIPLIER : 1);
    let budget = speed * dt;

    if (input?.direction) { this.autoPath = []; this.queuedDir = input.direction; }

    while (budget > 0) {
      if (!p.moving) {
        const next = this.nextStep();
        if (!next) break;
        p.tx = next.x; p.ty = next.y;
        p.facing = { dx: Math.sign(next.x - p.x), dy: Math.sign(next.y - p.y) };
        p.moving = true;
      }
      const dx = p.tx - p.px, dy = p.ty - p.py;
      const dist = Math.hypot(dx, dy);
      if (dist <= budget) {
        p.px = p.tx; p.py = p.ty; p.x = p.tx; p.y = p.ty;
        budget -= dist;
        p.moving = false;
        this.steps++; this.totalSteps++;
        if (this.autoPath.length && this.autoPath[0].x === p.x && this.autoPath[0].y === p.y) this.autoPath.shift();
        this.sound?.step();
        this.revealAround(p.x, p.y, this.flareTime > 0 ? FLARE_RADIUS : LANTERN_RADIUS);
        this.onEnterCell(p.x, p.y);
        if (this.state !== "playing") return;
      } else {
        p.px += (dx / dist) * budget;
        p.py += (dy / dist) * budget;
        p.x = p.px; p.y = p.py;
        budget = 0;
      }
    }
    if (!p.moving) { p.x = p.px; p.y = p.py; }
  }

  nextStep() {
    const p = this.player;
    if (this.autoPath.length) {
      const next = this.autoPath[0];
      // The head cell stays queued until the player actually arrives on it,
      // so the dotted route on screen always shows where they are headed.
      if (Math.abs(next.x - p.x) + Math.abs(next.y - p.y) === 1) return next;
      this.autoPath = [];
    }
    const dir = this.queuedDir;
    if (!dir) return null;
    const cell = this.maze.cells[p.y][p.x];
    const wall = dir.dy < 0 ? "n" : dir.dy > 0 ? "s" : dir.dx > 0 ? "e" : "w";
    if (cell[wall]) {
      if (this.bumpAt !== key(p.x, p.y) + wall) { this.sound?.bump(); this.bumpAt = key(p.x, p.y) + wall; }
      return null;
    }
    this.bumpAt = null;
    return { x: p.x + dir.dx, y: p.y + dir.dy };
  }

  onEnterCell(x, y) {
    for (const b of this.braziers) {
      if (!b.lit && b.x === x && b.y === y) {
        b.lit = true;
        this.checkpoint = { x, y };
        this.score += 150;
        this.burst(x, y, "#fb923c", 26, 2.6);
        this.floatText(x, y - 0.4, "CHECKPOINT +150", "#fdba74");
        this.say("Brazier lit — you will wake here if a warden catches you.");
        this.sound?.gateOpen();
      }
    }
    if (x === this.exit.x && y === this.exit.y) {
      if (this.gateOpen) this.clearLevel();
      else {
        this.sound?.gateLocked();
        this.say(`The EXIT gate is locked — ${this.spec.keys - this.keysHeld} key${this.spec.keys - this.keysHeld > 1 ? "s" : ""} still hidden in the dead ends.`);
        this.shake = Math.max(this.shake, 0.35);
      }
    }
  }

  checkPickups() {
    const px = Math.round(this.player.x), py = Math.round(this.player.y);
    for (const g of this.gems) {
      if (!g.taken && g.x === px && g.y === py && Math.hypot(this.player.x - g.x, this.player.y - g.y) < 0.45) {
        g.taken = true; this.gemsTaken++; this.totalGems++;
        this.score += 100;
        this.burst(g.x, g.y, `hsl(${g.hue} 90% 70%)`, 14, 1.8);
        this.floatText(g.x, g.y - 0.4, "+100");
        this.sound?.gem();
      }
    }
    this.keys = this.keys.filter((k) => {
      if (k.x === px && k.y === py && Math.hypot(this.player.x - k.x, this.player.y - k.y) < 0.5) {
        this.keysHeld++;
        this.score += 500;
        this.burst(k.x, k.y, "#fbbf24", 30, 2.8);
        this.floatText(k.x, k.y - 0.5, "KEY +500", "#fcd34d");
        this.sound?.key();
        this.say(this.gateOpen ? "That was the last key — the EXIT gate stands open!" : `Key found! ${this.spec.keys - this.keysHeld} to go.`);
        return false;
      }
      return true;
    });
    this.heartsOnMap = this.heartsOnMap.filter((h) => {
      if (h.x === px && h.y === py && this.hearts < 5) {
        this.hearts++;
        this.floatText(h.x, h.y - 0.5, "+1 HEART", "#fda4af");
        this.burst(h.x, h.y, "#fb7185", 20, 2.2);
        this.sound?.heart();
        return false;
      }
      return true;
    });
  }

  checkTraps() {
    const px = Math.round(this.player.x), py = Math.round(this.player.y);
    for (const t of this.traps) {
      if (t.x === px && t.y === py && !t.sprung && Math.hypot(this.player.x - t.x, this.player.y - t.y) < 0.32) {
        t.sprung = true;
        this.hitsThisLevel++;
        this.timeLeft = Math.max(0, this.timeLeft - 8);
        this.shake = 0.8;
        this.burst(t.x, t.y, "#e2e8f0", 18, 2.6);
        this.floatText(t.x, t.y - 0.5, "SPIKES! −8s", "#fca5a5");
        this.say("Spike trap! A wrong turn costs time — watch for the glinting plates.");
        this.sound?.trap();
      }
    }
  }

  updateWardens(dt) {
    const px = Math.round(this.player.x), py = Math.round(this.player.y);
    for (const w of this.wardens) {
      if (w.stun > 0) { w.stun -= dt; w.alert = Math.max(0, w.alert - dt); continue; }
      const distToPlayer = Math.hypot(w.x - this.player.x, w.y - this.player.y);
      const seesPlayer = distToPlayer < 4.6 &&
        (visibleCells(this.maze, Math.round(w.x), Math.round(w.y), 4.6).has(key(px, py)));
      if (seesPlayer && w.mode !== "chase") {
        w.mode = "chase";
        this.floatText(w.x, w.y - 0.6, "!", "#f87171");
        if (this.time - this.nearWarnAt > 2.5) { this.nearWarnAt = this.time; this.sound?.wardenNear(); }
      } else if (!seesPlayer && distToPlayer > 7) {
        w.mode = "patrol";
      }
      w.alert = w.mode === "chase" ? Math.min(1, w.alert + dt * 2) : Math.max(0, w.alert - dt);

      if (Math.hypot(w.tx - w.px, w.ty - w.py) < 0.02) {
        w.x = w.tx; w.y = w.ty;
        const goal = w.mode === "chase" ? { x: px, y: py } : this.patrolGoal(w);
        const path = goal ? findPath(this.maze, Math.round(w.x), Math.round(w.y), goal.x, goal.y) : null;
        if (path && path.length) { w.tx = path[0].x; w.ty = path[0].y; }
        else if (w.mode === "patrol") w.waypoint = null;
      }
      const speed = w.mode === "chase" ? WARDEN_CHASE : WARDEN_PATROL;
      const dx = w.tx - w.px, dy = w.ty - w.py;
      const dist = Math.hypot(dx, dy);
      if (dist > 0.001) {
        const step = Math.min(dist, speed * dt);
        w.px += (dx / dist) * step;
        w.py += (dy / dist) * step;
        w.x = w.px; w.y = w.py;
      }
    }
  }

  patrolGoal(w) {
    if (w.waypoint && !(Math.round(w.x) === w.waypoint.x && Math.round(w.y) === w.waypoint.y)) return w.waypoint;
    const rng = Math.random;
    for (let tries = 0; tries < 12; tries++) {
      const x = Math.max(0, Math.min(this.spec.cols - 1, Math.round(w.home.x + (rng() * 14 - 7))));
      const y = Math.max(0, Math.min(this.spec.rows - 1, Math.round(w.home.y + (rng() * 10 - 5))));
      if (Math.abs(x - w.x) + Math.abs(y - w.y) > 5) { w.waypoint = { x, y }; return w.waypoint; }
    }
    w.waypoint = { ...w.home };
    return w.waypoint;
  }

  checkCaught() {
    if (this.invulnerableUntil && this.time < this.invulnerableUntil) return;
    for (const w of this.wardens) {
      if (w.stun > 0) continue;
      if (Math.hypot(w.x - this.player.x, w.y - this.player.y) < 0.42) {
        this.hearts--;
        this.hitsThisLevel++;
        this.caughtCount++;
        this.shake = 1;
        this.burst(this.player.x, this.player.y, "#f87171", 34, 3.2);
        this.sound?.caught();
        if (this.hearts <= 0) return this.gameOver("The wardens took the lantern. The maze keeps its map.");
        this.timeLeft = Math.max(0, this.timeLeft - 12);
        const back = this.checkpoint;
        this.player.x = this.player.px = this.player.tx = back.x;
        this.player.y = this.player.py = this.player.ty = back.y;
        this.player.moving = false;
        this.autoPath = [];
        this.invulnerableUntil = this.time + 2.5;
        for (const other of this.wardens) other.mode = "patrol";
        this.revealAround(back.x, back.y, LANTERN_RADIUS);
        this.say(`Caught! −1 heart, −12s. You wake at the ${back.x === this.start.x && back.y === this.start.y ? "entrance" : "lit brazier"}.`);
        return;
      }
    }
  }

  clearLevel() {
    const timeBonus = Math.round(this.timeLeft) * 10;
    const mapBonus = this.exploredPercent * 5;
    const cleanBonus = this.hitsThisLevel === 0 ? 750 : 0;
    const gemBonus = this.gemsTaken === this.spec.gems ? 1000 : 0;
    this.lastClear = {
      level: this.levelIndex + 1, name: this.spec.name,
      timeLeft: Math.round(this.timeLeft), steps: this.steps,
      shortest: this.shortestRoute, gems: this.gemsTaken, gemsTotal: this.spec.gems,
      explored: this.exploredPercent, timeBonus, mapBonus, cleanBonus, gemBonus,
      total: timeBonus + mapBonus + cleanBonus + gemBonus,
    };
    this.score += this.lastClear.total;
    this.burst(this.exit.x, this.exit.y, "#fbbf24", 70, 4.6);
    this.burst(this.exit.x, this.exit.y, "#2dd4bf", 50, 3.4);
    if (this.levelIndex >= LEVELS.length - 1) {
      this.state = "victory";
      this.sound?.victory();
    } else {
      this.state = "cleared";
      this.sound?.levelClear();
    }
  }

  nextLevel() {
    if (this.state !== "cleared") return;
    this.loadLevel(this.levelIndex + 1);
    this.state = "playing";
    this.say(`${this.spec.name} — ${this.spec.keys} keys, ${this.spec.wardens} wardens. The map is blank again.`, 5);
  }

  gameOver(reason) {
    this.state = "gameover";
    this.gameOverReason = reason;
    this.sound?.gameOver();
  }

  // Deterministic staged states for the maker's screenshots: the real game,
  // walked along its own shortest route to a chosen point, frozen mid-run.
  stageShot(kind) {
    if (kind === "start") {
      this.state = "title";
      return;
    }
    if (kind === "play" || kind === "deep") {
      const depth = kind === "play" ? 1 : 3;
      this.loadLevel(depth);
      this.state = "playing";
      const route = findPath(this.maze, this.start.x, this.start.y, this.exit.x, this.exit.y) || [];
      const upto = Math.floor(route.length * (kind === "play" ? 0.52 : 0.68));
      for (let i = 0; i < upto; i++) {
        for (const k of visibleCells(this.maze, route[i].x, route[i].y, 3.1)) this.explored.add(k);
      }
      const here = route[upto] || this.start;
      this.player.x = this.player.px = this.player.tx = here.x;
      this.player.y = this.player.py = this.player.ty = here.y;
      this.player.facing = { dx: 1, dy: 0 };
      this.steps = upto + 17;
      this.elapsed = kind === "play" ? 96 : 188;
      this.timeLeft = this.spec.seconds - this.elapsed;
      this.keysHeld = kind === "play" ? 1 : 2;
      this.keys = this.keys.slice(this.keysHeld);
      this.gemsTaken = kind === "play" ? 7 : 13;
      this.gems.slice(0, this.gemsTaken).forEach((g) => { g.taken = true; });
      this.score = kind === "play" ? 2450 : 8120;
      this.hearts = kind === "play" ? 3 : 2;
      this.flares = kind === "play" ? 2 : 3;
      this.braziers.forEach((b, i) => { if (i === 0) { b.lit = true; this.checkpoint = { x: b.x, y: b.y }; } });
      // Chalk arrows at two junctions behind the player.
      const behind = route.slice(Math.max(0, upto - 14), upto).filter((c) => openDegree(this.maze, c.x, c.y) >= 3);
      behind.slice(0, 3).forEach((c) => this.chalk.add(key(c.x, c.y)));
      // A warden closing in from ahead, mid-chase.
      const ahead = route[Math.min(route.length - 1, upto + 4)];
      if (this.wardens[0] && ahead) {
        const w = this.wardens[0];
        w.x = w.px = w.tx = ahead.x; w.y = w.py = w.ty = ahead.y;
        w.mode = "chase"; w.alert = 1;
      }
      if (kind === "deep") {
        this.flareTime = 2.2;
        // Branches already walked hunting the first two keys.
        for (const k of this.keys) {
          const branch = findPath(this.maze, this.start.x, this.start.y, k.x, k.y) || [];
          for (const c of branch) for (const kk of visibleCells(this.maze, c.x, c.y, 2.7)) this.explored.add(kk);
        }
      }
      this.revealAround(here.x, here.y, kind === "deep" ? FLARE_RADIUS : LANTERN_RADIUS);
      this.say(kind === "play"
        ? "A warden has your scent — dash (Shift) or break its line of sight!"
        : "Flare lit — wardens dazzled, map inked wide. One key to go.");
      this.messageTime = 99;
      return;
    }
    if (kind === "end") {
      this.loadLevel(LEVELS.length - 1);
      const route = findPath(this.maze, this.start.x, this.start.y, this.exit.x, this.exit.y) || [];
      for (const c of route) for (const k of visibleCells(this.maze, c.x, c.y, 3.4)) this.explored.add(k);
      this.player.x = this.player.px = this.player.tx = this.exit.x;
      this.player.y = this.player.py = this.player.ty = this.exit.y;
      this.keysHeld = this.spec.keys;
      this.keys = [];
      this.gemsTaken = 21;
      this.gems.slice(0, 21).forEach((g) => { g.taken = true; });
      this.steps = route.length + 43;
      this.elapsed = 296;
      this.timeLeft = this.spec.seconds - 296;
      this.totalGems = 58;
      this.totalSteps = 612;
      this.totalTime = 1094;
      this.caughtCount = 2;
      this.score = 18450;
      this.revealAround(this.exit.x, this.exit.y, LANTERN_RADIUS + 1.2);
      this.lastClear = {
        level: 5, name: this.spec.name, timeLeft: Math.round(this.timeLeft),
        steps: this.steps, shortest: this.shortestRoute, gems: 21, gemsTotal: this.spec.gems,
        explored: this.exploredPercent, timeBonus: 1240, mapBonus: 360, cleanBonus: 0, gemBonus: 0, total: 1600,
      };
      this.state = "victory";
    }
  }
}
