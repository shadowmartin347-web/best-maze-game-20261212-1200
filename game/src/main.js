// main.js — boot, the fixed-timestep loop, and wiring input to the world.
// URL options: ?seed=<anything> builds that maze; ?shot=start|play|deep|end
// stages the real game at a frozen moment for the maker's screenshots.

import { World } from "./world.js";
import { SoundBank } from "./audio.js";
import { Input } from "./input.js";
import { draw, cellAtPoint, dpadButtons, VIEW_W, VIEW_H } from "./render.js";

const canvas = document.getElementById("game");
const status = document.getElementById("status");
canvas.width = VIEW_W;
canvas.height = VIEW_H;
const ctx = canvas.getContext("2d");

const params = new URLSearchParams(location.search);
const seed = params.get("seed") || "lanterndeep";
const shot = params.get("shot");
const sound = new SoundBank();
const world = new World(seed, sound);
if (shot) world.stageShot(shot);

let lastAnnounced = "";
function announce() {
  const line = `${world.spec.name}. ${world.objectiveText()}. ${Math.ceil(world.timeLeft)} seconds left, map ${world.exploredPercent}% inked.`;
  if (line !== lastAnnounced) { lastAnnounced = line; status.textContent = line; }
}

function confirm() {
  sound.ensure();
  sound.startAmbient();
  if (world.state === "title" || world.state === "gameover" || world.state === "victory") world.startRun();
  else if (world.state === "cleared") world.nextLevel();
  else if (world.state === "paused" || world.state === "help") world.state = "playing";
}

const input = new Input(canvas, {
  onSteer() {
    sound.ensure();
    if (world.state === "title") confirm();
  },
  onSwipe(dir) {
    sound.ensure();
    if (world.state !== "playing") { confirm(); return; }
    world.steer(dir);
  },
  onTap(point) {
    sound.ensure();
    sound.startAmbient();
    if (world.state !== "playing") { confirm(); return; }
    for (const b of dpadButtons()) {
      if (point.x >= b.x && point.x <= b.x + b.w && point.y >= b.y && point.y <= b.y + b.h) {
        world.steer(b.dir);
        return;
      }
    }
    const cell = cellAtPoint(world, point.x, point.y);
    if (cell) world.walkTo(cell.x, cell.y);
  },
  onFlare() { sound.ensure(); world.useFlare(); },
  onChalk() { sound.ensure(); world.useChalk(); },
  onPause() {
    if (world.state === "playing") world.state = "paused";
    else if (world.state === "paused") world.state = "playing";
  },
  onHelp() {
    if (world.state === "playing" || world.state === "paused") world.state = "help";
    else if (world.state === "help") world.state = "playing";
  },
  onMute() {
    sound.ensure();
    const muted = sound.toggleMute();
    world.say(muted ? "Sound off." : "Sound on.", 1.6);
  },
  onRestart() {
    if (world.state === "playing" || world.state === "paused" || world.state === "gameover") {
      const depth = world.levelIndex;
      const score = world.score;
      world.loadLevel(depth);
      world.score = score;
      world.state = "playing";
      world.say("Depth restarted — the maze is the same, the map is blank.", 3);
    }
  },
  onConfirm: confirm,
  onDigit(n) {
    if (world.state === "title" && n >= 1 && n <= 5) {
      world.startRun();
      if (n > 1) { world.loadLevel(n - 1); world.state = "playing"; }
    }
  },
});

// Fixed timestep so movement and wardens behave the same at any refresh
// rate; in shot mode the world is frozen at its staged moment.
let last = performance.now();
let accumulator = 0;
const STEP = 1 / 60;
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (!shot) {
    accumulator += dt;
    while (accumulator >= STEP) {
      world.update(STEP, input);
      accumulator -= STEP;
    }
  } else if (!world.time) {
    world.time = 12.5; // a fixed, flattering moment for torch flicker
    world.updateParticles(0);
  }
  draw(ctx, world);
  announce();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small read-only handle for automated play-testing.
window.__lanterndeep = {
  snapshot() {
    return {
      state: world.state,
      depth: world.levelIndex + 1,
      steps: world.steps,
      score: world.score,
      keysHeld: world.keysHeld,
      keysNeeded: world.spec.keys,
      exploredPercent: world.exploredPercent,
      fingerprint: world.fingerprint,
      player: { x: Math.round(world.player.x), y: Math.round(world.player.y) },
      exit: { ...world.exit },
      timeLeft: Math.round(world.timeLeft),
    };
  },
  start: confirm,
};
