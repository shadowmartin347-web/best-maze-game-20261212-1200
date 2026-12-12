// maze.js — seeded maze generation, distances and pathfinding.
// A maze is a grid of cells; each cell knows which of its four walls stand.
// Generation is a recursive backtracker with a few walls knocked through
// afterwards (braiding), so there are loops to escape a warden through —
// but dead ends still hide the keys, and a wrong turn still costs time.

import { makeRng, hashSeed } from "./random.js";

export const DIRS = [
  { name: "north", dx: 0, dy: -1, wall: "n", opposite: "s" },
  { name: "east", dx: 1, dy: 0, wall: "e", opposite: "w" },
  { name: "south", dx: 0, dy: 1, wall: "s", opposite: "n" },
  { name: "west", dx: -1, dy: 0, wall: "w", opposite: "e" },
];

export function key(x, y) { return x + "," + y; }
export function parseKey(k) { const [x, y] = k.split(",").map(Number); return { x, y }; }

export function generateMaze(cols, rows, seedText, braid = 0.14) {
  const rng = makeRng(hashSeed(seedText));
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const row = [];
    for (let x = 0; x < cols; x++) row.push({ x, y, n: true, e: true, s: true, w: true, seen: false });
    cells.push(row);
  }
  const stack = [{ x: 0, y: rows - 1 }];
  cells[rows - 1][0].seen = true;
  while (stack.length) {
    const cur = stack[stack.length - 1];
    const options = DIRS.filter((d) => {
      const nx = cur.x + d.dx, ny = cur.y + d.dy;
      return nx >= 0 && ny >= 0 && nx < cols && ny < rows && !cells[ny][nx].seen;
    });
    if (!options.length) { stack.pop(); continue; }
    const d = rng.pick(options);
    const nx = cur.x + d.dx, ny = cur.y + d.dy;
    cells[cur.y][cur.x][d.wall] = false;
    cells[ny][nx][d.opposite] = false;
    cells[ny][nx].seen = true;
    stack.push({ x: nx, y: ny });
  }
  // Braid: open extra loops so a chase is escapable and routes can be chosen.
  let loops = Math.floor(cols * rows * braid);
  let guard = loops * 30;
  while (loops > 0 && guard-- > 0) {
    const x = rng.int(cols), y = rng.int(rows);
    const d = rng.pick(DIRS);
    const nx = x + d.dx, ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
    if (!cells[y][x][d.wall]) continue;
    cells[y][x][d.wall] = false;
    cells[ny][nx][d.opposite] = false;
    loops--;
  }
  for (const row of cells) for (const c of row) delete c.seen;
  return { cols, rows, cells, rng };
}

export function neighbours(maze, x, y) {
  const cell = maze.cells[y][x];
  const out = [];
  for (const d of DIRS) {
    if (cell[d.wall]) continue;
    const nx = x + d.dx, ny = y + d.dy;
    if (nx >= 0 && ny >= 0 && nx < maze.cols && ny < maze.rows) out.push({ x: nx, y: ny, dir: d });
  }
  return out;
}

export function openDegree(maze, x, y) { return neighbours(maze, x, y).length; }

// Breadth-first distances from one cell to every reachable cell.
export function distancesFrom(maze, sx, sy) {
  const dist = new Map([[key(sx, sy), 0]]);
  const queue = [{ x: sx, y: sy }];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    const d = dist.get(key(cur.x, cur.y));
    for (const n of neighbours(maze, cur.x, cur.y)) {
      const k = key(n.x, n.y);
      if (!dist.has(k)) { dist.set(k, d + 1); queue.push(n); }
    }
  }
  return dist;
}

// Shortest path as a list of cells (excluding the start, including the goal).
export function findPath(maze, sx, sy, gx, gy) {
  if (sx === gx && sy === gy) return [];
  const prev = new Map([[key(sx, sy), null]]);
  const queue = [{ x: sx, y: sy }];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    if (cur.x === gx && cur.y === gy) break;
    for (const n of neighbours(maze, cur.x, cur.y)) {
      const k = key(n.x, n.y);
      if (!prev.has(k)) { prev.set(k, cur); queue.push(n); }
    }
  }
  if (!prev.has(key(gx, gy))) return null;
  const path = [];
  let cur = { x: gx, y: gy };
  while (cur && !(cur.x === sx && cur.y === sy)) {
    path.push(cur);
    cur = prev.get(key(cur.x, cur.y));
  }
  return path.reverse();
}

// Cells visible from a point: everything within radius whose straight line
// of sight is not blocked by a wall segment crossing the ray.
export function visibleCells(maze, cx, cy, radius) {
  const out = new Set();
  const r = Math.ceil(radius);
  for (let y = Math.max(0, cy - r); y <= Math.min(maze.rows - 1, cy + r); y++) {
    for (let x = Math.max(0, cx - r); x <= Math.min(maze.cols - 1, cx + r); x++) {
      const dx = x - cx, dy = y - cy;
      if (dx * dx + dy * dy > radius * radius + 0.6) continue;
      if (lineOfSight(maze, cx, cy, x, y)) out.add(key(x, y));
    }
  }
  out.add(key(cx, cy));
  return out;
}

export function lineOfSight(maze, x0, y0, x1, y1) {
  // Walk the grid line between cell centres; a standing wall on either side
  // of a crossed edge blocks the view.
  let x = x0, y = y0;
  const dx = x1 - x0, dy = y1 - y0;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 4;
  if (steps === 0) return true;
  let px = x0, py = y0;
  for (let i = 1; i <= steps; i++) {
    const fx = x0 + (dx * i) / steps;
    const fy = y0 + (dy * i) / steps;
    const cx = Math.round(fx), cy = Math.round(fy);
    if (cx === px && cy === py) continue;
    if (Math.abs(cx - px) + Math.abs(cy - py) > 1) {
      // Diagonal corner cut: require both orthogonal neighbours to be open.
      const a = neighbours(maze, px, py).some((n) => n.x === cx && n.y === py);
      const b = neighbours(maze, px, py).some((n) => n.x === px && n.y === cy);
      if (!a && !b) return false;
    } else {
      const open = neighbours(maze, px, py).some((n) => n.x === cx && n.y === cy);
      if (!open) return false;
    }
    px = cx; py = cy; x = cx; y = cy;
    if (x === x1 && y === y1) return true;
  }
  return px === x1 && py === y1;
}

export function mazeFingerprint(maze) {
  // A short deterministic fingerprint, shown on the HUD as the maze's seal.
  let h = 2166136261 >>> 0;
  for (const row of maze.cells) {
    for (const c of row) {
      const bits = (c.n ? 1 : 0) | (c.e ? 2 : 0) | (c.s ? 4 : 0) | (c.w ? 8 : 0);
      h ^= bits + c.x * 17 + c.y * 131;
      h = Math.imul(h, 16777619);
    }
  }
  return (h >>> 0).toString(16).padStart(8, "0").slice(0, 6).toUpperCase();
}
