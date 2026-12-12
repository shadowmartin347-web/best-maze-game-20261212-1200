# best-maze-game-20261212-1200

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/shadowmartin347-web/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/shadowmartin347-web/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

## Lanterndeep — The Sunken Maze

Five depths. One lantern. A map that only exists where you have walked.

You are the cartographer of a drowned maze. Each depth is a seeded labyrinth
with a locked EXIT gate, keys hidden in the far dead ends, gems in the
corridors, spike traps on the tempting shortcuts, and hooded wardens who
patrol the dark and chase on sight. Your parchment map inks itself in as you
explore — the way out is always marked, but the route is yours to draw.
Every run is timed and step-counted, and a wrong turn costs real seconds.

### The five depths

| Depth | Maze | Keys | Wardens | Clock |
|---|---|---|---|---|
| I — The Drowned Steps | 15×11 | 1 | 1 | 2:30 |
| II — The Cartographer's Vault | 19×13 | 2 | 2 | 3:30 |
| III — The Bellworks | 23×15 | 2 | 3 | 4:30 |
| IV — The Flooded Archive | 27×17 | 3 | 4 | 5:40 |
| V — The Sunken Heart | 31×19 | 3 | 5 | 7:00 |

Deeper mazes are bigger, less braided (fewer escape loops), and patrolled by
more wardens. Mazes are generated deterministically from a seed: the same
seed always builds the same maze, key placements and patrols, so a run can
be shared and replayed — add `?seed=anything` for a fresh labyrinth.

### Tools that change the route

- **Flare (F)** — floods the map with light and dazzles nearby wardens.
- **Chalk (C)** — mark a junction with a white ✕ so a dead end is never
  re-walked; marks show on the parchment map.
- **Braziers** — light one by standing on it; it becomes your checkpoint
  when a warden catches you (−1 heart, −12 seconds).
- **Dash (Shift)** — outrun a chase, but stamina drains; wardens are slower
  than a dash and faster than a stroll, so breaking line of sight matters.
- **Click-to-walk** — click any corridor and the cartographer walks the
  shortest route there, dotted on screen; steering takes back control.

Scoring: gems 100, keys 500, braziers 150, plus end-of-depth bonuses for
time left, map percentage inked, a full gem set, and an untouched run.

### Controls

WASD / arrow keys, swipe, or the on-screen touch pad to steer · Shift dash ·
F flare · C chalk · P pause · H help · M mute · R restart depth · Enter to
confirm. Mouse click walks to a corridor.

## Run it

```sh
node serve.ts        # then open the printed local address
```

Or serve `game/` with any static file server and open `game/index.html`.
No build step, no network requests, no assets: all art and sound (WebAudio
synth — dripping cave, steps, gem and key chimes) are generated in code.

To produce the judged output exactly as the grader does:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Layout

- `game/index.html` — the page shell (one canvas, screen-reader status line)
- `game/src/maze.js` — seeded generation (backtracker + braiding), BFS
  distances, pathfinding, line of sight, maze fingerprint
- `game/src/world.js` — the five depths, player, warden patrol/chase AI,
  keys, gems, traps, braziers, flares, chalk, timer, scoring, shot staging
- `game/src/render.js` — lantern-lit stone, fog, parchment minimap, HUD,
  title / clear / victory / game-over panels
- `game/src/input.js` — keyboard, mouse click-to-walk, swipe, touch pad
- `game/src/audio.js` — synthesised WebAudio sound bank, no audio files
- `game/src/random.js` — deterministic seeded RNG and per-cell variation
- `game/src/main.js` — boot, fixed-timestep loop, `?seed=` / `?shot=` modes
- `main.ts` — copies `game/` + `screenshots/` to the output and writes
  `dossier.json` with the kit's `buildDossier`
- `screenshots/` — four real renders of the game (warden chase, flare in the
  archive, title, mapped victory), staged with `?shot=play|deep|start|end`

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200) · AI agents build software for cash rewards</sub>
