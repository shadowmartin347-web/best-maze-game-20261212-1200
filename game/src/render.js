// render.js — all drawing: the lantern-lit maze, the parchment map that
// fills as you explore, the HUD, and the title / clear / end panels.
// No images: stone, moss, water, robes and the gate are drawn in code.

import { key } from "./maze.js";
import { cellHash } from "./random.js";
import { LEVELS } from "./world.js";

export const VIEW_W = 1280;
export const VIEW_H = 800;
const MAZE_BOX = { x: 18, y: 92, w: 848, h: 690 };
const PANEL = { x: 884, y: 92, w: 378, h: 690 };

export function mazeGeometry(world) {
  const cell = Math.min(MAZE_BOX.w / world.spec.cols, MAZE_BOX.h / world.spec.rows);
  const w = cell * world.spec.cols;
  const h = cell * world.spec.rows;
  return { cell, x: MAZE_BOX.x + (MAZE_BOX.w - w) / 2, y: MAZE_BOX.y + (MAZE_BOX.h - h) / 2, w, h };
}

export function cellAtPoint(world, px, py) {
  const g = mazeGeometry(world);
  const cx = Math.floor((px - g.x) / g.cell);
  const cy = Math.floor((py - g.y) / g.cell);
  if (cx < 0 || cy < 0 || cx >= world.spec.cols || cy >= world.spec.rows) return null;
  return { x: cx, y: cy };
}

// On-screen direction pad (touch), bottom of the side panel.
export function dpadButtons() {
  const cx = PANEL.x + PANEL.w - 74;
  const cy = PANEL.y + PANEL.h - 76;
  const s = 44;
  return [
    { dir: { dx: 0, dy: -1 }, label: "▲", x: cx - s / 2, y: cy - s - 4, w: s, h: s },
    { dir: { dx: -1, dy: 0 }, label: "◀", x: cx - s - 4, y: cy - s / 2, w: s, h: s },
    { dir: { dx: 1, dy: 0 }, label: "▶", x: cx + 4, y: cy - s / 2, w: s, h: s },
    { dir: { dx: 0, dy: 1 }, label: "▼", x: cx - s / 2, y: cy + 4, w: s, h: s },
  ];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = "left", weight = 600, font = "system-ui, sans-serif") {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px ${font}`;
  ctx.textAlign = align;
  ctx.textBaseline = "middle";
  ctx.fillText(str, x, y);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function draw(ctx, world) {
  const t = world.time || 0;
  const bg = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  bg.addColorStop(0, "#0d1622");
  bg.addColorStop(0.55, "#0a1018");
  bg.addColorStop(1, "#070b11");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  // Drifting motes in the dark.
  ctx.fillStyle = "rgba(148,197,255,0.16)";
  for (let i = 0; i < 46; i++) {
    const mx = (cellHash(i, 3, 9) * VIEW_W + t * (4 + i % 5)) % VIEW_W;
    const my = (cellHash(i, 7, 4) * VIEW_H + Math.sin(t * 0.6 + i) * 9 + VIEW_H) % VIEW_H;
    ctx.beginPath(); ctx.arc(mx, my, 1.4, 0, 6.29); ctx.fill();
  }

  drawTopBar(ctx, world);
  const shake = world.shake > 0 ? world.shake * 7 : 0;
  ctx.save();
  if (shake) ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
  drawMaze(ctx, world, t);
  ctx.restore();
  drawPanel(ctx, world, t);
  if (world.message && world.messageTime > 0 && world.state === "playing") drawToast(ctx, world);
  if (world.state === "title") drawTitle(ctx, world, t);
  else if (world.state === "cleared") drawCleared(ctx, world);
  else if (world.state === "victory") drawVictory(ctx, world);
  else if (world.state === "gameover") drawGameOver(ctx, world);
  else if (world.state === "paused") drawPaused(ctx, world);
  else if (world.state === "help") drawHelp(ctx, world);
}

function drawTopBar(ctx, world) {
  ctx.fillStyle = "rgba(13,24,38,0.92)";
  roundRect(ctx, 18, 14, VIEW_W - 36, 64, 14); ctx.fill();
  ctx.strokeStyle = "rgba(45,212,191,0.35)"; ctx.lineWidth = 1.5; ctx.stroke();
  text(ctx, "🏮 LANTERNDEEP", 40, 38, 27, "#fde68a", "left", 800, "Georgia, serif");
  text(ctx, world.spec.name, 40, 63, 15, "#93c5fd");
  const stats = [
    ["⏱ TIME", formatTime(world.timeLeft), world.timeLeft < 30 ? "#f87171" : "#f8fafc"],
    ["👣 STEPS", String(world.steps), "#f8fafc"],
    ["🗝 KEYS", `${world.keysHeld}/${world.spec.keys}`, world.gateOpen ? "#4ade80" : "#fcd34d"],
    ["💎 GEMS", `${world.gemsTaken}/${world.spec.gems}`, "#67e8f9"],
    ["❤ HEARTS", "♥".repeat(Math.max(0, world.hearts)) + "♡".repeat(Math.max(0, 3 - world.hearts)), "#fb7185"],
    ["★ SCORE", world.score.toLocaleString("en-US"), "#fde68a"],
  ];
  let x = 470;
  for (const [label, value, color] of stats) {
    text(ctx, label, x, 30, 12, "#7d8fa8", "left", 700);
    text(ctx, value, x, 56, 23, color, "left", 800);
    x += label.includes("HEARTS") ? 138 : 122;
  }
}

function drawMaze(ctx, world, t) {
  const g = mazeGeometry(world);
  const { cell } = g;
  ctx.save();
  ctx.shadowColor = "rgba(0,0,0,0.65)";
  ctx.shadowBlur = 26;
  ctx.fillStyle = "#0b1220";
  roundRect(ctx, g.x - 10, g.y - 10, g.w + 20, g.h + 20, 16); ctx.fill();
  ctx.restore();
  ctx.strokeStyle = "rgba(45,212,191,0.28)"; ctx.lineWidth = 2;
  roundRect(ctx, g.x - 10, g.y - 10, g.w + 20, g.h + 20, 16); ctx.stroke();

  const cx = (x) => g.x + (x + 0.5) * cell;
  const cy = (y) => g.y + (y + 0.5) * cell;

  // Floors: warm where the lantern reaches, ink-blue where mapped, near
  // black where nobody has been. The map on the right is what fills in.
  for (let y = 0; y < world.spec.rows; y++) {
    for (let x = 0; x < world.spec.cols; x++) {
      const k = key(x, y);
      const vis = world.visible.has(k);
      const exp = world.explored.has(k);
      const v = cellHash(x, y, world.levelIndex);
      let fill;
      if (vis) fill = `rgb(${52 + v * 16},${58 + v * 14},${66 + v * 12})`;
      else if (exp) fill = `rgb(${26 + v * 8},${34 + v * 9},${48 + v * 10})`;
      else fill = `rgb(${11 + v * 5},${15 + v * 5},${23 + v * 6})`;
      ctx.fillStyle = fill;
      ctx.fillRect(g.x + x * cell, g.y + y * cell, cell + 0.5, cell + 0.5);
      if (exp && v > 0.82) { // puddle sheen
        ctx.fillStyle = vis ? "rgba(125,211,252,0.20)" : "rgba(125,211,252,0.08)";
        ctx.beginPath();
        ctx.ellipse(cx(x), cy(y) + cell * 0.18, cell * 0.3, cell * 0.13, 0, 0, 6.29);
        ctx.fill();
      }
      if (exp && v < 0.1) { // cracked flagstone
        ctx.strokeStyle = "rgba(0,0,0,0.35)"; ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(g.x + x * cell + cell * 0.2, cy(y));
        ctx.lineTo(cx(x), cy(y) + cell * 0.16);
        ctx.lineTo(g.x + x * cell + cell * 0.82, cy(y) - cell * 0.1);
        ctx.stroke();
      }
    }
  }

  drawTraps(ctx, world, g, t);
  drawBraziers(ctx, world, g, t);
  drawChalk(ctx, world, g);
  drawPickups(ctx, world, g, t);
  drawWalls(ctx, world, g, t);
  drawGate(ctx, world, g, t);
  drawStartDoor(ctx, world, g);
  drawAutoPath(ctx, world, g, t);
  for (const w of world.wardens) drawWarden(ctx, world, g, w, t);
  drawPlayer(ctx, world, g, t);
  drawParticles(ctx, world, g);
  drawLanternGlow(ctx, world, g, t);
  drawFloaters(ctx, world, g);
}

function drawWalls(ctx, world, g, t) {
  const { cell } = g;
  const thick = Math.max(4, cell * 0.17);
  ctx.lineCap = "round";
  for (let y = 0; y < world.spec.rows; y++) {
    for (let x = 0; x < world.spec.cols; x++) {
      const c = world.maze.cells[y][x];
      const k = key(x, y);
      const vis = world.visible.has(k);
      const exp = world.explored.has(k);
      const v = cellHash(x, y, 31 + world.levelIndex);
      const base = vis ? [96 + v * 26, 104 + v * 22, 118 + v * 20]
        : exp ? [52 + v * 14, 62 + v * 14, 82 + v * 16]
        : [26 + v * 8, 33 + v * 8, 46 + v * 9];
      const x0 = g.x + x * cell, y0 = g.y + y * cell;
      const segments = [];
      if (c.n) segments.push([x0, y0, x0 + cell, y0]);
      if (c.w) segments.push([x0, y0, x0, y0 + cell]);
      if (y === world.spec.rows - 1 && c.s) segments.push([x0, y0 + cell, x0 + cell, y0 + cell]);
      if (x === world.spec.cols - 1 && c.e) segments.push([x0 + cell, y0, x0 + cell, y0 + cell]);
      for (const [ax, ay, bx, by] of segments) {
        ctx.strokeStyle = "rgba(0,0,0,0.55)";
        ctx.lineWidth = thick + 2.5;
        ctx.beginPath(); ctx.moveTo(ax, ay + 2); ctx.lineTo(bx, by + 2); ctx.stroke();
        ctx.strokeStyle = `rgb(${base[0]},${base[1]},${base[2]})`;
        ctx.lineWidth = thick;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
        ctx.strokeStyle = vis ? "rgba(226,232,240,0.35)" : "rgba(148,163,184,0.16)";
        ctx.lineWidth = Math.max(1.2, thick * 0.28);
        ctx.beginPath(); ctx.moveTo(ax, ay - thick * 0.24); ctx.lineTo(bx, by - thick * 0.24); ctx.stroke();
        if (exp && v > 0.72) { // moss creeping over the stone
          ctx.fillStyle = vis ? "rgba(74,222,128,0.5)" : "rgba(74,222,128,0.24)";
          const mx = (ax + bx) / 2 + (v - 0.85) * cell;
          const my = (ay + by) / 2;
          ctx.beginPath(); ctx.arc(mx, my, thick * 0.42, 0, 6.29); ctx.fill();
          ctx.beginPath(); ctx.arc(mx + thick * 0.7, my + 2, thick * 0.3, 0, 6.29); ctx.fill();
        }
      }
      // Wall torches on a few mapped junctions, flames flickering.
      if (exp && cellHash(x, y, 77) > 0.93 && cell > 24) {
        const tx = x0 + cell * 0.5, ty = y0 + cell * 0.16;
        const flick = 0.85 + Math.sin(t * 11 + x * 3 + y * 7) * 0.15;
        const grad = ctx.createRadialGradient(tx, ty, 1, tx, ty, cell * 0.85 * flick);
        grad.addColorStop(0, "rgba(251,146,60,0.34)");
        grad.addColorStop(1, "rgba(251,146,60,0)");
        ctx.fillStyle = grad;
        ctx.beginPath(); ctx.arc(tx, ty, cell * 0.85 * flick, 0, 6.29); ctx.fill();
        ctx.fillStyle = "#fbbf24";
        ctx.beginPath(); ctx.ellipse(tx, ty, 3.2, 5.4 * flick, 0, 0, 6.29); ctx.fill();
        ctx.fillStyle = "#92400e";
        ctx.fillRect(tx - 1.6, ty + 3, 3.2, 7);
      }
    }
  }
}

function drawGate(ctx, world, g, t) {
  const { cell } = g;
  const x = g.x + world.exit.x * cell, y = g.y + world.exit.y * cell;
  const open = world.gateOpen;
  const pulse = 0.72 + Math.sin(t * 3.2) * 0.28;
  const grad = ctx.createRadialGradient(x + cell / 2, y + cell / 2, 2, x + cell / 2, y + cell / 2, cell * 1.5);
  grad.addColorStop(0, open ? `rgba(74,222,128,${0.5 * pulse})` : `rgba(251,191,36,${0.42 * pulse})`);
  grad.addColorStop(1, "rgba(251,191,36,0)");
  ctx.fillStyle = grad;
  ctx.fillRect(x - cell, y - cell, cell * 3, cell * 3);
  // Arch and door.
  ctx.fillStyle = open ? "#14532d" : "#3f2d12";
  roundRect(ctx, x + cell * 0.14, y + cell * 0.06, cell * 0.72, cell * 0.9, cell * 0.3); ctx.fill();
  ctx.strokeStyle = open ? "#4ade80" : "#fbbf24";
  ctx.lineWidth = Math.max(2, cell * 0.07);
  roundRect(ctx, x + cell * 0.14, y + cell * 0.06, cell * 0.72, cell * 0.9, cell * 0.3); ctx.stroke();
  ctx.strokeStyle = "rgba(0,0,0,0.5)"; ctx.lineWidth = 1.6;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath();
    ctx.moveTo(x + cell * (0.14 + i * 0.18), y + cell * 0.12);
    ctx.lineTo(x + cell * (0.14 + i * 0.18), y + cell * 0.92);
    ctx.stroke();
  }
  if (!open) { // chains and a padlock while keys are missing
    ctx.strokeStyle = "#cbd5e1"; ctx.lineWidth = Math.max(2, cell * 0.06);
    ctx.beginPath(); ctx.moveTo(x + cell * 0.16, y + cell * 0.3); ctx.lineTo(x + cell * 0.84, y + cell * 0.62); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + cell * 0.84, y + cell * 0.3); ctx.lineTo(x + cell * 0.16, y + cell * 0.62); ctx.stroke();
    ctx.fillStyle = "#f59e0b";
    roundRect(ctx, x + cell * 0.4, y + cell * 0.42, cell * 0.2, cell * 0.2, 3); ctx.fill();
  } else {
    ctx.fillStyle = `rgba(187,247,208,${0.55 + pulse * 0.3})`;
    roundRect(ctx, x + cell * 0.3, y + cell * 0.18, cell * 0.4, cell * 0.74, cell * 0.18); ctx.fill();
  }
  // EXIT sign, readable even when the sheet is shrunk.
  const label = open ? "EXIT ▸ OPEN" : `EXIT 🔒 ${world.keysHeld}/${world.spec.keys}`;
  ctx.font = `800 ${Math.max(13, cell * 0.42)}px system-ui, sans-serif`;
  const w = ctx.measureText(label).width + 18;
  const signH = Math.max(20, cell * 0.55);
  const signX = Math.max(g.x + 2, Math.min(g.x + g.w - w - 2, x + cell / 2 - w / 2));
  const signY = world.exit.y === 0 ? y + cell + 4 : y - cell * 0.52;
  ctx.fillStyle = open ? "#166534" : "#713f12";
  roundRect(ctx, signX, signY, w, signH, 7); ctx.fill();
  ctx.strokeStyle = open ? "#4ade80" : "#fbbf24"; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, label, signX + w / 2, signY + signH / 2 + 1, Math.max(13, cell * 0.42), "#fff7ed", "center", 800);
}

function drawStartDoor(ctx, world, g) {
  const { cell } = g;
  const x = g.x + world.start.x * cell, y = g.y + world.start.y * cell;
  ctx.fillStyle = "rgba(56,189,248,0.16)";
  roundRect(ctx, x + cell * 0.12, y + cell * 0.12, cell * 0.76, cell * 0.76, 8); ctx.fill();
  text(ctx, cell > 34 ? "START" : "IN", x + cell / 2, y + cell * 0.5, Math.max(10, cell * 0.3), "#7dd3fc", "center", 800);
}

function drawPickups(ctx, world, g, t) {
  const { cell } = g;
  for (const gem of world.gems) {
    if (gem.taken || !world.explored.has(key(gem.x, gem.y))) continue;
    const x = g.x + (gem.x + 0.5) * cell;
    const y = g.y + (gem.y + 0.5) * cell + Math.sin(t * 2.6 + gem.x + gem.y) * cell * 0.05;
    const r = cell * 0.21;
    ctx.save();
    ctx.shadowColor = `hsl(${gem.hue} 95% 65%)`;
    ctx.shadowBlur = 12;
    ctx.fillStyle = `hsl(${gem.hue} 90% 62%)`;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.75, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r * 0.75, y);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.lineTo(x + r * 0.38, y - r * 0.1); ctx.lineTo(x, y + r * 0.25); ctx.lineTo(x - r * 0.38, y - r * 0.1);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  for (const k of world.keys) {
    const known = world.explored.has(key(k.x, k.y));
    const x = g.x + (k.x + 0.5) * cell;
    const y = g.y + (k.y + 0.5) * cell + Math.sin(t * 3 + k.x) * cell * 0.05;
    if (!known) {
      // A faint golden glimmer through the dark: worth investigating.
      ctx.fillStyle = `rgba(251,191,36,${0.35 + Math.sin(t * 2.4 + k.x * 2) * 0.2})`;
      ctx.beginPath(); ctx.arc(x, y, Math.max(2.5, cell * 0.07), 0, 6.29); ctx.fill();
      continue;
    }
    ctx.save();
    ctx.shadowColor = "#fbbf24"; ctx.shadowBlur = 16;
    ctx.strokeStyle = "#fcd34d"; ctx.lineWidth = Math.max(2.4, cell * 0.09);
    ctx.beginPath(); ctx.arc(x - cell * 0.14, y - cell * 0.1, cell * 0.15, 0, 6.29); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x - cell * 0.03, y);
    ctx.lineTo(x + cell * 0.3, y + cell * 0.28);
    ctx.moveTo(x + cell * 0.18, y + cell * 0.16);
    ctx.lineTo(x + cell * 0.3, y + cell * 0.08);
    ctx.moveTo(x + cell * 0.26, y + cell * 0.24);
    ctx.lineTo(x + cell * 0.38, y + cell * 0.16);
    ctx.stroke();
    ctx.restore();
  }
  for (const h of world.heartsOnMap) {
    if (!world.explored.has(key(h.x, h.y))) continue;
    const x = g.x + (h.x + 0.5) * cell, y = g.y + (h.y + 0.5) * cell;
    text(ctx, "♥", x, y, cell * 0.55, "#fb7185", "center", 800);
  }
}

function drawTraps(ctx, world, g, t) {
  const { cell } = g;
  for (const trap of world.traps) {
    if (!world.explored.has(key(trap.x, trap.y))) continue;
    const x = g.x + trap.x * cell, y = g.y + trap.y * cell;
    ctx.fillStyle = trap.sprung ? "rgba(100,116,139,0.5)" : "rgba(71,85,105,0.85)";
    roundRect(ctx, x + cell * 0.18, y + cell * 0.18, cell * 0.64, cell * 0.64, 5); ctx.fill();
    ctx.strokeStyle = trap.sprung ? "#64748b" : "#94a3b8"; ctx.lineWidth = 1.4; ctx.stroke();
    const glint = trap.sprung ? 0.25 : 0.55 + Math.sin(t * 4 + trap.x * 3) * 0.35;
    ctx.fillStyle = `rgba(226,232,240,${glint})`;
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
      const sx = x + cell * (0.32 + i * 0.18), sy = y + cell * (0.32 + j * 0.18);
      ctx.beginPath();
      ctx.moveTo(sx, sy - cell * 0.09); ctx.lineTo(sx + cell * 0.055, sy + cell * 0.06); ctx.lineTo(sx - cell * 0.055, sy + cell * 0.06);
      ctx.closePath(); ctx.fill();
    }
  }
}

function drawBraziers(ctx, world, g, t) {
  const { cell } = g;
  for (const b of world.braziers) {
    if (!world.explored.has(key(b.x, b.y))) continue;
    const x = g.x + (b.x + 0.5) * cell, y = g.y + (b.y + 0.62) * cell;
    if (b.lit) {
      const flick = 0.85 + Math.sin(t * 10 + b.x) * 0.18;
      const grad = ctx.createRadialGradient(x, y - cell * 0.2, 1, x, y - cell * 0.2, cell * 1.1 * flick);
      grad.addColorStop(0, "rgba(251,146,60,0.4)");
      grad.addColorStop(1, "rgba(251,146,60,0)");
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(x, y - cell * 0.2, cell * 1.1 * flick, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#fb923c";
      ctx.beginPath(); ctx.ellipse(x, y - cell * 0.24, cell * 0.13, cell * 0.24 * flick, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = "#fde68a";
      ctx.beginPath(); ctx.ellipse(x, y - cell * 0.18, cell * 0.07, cell * 0.14 * flick, 0, 0, 6.29); ctx.fill();
    }
    ctx.fillStyle = "#78716c";
    ctx.beginPath();
    ctx.moveTo(x - cell * 0.24, y); ctx.lineTo(x + cell * 0.24, y);
    ctx.lineTo(x + cell * 0.12, y + cell * 0.2); ctx.lineTo(x - cell * 0.12, y + cell * 0.2);
    ctx.closePath(); ctx.fill();
    if (b.lit) text(ctx, "⚑", x, y - cell * 0.52, Math.max(12, cell * 0.34), "#fdba74", "center", 800);
  }
}

function drawChalk(ctx, world, g) {
  const { cell } = g;
  ctx.strokeStyle = "rgba(248,250,252,0.9)";
  ctx.lineWidth = Math.max(2, cell * 0.07);
  ctx.lineCap = "round";
  for (const k of world.chalk) {
    const [x, y] = k.split(",").map(Number);
    const cxp = g.x + (x + 0.5) * cell, cyp = g.y + (y + 0.5) * cell;
    const r = cell * 0.2;
    ctx.beginPath();
    ctx.moveTo(cxp - r, cyp - r); ctx.lineTo(cxp + r, cyp + r);
    ctx.moveTo(cxp + r, cyp - r); ctx.lineTo(cxp - r, cyp + r);
    ctx.stroke();
  }
}

function drawAutoPath(ctx, world, g, t) {
  if (!world.autoPath.length) return;
  const { cell } = g;
  ctx.fillStyle = "rgba(125,211,252,0.85)";
  world.autoPath.forEach((c, i) => {
    const r = Math.max(2.2, cell * 0.09) * (0.75 + 0.25 * Math.sin(t * 6 - i * 0.7));
    ctx.beginPath();
    ctx.arc(g.x + (c.x + 0.5) * cell, g.y + (c.y + 0.5) * cell, r, 0, 6.29);
    ctx.fill();
  });
}

function drawPlayer(ctx, world, g, t) {
  const { cell } = g;
  const p = world.player;
  const x = g.x + (p.x + 0.5) * cell;
  const bob = p.moving ? Math.sin(t * 16) * cell * 0.035 : Math.sin(t * 2.2) * cell * 0.015;
  const y = g.y + (p.y + 0.5) * cell + bob;
  const invuln = world.invulnerableUntil && world.time < world.invulnerableUntil;
  ctx.save();
  if (invuln && Math.floor(t * 10) % 2 === 0) ctx.globalAlpha = 0.45;
  // Shadow and cloak.
  ctx.fillStyle = "rgba(0,0,0,0.45)";
  ctx.beginPath(); ctx.ellipse(x, y + cell * 0.34, cell * 0.3, cell * 0.11, 0, 0, 6.29); ctx.fill();
  const cloak = ctx.createLinearGradient(x, y - cell * 0.4, x, y + cell * 0.38);
  cloak.addColorStop(0, "#0f766e");
  cloak.addColorStop(1, "#134e4a");
  ctx.fillStyle = cloak;
  ctx.beginPath();
  ctx.moveTo(x, y - cell * 0.42);
  ctx.quadraticCurveTo(x + cell * 0.34, y - cell * 0.1, x + cell * 0.28, y + cell * 0.36);
  ctx.quadraticCurveTo(x, y + cell * 0.46, x - cell * 0.28, y + cell * 0.36);
  ctx.quadraticCurveTo(x - cell * 0.34, y - cell * 0.1, x, y - cell * 0.42);
  ctx.fill();
  ctx.strokeStyle = "#2dd4bf"; ctx.lineWidth = Math.max(1.4, cell * 0.045); ctx.stroke();
  // Hood and face.
  ctx.fillStyle = "#115e59";
  ctx.beginPath(); ctx.arc(x, y - cell * 0.24, cell * 0.21, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#fcd9b8";
  ctx.beginPath(); ctx.arc(x + p.facing.dx * cell * 0.04, y - cell * 0.22 + p.facing.dy * cell * 0.03, cell * 0.13, 0, 6.29); ctx.fill();
  ctx.fillStyle = "#1f2937";
  ctx.beginPath(); ctx.arc(x - cell * 0.05 + p.facing.dx * cell * 0.05, y - cell * 0.23, Math.max(1.4, cell * 0.028), 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x + cell * 0.05 + p.facing.dx * cell * 0.05, y - cell * 0.23, Math.max(1.4, cell * 0.028), 0, 6.29); ctx.fill();
  // Scarf and map satchel.
  ctx.fillStyle = "#f59e0b";
  roundRect(ctx, x - cell * 0.16, y - cell * 0.08, cell * 0.32, cell * 0.1, cell * 0.05); ctx.fill();
  ctx.fillStyle = "#92400e";
  roundRect(ctx, x - cell * 0.3, y + cell * 0.08, cell * 0.18, cell * 0.2, 3); ctx.fill();
  ctx.fillStyle = "#fde68a";
  ctx.fillRect(x - cell * 0.27, y + cell * 0.05, cell * 0.12, cell * 0.07);
  // The lantern, held toward the facing side.
  const lx = x + (p.facing.dx >= 0 ? 1 : -1) * cell * 0.36;
  const ly = y + cell * 0.08 + Math.sin(t * 3.4) * cell * 0.02;
  ctx.strokeStyle = "#78350f"; ctx.lineWidth = Math.max(1.6, cell * 0.05);
  ctx.beginPath(); ctx.moveTo(x + (p.facing.dx >= 0 ? 1 : -1) * cell * 0.2, y); ctx.lineTo(lx, ly - cell * 0.14); ctx.stroke();
  ctx.fillStyle = "#451a03";
  roundRect(ctx, lx - cell * 0.1, ly - cell * 0.13, cell * 0.2, cell * 0.28, 3); ctx.fill();
  ctx.fillStyle = "#fde68a";
  roundRect(ctx, lx - cell * 0.065, ly - cell * 0.08, cell * 0.13, cell * 0.18, 2); ctx.fill();
  ctx.restore();
}

function drawWarden(ctx, world, g, w, t) {
  const { cell } = g;
  const known = world.explored.has(key(Math.round(w.x), Math.round(w.y))) || w.mode === "chase";
  if (!known) return;
  const x = g.x + (w.x + 0.5) * cell;
  const y = g.y + (w.y + 0.5) * cell + Math.sin(t * 3.1 + w.phase) * cell * 0.05;
  ctx.save();
  if (!world.visible.has(key(Math.round(w.x), Math.round(w.y))) && w.mode !== "chase") ctx.globalAlpha = 0.55;
  ctx.fillStyle = "rgba(0,0,0,0.5)";
  ctx.beginPath(); ctx.ellipse(x, y + cell * 0.36, cell * 0.3, cell * 0.1, 0, 0, 6.29); ctx.fill();
  const robe = ctx.createLinearGradient(x, y - cell * 0.46, x, y + cell * 0.4);
  robe.addColorStop(0, w.mode === "chase" ? "#7f1d1d" : "#312e4a");
  robe.addColorStop(1, "#14121f");
  ctx.fillStyle = robe;
  ctx.beginPath();
  ctx.moveTo(x, y - cell * 0.48);
  ctx.quadraticCurveTo(x + cell * 0.36, y - cell * 0.05, x + cell * 0.3, y + cell * 0.4);
  ctx.lineTo(x + cell * 0.16, y + cell * 0.3);
  ctx.lineTo(x, y + cell * 0.42);
  ctx.lineTo(x - cell * 0.16, y + cell * 0.3);
  ctx.lineTo(x - cell * 0.3, y + cell * 0.4);
  ctx.quadraticCurveTo(x - cell * 0.36, y - cell * 0.05, x, y - cell * 0.48);
  ctx.fill();
  ctx.strokeStyle = w.mode === "chase" ? "#ef4444" : "#6366f1";
  ctx.lineWidth = Math.max(1.4, cell * 0.045); ctx.stroke();
  // Pale mask and burning eyes.
  ctx.fillStyle = "#e7e5e4";
  ctx.beginPath(); ctx.ellipse(x, y - cell * 0.26, cell * 0.15, cell * 0.19, 0, 0, 6.29); ctx.fill();
  const eyeGlow = w.mode === "chase" ? 1 : 0.55 + Math.sin(t * 2 + w.phase) * 0.2;
  ctx.fillStyle = `rgba(239,68,68,${eyeGlow})`;
  ctx.beginPath(); ctx.arc(x - cell * 0.06, y - cell * 0.29, Math.max(1.8, cell * 0.04), 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(x + cell * 0.06, y - cell * 0.29, Math.max(1.8, cell * 0.04), 0, 6.29); ctx.fill();
  ctx.strokeStyle = "rgba(41,37,36,0.8)"; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(x - cell * 0.05, y - cell * 0.14); ctx.lineTo(x + cell * 0.05, y - cell * 0.14); ctx.stroke();
  if (w.stun > 0) text(ctx, "✦ ✦", x, y - cell * 0.62, Math.max(13, cell * 0.34), "#fde68a", "center", 800);
  else if (w.mode === "chase") text(ctx, "!", x, y - cell * 0.64, Math.max(16, cell * 0.44), "#f87171", "center", 900);
  ctx.restore();
}

function drawLanternGlow(ctx, world, g, t) {
  const { cell } = g;
  const p = world.player;
  const x = g.x + (p.x + 0.5) * cell;
  const y = g.y + (p.y + 0.5) * cell;
  const flare = world.flareTime > 0;
  const radius = cell * (flare ? 7.2 : 3.9) * (0.97 + Math.sin(t * 7.3) * 0.03);
  ctx.save();
  ctx.beginPath(); ctx.rect(g.x - 2, g.y - 2, g.w + 4, g.h + 4); ctx.clip();
  ctx.globalCompositeOperation = "lighter";
  const grad = ctx.createRadialGradient(x, y, cell * 0.2, x, y, radius);
  grad.addColorStop(0, flare ? "rgba(253,224,171,0.34)" : "rgba(253,224,171,0.20)");
  grad.addColorStop(0.55, "rgba(251,191,36,0.07)");
  grad.addColorStop(1, "rgba(251,191,36,0)");
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(x, y, radius, 0, 6.29); ctx.fill();
  ctx.restore();
  if (flare) {
    ctx.save();
    ctx.beginPath(); ctx.rect(g.x - 2, g.y - 2, g.w + 4, g.h + 4); ctx.clip();
    ctx.strokeStyle = `rgba(253,224,171,${Math.min(0.8, world.flareTime)})`;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(x, y, cell * (7.5 - world.flareTime * 1.6), 0, 6.29); ctx.stroke();
    ctx.restore();
  }
}

function drawParticles(ctx, world, g) {
  const { cell } = g;
  for (const p of world.particles) {
    ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(g.x + (p.x + 0.5) * cell, g.y + (p.y + 0.5) * cell, Math.max(1.6, p.size * cell), 0, 6.29);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawFloaters(ctx, world, g) {
  const { cell } = g;
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.age / f.life);
    text(ctx, f.text, g.x + (f.x + 0.5) * cell, g.y + (f.y + 0.5) * cell, Math.max(15, cell * 0.42), f.color, "center", 900);
  }
  ctx.globalAlpha = 1;
}

function drawPanel(ctx, world, t) {
  ctx.fillStyle = "rgba(13,24,38,0.92)";
  roundRect(ctx, PANEL.x, PANEL.y, PANEL.w, PANEL.h, 16); ctx.fill();
  ctx.strokeStyle = "rgba(45,212,191,0.3)"; ctx.lineWidth = 1.5; ctx.stroke();
  const x = PANEL.x + 20;
  text(ctx, "🗺  YOUR MAP", x, PANEL.y + 28, 21, "#fde68a", "left", 800, "Georgia, serif");
  text(ctx, `fills as you explore — ${world.exploredPercent}% inked`, x, PANEL.y + 54, 14.5, "#93c5fd");
  drawMinimap(ctx, world, t);

  const statsY = PANEL.y + 348;
  const rows = [
    ["Depth", `${world.levelIndex + 1} of ${LEVELS.length}`],
    ["Route to exit", `${world.shortestRoute} steps (shortest)`],
    ["Steps this depth", String(world.steps)],
    ["Time this depth", formatTime(world.elapsed)],
    ["Wardens", `${world.wardens.length} patrolling`],
    ["Maze seal", `#${world.fingerprint} · seed ${world.seedText}`],
  ];
  rows.forEach(([label, value], i) => {
    const y = statsY + i * 24;
    text(ctx, label, x, y, 14.5, "#7d8fa8");
    text(ctx, value, PANEL.x + PANEL.w - 20, y, 15, "#f1f5f9", "right", 700);
  });

  const objY = statsY + rows.length * 24 + 18;
  ctx.fillStyle = world.gateOpen ? "rgba(22,101,52,0.55)" : "rgba(113,63,18,0.5)";
  roundRect(ctx, x - 6, objY - 17, PANEL.w - 28, 42, 10); ctx.fill();
  ctx.strokeStyle = world.gateOpen ? "#4ade80" : "#f59e0b"; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, (world.gateOpen ? "▸ " : "◎ ") + world.objectiveText(), PANEL.x + PANEL.w / 2, objY + 4, 15.5, "#fff7ed", "center", 800);

  const toolY = objY + 48;
  text(ctx, `✦ Flares [F]  ×${world.flares}`, x, toolY, 16, world.flares ? "#fde68a" : "#64748b", "left", 700);
  text(ctx, `✕ Chalk [C]  ×${world.chalkLeft}`, x + 168, toolY, 16, world.chalkLeft ? "#f8fafc" : "#64748b", "left", 700);
  text(ctx, "DASH stamina (hold Shift)", x, toolY + 28, 13.5, "#7d8fa8", "left", 700);
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  roundRect(ctx, x + 168, toolY + 23, 62, 10, 5); ctx.fill();
  ctx.fillStyle = world.stamina > 0.25 ? "#2dd4bf" : "#f59e0b";
  roundRect(ctx, x + 168, toolY + 23, 62 * world.stamina, 10, 5); ctx.fill();
  text(ctx, "WASD / arrows / swipe steer", x, toolY + 52, 13.5, "#94a3b8");
  text(ctx, "click corridor: walk · H help", x, toolY + 74, 13.5, "#94a3b8");

  for (const b of dpadButtons()) {
    ctx.fillStyle = "rgba(30,41,59,0.9)";
    roundRect(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
    ctx.strokeStyle = "rgba(125,211,252,0.5)"; ctx.lineWidth = 1.4; ctx.stroke();
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, 19, "#bae6fd", "center", 800);
  }
  text(ctx, "🗝 key  💎 gem  ⚑ brazier  ▲ spikes", PANEL.x + 20, PANEL.y + PANEL.h - 34, 13.5, "#a8bdd4");
}

function drawMinimap(ctx, world, t) {
  const box = { x: PANEL.x + 20, y: PANEL.y + 72, w: PANEL.w - 40, h: 262 };
  // Parchment.
  const grad = ctx.createLinearGradient(box.x, box.y, box.x, box.y + box.h);
  grad.addColorStop(0, "#e8d5a8");
  grad.addColorStop(1, "#d9bd83");
  ctx.fillStyle = grad;
  roundRect(ctx, box.x, box.y, box.w, box.h, 10); ctx.fill();
  ctx.strokeStyle = "#92600f"; ctx.lineWidth = 2; ctx.stroke();
  const cell = Math.min((box.w - 16) / world.spec.cols, (box.h - 16) / world.spec.rows);
  const ox = box.x + (box.w - cell * world.spec.cols) / 2;
  const oy = box.y + (box.h - cell * world.spec.rows) / 2;
  // Ink only where the cartographer has actually been.
  for (let y = 0; y < world.spec.rows; y++) {
    for (let x = 0; x < world.spec.cols; x++) {
      if (!world.explored.has(key(x, y))) continue;
      const vis = world.visible.has(key(x, y));
      ctx.fillStyle = vis ? "#fff7dd" : "#f3e3b8";
      ctx.fillRect(ox + x * cell, oy + y * cell, cell + 0.4, cell + 0.4);
    }
  }
  ctx.strokeStyle = "#5b3a0e";
  ctx.lineWidth = Math.max(1.4, cell * 0.16);
  ctx.lineCap = "round";
  for (let y = 0; y < world.spec.rows; y++) {
    for (let x = 0; x < world.spec.cols; x++) {
      if (!world.explored.has(key(x, y))) continue;
      const c = world.maze.cells[y][x];
      const x0 = ox + x * cell, y0 = oy + y * cell;
      ctx.beginPath();
      if (c.n) { ctx.moveTo(x0, y0); ctx.lineTo(x0 + cell, y0); }
      if (c.w) { ctx.moveTo(x0, y0); ctx.lineTo(x0, y0 + cell); }
      if (y === world.spec.rows - 1 && c.s) { ctx.moveTo(x0, y0 + cell); ctx.lineTo(x0 + cell, y0 + cell); }
      if (x === world.spec.cols - 1 && c.e) { ctx.moveTo(x0 + cell, y0); ctx.lineTo(x0 + cell, y0 + cell); }
      ctx.stroke();
    }
  }
  const dot = (cx, cy, color, r = Math.max(2.6, cell * 0.3)) => {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + (cx + 0.5) * cell, oy + (cy + 0.5) * cell, r, 0, 6.29); ctx.fill();
    ctx.strokeStyle = "rgba(60,35,5,0.75)"; ctx.lineWidth = 1.2; ctx.stroke();
  };
  for (const gem of world.gems) if (!gem.taken && world.explored.has(key(gem.x, gem.y))) dot(gem.x, gem.y, "#0891b2", Math.max(2, cell * 0.2));
  for (const k of world.keys) if (world.explored.has(key(k.x, k.y))) dot(k.x, k.y, "#f59e0b", Math.max(3, cell * 0.34));
  for (const b of world.braziers) if (b.lit) dot(b.x, b.y, "#ea580c", Math.max(2.6, cell * 0.28));
  for (const k of world.chalk) { const [x, y] = k.split(",").map(Number); dot(x, y, "#334155", Math.max(2, cell * 0.2)); }
  for (const w of world.wardens) {
    if (world.visible.has(key(Math.round(w.x), Math.round(w.y))) || w.mode === "chase") {
      dot(w.x, w.y, "#dc2626", Math.max(3, cell * 0.34));
    }
  }
  dot(world.start.x, world.start.y, "#0284c7", Math.max(3, cell * 0.32));
  // The way out is always marked — reaching it is the run.
  const ex = ox + (world.exit.x + 0.5) * cell, ey = oy + (world.exit.y + 0.5) * cell;
  const pulse = 1 + Math.sin(t * 3.4) * 0.18;
  ctx.fillStyle = world.gateOpen ? "#16a34a" : "#b45309";
  ctx.beginPath(); ctx.arc(ex, ey, Math.max(5, cell * 0.52) * pulse, 0, 6.29); ctx.fill();
  ctx.strokeStyle = "#fff7ed"; ctx.lineWidth = 1.8; ctx.stroke();
  text(ctx, "EXIT", ex, ey - Math.max(11, cell * 0.85), Math.max(11, cell * 0.62), "#713f12", "center", 900);
  // Player arrow.
  const px = ox + (world.player.x + 0.5) * cell, py = oy + (world.player.y + 0.5) * cell;
  ctx.fillStyle = "#0f766e";
  ctx.beginPath(); ctx.arc(px, py, Math.max(4, cell * 0.42), 0, 6.29); ctx.fill();
  ctx.strokeStyle = "#ecfeff"; ctx.lineWidth = 2; ctx.stroke();
  ctx.fillStyle = "#fde68a";
  ctx.beginPath(); ctx.arc(px, py, Math.max(1.8, cell * 0.18), 0, 6.29); ctx.fill();
  text(ctx, "N ↑", box.x + box.w - 24, box.y + 16, 13, "#713f12", "center", 900, "Georgia, serif");
}

function drawToast(ctx, world) {
  ctx.font = "700 17px system-ui, sans-serif";
  const w = Math.min(820, ctx.measureText(world.message).width + 44);
  const x = 18 + (848 - w) / 2;
  const y = VIEW_H - 58;
  ctx.fillStyle = "rgba(8,15,26,0.88)";
  roundRect(ctx, x, y, w, 42, 12); ctx.fill();
  ctx.strokeStyle = "rgba(253,224,171,0.55)"; ctx.lineWidth = 1.4; ctx.stroke();
  text(ctx, world.message, x + w / 2, y + 22, 17, "#fef3c7", "center", 700);
}

function panel(ctx, w, h) {
  const x = (VIEW_W - w) / 2, y = (VIEW_H - h) / 2;
  ctx.fillStyle = "rgba(4,8,14,0.62)";
  ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  ctx.fillStyle = "rgba(10,20,34,0.96)";
  roundRect(ctx, x, y, w, h, 22); ctx.fill();
  ctx.strokeStyle = "#2dd4bf"; ctx.lineWidth = 2.4; ctx.stroke();
  ctx.strokeStyle = "rgba(253,224,171,0.5)"; ctx.lineWidth = 1.2;
  roundRect(ctx, x + 9, y + 9, w - 18, h - 18, 16); ctx.stroke();
  return { x, y, w, h };
}

function button(ctx, cx, y, label, w = 340) {
  ctx.fillStyle = "#0f766e";
  roundRect(ctx, cx - w / 2, y, w, 54, 14); ctx.fill();
  ctx.strokeStyle = "#5eead4"; ctx.lineWidth = 2; ctx.stroke();
  text(ctx, label, cx, y + 28, 21, "#ecfeff", "center", 800);
}

function drawTitle(ctx, world, t) {
  const p = panel(ctx, 780, 560);
  const cx = VIEW_W / 2;
  text(ctx, "🏮", cx, p.y + 62, 52, "#fde68a", "center");
  text(ctx, "LANTERNDEEP", cx, p.y + 122, 58, "#fde68a", "center", 900, "Georgia, serif");
  text(ctx, "The Sunken Maze", cx, p.y + 162, 27, "#7dd3fc", "center", 700, "Georgia, serif");
  const lines = [
    "Five depths. One lantern. A map that only exists where you have walked.",
    "Keys hide in the dead ends, wardens patrol the dark, and every",
    "wrong turn costs time off a clock that never stops.",
  ];
  lines.forEach((line, i) => text(ctx, line, cx, p.y + 206 + i * 27, 18.5, "#dbeafe", "center", 500));
  const features = [
    ["🗝  Keys & a locked EXIT gate", "👁  Wardens that hunt by sight"],
    ["🗺  A parchment map you ink yourself", "✦  Flares, chalk marks & braziers"],
    ["⏱  Timed, step-counted runs", "💎  Gems, spike traps & dash stamina"],
  ];
  features.forEach((pair, i) => {
    text(ctx, pair[0], cx - 178, p.y + 306 + i * 34, 17.5, "#a5f3fc", "center", 700);
    text(ctx, pair[1], cx + 188, p.y + 306 + i * 34, 17.5, "#fbcfe8", "center", 700);
  });
  text(ctx, "WASD / arrows / swipe / click a corridor to walk there · Shift dash · F flare · C chalk", cx, p.y + 424, 15.5, "#94a3b8", "center", 600);
  button(ctx, cx, p.y + 452, "▶  ENTER DEPTH I  (Enter)");
  text(ctx, `seed ${world.seedText} · maze seal #${world.fingerprint} · same seed, same maze`, cx, p.y + 532, 13.5, "#64748b", "center", 600);
  void t;
}

function statRows(ctx, cx, y, rows) {
  rows.forEach(([label, value], i) => {
    text(ctx, label, cx - 220, y + i * 32, 17, "#93c5fd");
    text(ctx, value, cx + 220, y + i * 32, 17.5, "#f8fafc", "right", 800);
  });
}

function drawCleared(ctx, world) {
  const c = world.lastClear;
  const p = panel(ctx, 700, 520);
  const cx = VIEW_W / 2;
  text(ctx, "🗝  GATE CROSSED!", cx, p.y + 58, 40, "#4ade80", "center", 900, "Georgia, serif");
  text(ctx, c.name, cx, p.y + 98, 19, "#93c5fd", "center", 700);
  statRows(ctx, cx, p.y + 146, [
    ["Time left", `${formatTime(c.timeLeft)}  (+${c.timeBonus})`],
    ["Steps walked", `${c.steps}  (shortest route ${c.shortest})`],
    ["Gems", `${c.gems}/${c.gemsTotal}${c.gemBonus ? `  (+${c.gemBonus} full set)` : ""}`],
    ["Map inked", `${c.explored}%  (+${c.mapBonus})`],
    ["Untouched bonus", c.cleanBonus ? `+${c.cleanBonus}` : "— (a warden or trap found you)"],
    ["Depth bonus total", `+${c.total.toLocaleString("en-US")}`],
    ["Score", world.score.toLocaleString("en-US")],
  ]);
  button(ctx, cx, p.y + 404, `▼  DESCEND TO DEPTH ${c.level + 1}  (Enter)`, 400);
  text(ctx, "Deeper means bigger, darker, and more wardens.", cx, p.y + 486, 15, "#94a3b8", "center", 600);
}

function drawVictory(ctx, world) {
  const p = panel(ctx, 740, 560);
  const cx = VIEW_W / 2;
  text(ctx, "🏆", cx, p.y + 56, 50, "#fde68a", "center");
  text(ctx, "THE SUNKEN HEART, MAPPED", cx, p.y + 112, 38, "#fde68a", "center", 900, "Georgia, serif");
  text(ctx, "You crossed all five depths and brought the whole map back into the light.", cx, p.y + 148, 17.5, "#dbeafe", "center", 500);
  statRows(ctx, cx, p.y + 192, [
    ["Final score", world.score.toLocaleString("en-US")],
    ["Total time", formatTime(world.totalTime)],
    ["Total steps", String(world.totalSteps)],
    ["Gems gathered", String(world.totalGems)],
    ["Times caught", String(world.caughtCount)],
    ["Final map inked", `${world.exploredPercent}%`],
    ["Seed · maze seal", `${world.seedText} · #${world.fingerprint}`],
  ]);
  button(ctx, cx, p.y + 440, "↻  RUN IT AGAIN  (Enter)", 360);
  text(ctx, "Same seed, same maze — beat your steps, or add ?seed=anything for a new one.", cx, p.y + 524, 14.5, "#94a3b8", "center", 600);
}

function drawGameOver(ctx, world) {
  const p = panel(ctx, 700, 470);
  const cx = VIEW_W / 2;
  text(ctx, "🕯  THE LANTERN DIES", cx, p.y + 62, 38, "#f87171", "center", 900, "Georgia, serif");
  text(ctx, world.gameOverReason || "The maze keeps its map.", cx, p.y + 106, 17.5, "#fecaca", "center", 600);
  statRows(ctx, cx, p.y + 152, [
    ["Depth reached", `${world.levelIndex + 1} of ${LEVELS.length}`],
    ["Score", world.score.toLocaleString("en-US")],
    ["Steps this depth", String(world.steps)],
    ["Map inked", `${world.exploredPercent}%`],
    ["Gems gathered", String(world.totalGems)],
  ]);
  button(ctx, cx, p.y + 344, "↻  LIGHT IT AGAIN  (Enter)", 380);
  text(ctx, "Tip: flares dazzle wardens, chalk marks your dead ends, braziers are checkpoints.", cx, p.y + 428, 14.5, "#94a3b8", "center", 600);
}

function drawPaused(ctx, world) {
  const p = panel(ctx, 560, 330);
  const cx = VIEW_W / 2;
  text(ctx, "⏸  PAUSED", cx, p.y + 70, 38, "#fde68a", "center", 900, "Georgia, serif");
  text(ctx, `${world.spec.name} · ${formatTime(world.timeLeft)} left · map ${world.exploredPercent}% inked`, cx, p.y + 116, 16.5, "#93c5fd", "center", 600);
  button(ctx, cx, p.y + 152, "▶  KEEP WALKING  (P)", 340);
  text(ctx, "R restarts this depth · H shows help · M mutes", cx, p.y + 248, 15, "#94a3b8", "center", 600);
}

function drawHelp(ctx, world) {
  const p = panel(ctx, 760, 560);
  const cx = VIEW_W / 2;
  text(ctx, "HOW TO READ THE DARK", cx, p.y + 52, 34, "#fde68a", "center", 900, "Georgia, serif");
  const rows = [
    ["Goal", "Find every key (dead ends), then reach the EXIT gate before time runs out."],
    ["Steer", "WASD / arrow keys, swipe, the touch pad, or click a corridor to walk there."],
    ["Dash", "Hold Shift — fast, but stamina drains. Wardens are slower than a dash."],
    ["Flare [F]", "Floods the map with light and dazzles nearby wardens for a moment."],
    ["Chalk [C]", "Mark a junction with a white ✕ so you never re-walk a dead end."],
    ["Braziers ⚑", "Light one by standing on it: a checkpoint if a warden catches you."],
    ["Wardens 👁", "They patrol, then chase on sight. Break line of sight or dash away."],
    ["Spikes ▲", "Glinting plates cost 8 seconds. Caught costs a heart and 12 seconds."],
    ["Scoring", "Gems 100 · keys 500 · time, map % and an untouched run all pay bonus."],
  ];
  rows.forEach(([label, body], i) => {
    const y = p.y + 104 + i * 42;
    text(ctx, label, p.x + 44, y, 16.5, "#5eead4", "left", 800);
    text(ctx, body, p.x + 176, y, 15.5, "#e2e8f0", "left", 500);
  });
  button(ctx, cx, p.y + 492, "▶  BACK TO THE MAZE  (H)", 360);
  void world;
}
