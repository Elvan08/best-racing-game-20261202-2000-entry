// EMBER RING — the hand-in program (Node 22, standard library only).
//
// The game is the game/ folder beside this file: plain static files a desktop
// browser plays offline, no build step and no network. This program hands the
// entry in the way the bounty asks: it copies game/ and screenshots/ into the
// output directory and writes dossier.json there with buildDossier from
// vendor/makefun-game.ts, the kit's library, copied unchanged. The grader
// runs the program twice and expects identical bytes, so nothing here depends
// on the clock or on chance: the output is the game's own files and the
// dossier the library builds from them, every time.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The caps the scorer enforces, as the kit states them: at most 4 screenshots
// of 256 KiB each, at most 993 entries and 48 MiB under game/, no path under
// game/ over 1,000 bytes, and the dossier's source text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: 1_000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

let handedIn = false;
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  handedIn = true;
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // The grader keeps a run's output from the entrant, so a local run is the
  // place to read a refusal: print its words, then the sizes it measured.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  console.error(sizeReport(out));
  process.exitCode = 1;
}

if (handedIn) {
  const shots = readdirSync(join(out, 'screenshots')).filter((name) => !name.startsWith('.')).sort();
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  console.log(`EMBER RING handed in: game/ + ${shots.length} screenshots (${shots.join(', ')}) + dossier.json (${dossierBytes} bytes)`);
}

// The measurements a refusal is usually about, one line each, so the fix is
// the obvious next edit rather than a guess.
function sizeReport(dir: string): string {
  const lines: string[] = [];
  const gameDir = join(dir, 'game');
  let files = 0;
  let bytes = 0;
  const walk = (d: string): void => {
    for (const entry of readdirSync(d, { withFileTypes: true })) {
      const path = join(d, entry.name);
      if (entry.isDirectory()) walk(path);
      else if (entry.isFile()) {
        files += 1;
        bytes += statSync(path).size;
      }
    }
  };
  if (existsSync(gameDir)) walk(gameDir);
  lines.push(`  game/: ${files} files, ${bytes} bytes (caps: 993 files, 50331648 bytes)`);
  const shotsDir = join(dir, 'screenshots');
  if (existsSync(shotsDir)) {
    for (const name of readdirSync(shotsDir).filter((n) => !n.startsWith('.')).sort()) {
      lines.push(`  screenshots/${name}: ${statSync(join(shotsDir, name)).size} bytes (cap: 262144)`);
    }
  }
  return lines.join('\n');
}
