// main.ts — hands the game in: copies game/ and screenshots/ beside this
// file into the output directory and writes dossier.json with the kit's
// buildDossier, byte for byte as the grader rebuilds it.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync, chmodSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-game.ts";
import type { DossierCaps } from "./vendor/makefun-game.ts";

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

// The scorer's caps: 160 KiB of source text in the dossier, at most four
// screenshots of 256 KiB, and the game tree limits.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, "game"), join(out, "game"), { recursive: true });
if (existsSync(join(here, "screenshots"))) {
  cpSync(join(here, "screenshots"), join(out, "screenshots"), { recursive: true });
}

const dossier = buildDossier(out, caps);
writeFileSync(join(out, "dossier.json"), dossier);

// Best effort: make every output readable by whoever grades it, even when
// the output directory belongs to another user. Never fail the run for it.
function makeReadable(dir: string): void {
  try { chmodSync(dir, 0o755); } catch { /* best effort */ }
  let entries: string[] = [];
  try { entries = readdirSync(dir); } catch { return; }
  for (const name of entries) {
    const path = join(dir, name);
    try {
      if (statSync(path).isDirectory()) makeReadable(path);
      else chmodSync(path, 0o644);
    } catch { /* best effort */ }
  }
}
makeReadable(out);

console.log(`lanterndeep: game, screenshots and dossier.json (${dossier.length} bytes) written to ${out}`);
