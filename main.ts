// TIDEBORNE ATLAS — hand-in program (Node 22, standard library only).
// Copies the static game and its screenshots beside this file into the
// output directory (MAKEFUN_OUTPUT_DIR, or /output in the grader) and
// writes dossier.json with buildDossier from the vendored kit library.
// The game itself is plain static files under game/: open
// game/index.html in a desktop browser and it plays offline.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
// The dossier is assembled from the game folder and its four screenshots.
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const entryDirectory = fileURLToPath(new URL('.', import.meta.url));
const outputDirectory = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps: at most 4 screenshots of 256 KiB, a game tree of
// at most 993 entries / 48 MiB, paths within 1000 bytes, and dossier
// source text capped at 160 KiB.
const dossierCaps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyEntryTreeIntoOutput(): void {
  mkdirSync(outputDirectory, { recursive: true });
  cpSync(join(entryDirectory, 'game'), join(outputDirectory, 'game'), { recursive: true });
  mkdirSync(join(outputDirectory, 'screenshots'), { recursive: true });
  const screenshotsDirectory = join(entryDirectory, 'screenshots');
  if (existsSync(screenshotsDirectory)) {
    cpSync(screenshotsDirectory, join(outputDirectory, 'screenshots'), { recursive: true });
  }
}

function writeDossierIntoOutput(): void {
  try {
    writeFileSync(join(outputDirectory, 'dossier.json'), buildDossier(outputDirectory, dossierCaps));
  } catch (error) {
    if (error instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${error.message}`);
      process.exitCode = 1;
      return;
    }
    throw error;
  }
}

copyEntryTreeIntoOutput();
writeDossierIntoOutput();
