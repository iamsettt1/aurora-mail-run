// Aurora Mail Run — hand-in program for the make.fun "best flight game" bounty.
// Node 22, standard library only. Copies game/ and screenshots/ from beside this
// file into the output directory (/output in the grader, MAKEFUN_OUTPUT_DIR
// locally) and writes dossier.json with the vendored make.fun library, so the
// dossier the judge reads is exactly the one the gate rebuilds.
//
// Local check:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Play it:      node serve.ts   then open the printed local address.

import { cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: four screenshots of at most 256 KiB, game/ within its
// file-count and byte budgets, dossier text capped at 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function handInGame(): void {
  mkdirSync(out, { recursive: true });
  cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
  mkdirSync(join(out, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
  }
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  } catch (err) {
    if (err instanceof DossierError) {
      console.error('dossier refused: ' + err.message);
      process.exitCode = 1;
      return;
    }
    throw err;
  }
  const shotCount = readdirSync(join(out, 'screenshots')).length;
  console.log('Aurora Mail Run handed in: game/, ' + shotCount + ' screenshots and dossier.json written to ' + out);
}

handInGame();
