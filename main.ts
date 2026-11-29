// Ember Clash — the hand-in program.
//
// Node 22, standard library only. It takes the repository it lives in and
// lays out the entry the grader reads:
//
//   <output>/game/         the playable game, copied file for file
//   <output>/screenshots/  the 3 renders of the game, copied file for file
//   <output>/dossier.json  what buildDossier writes from those two trees
//
// The output directory is /output in the grader. Anywhere else, set
// MAKEFUN_OUTPUT_DIR to point at it instead. The program is deterministic:
// run it twice and both runs write the same bytes.
//
// When buildDossier refuses the entry (a file over a cap, a missing
// screenshots/ directory, a shot that is not a PNG or JPEG, ...), the program
// prints a dossier-refusals report to stderr and exits non-zero, so a bad
// entry is never handed in silently.

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError } from './vendor/makefun-game.ts';

// The caps the bounty's gate hands buildDossier: 160 KiB of source text in the
// dossier, at most 4 screenshots of at most 256 KiB each, and the game tree
// within 993 files and 48 MiB with paths under 1,000 bytes.
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message) {
  console.error(message);
  process.exitCode = 1;
}

function main() {
  const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)));
  const outputDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  const gameSource = join(repoRoot, 'game');
  const shotsSource = join(repoRoot, 'screenshots');
  for (const [label, path] of [['game/', gameSource], ['screenshots/', shotsSource]]) {
    if (!existsSync(path)) fail(`missing ${label}: no such directory in the repository`);
  }
  if (process.exitCode) return;

  // Start from a clean slate inside the output directory so a stale file
  // from an earlier run can never leak into the entry. The directory itself
  // is never removed: in the grader it is a volume mountpoint, and deleting
  // a mountpoint fails even with force. Only the known contents go — the
  // two trees we are about to lay down, plus any dossier left over.
  mkdirSync(outputDir, { recursive: true });
  rmSync(join(outputDir, 'game'), { recursive: true, force: true });
  rmSync(join(outputDir, 'screenshots'), { recursive: true, force: true });
  rmSync(join(outputDir, 'dossier.json'), { force: true });

  cpSync(gameSource, join(outputDir, 'game'), { recursive: true });
  cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true });

  let dossier;
  try {
    dossier = buildDossier(outputDir, DOSSIER_CAPS);
  } catch (error) {
    if (error instanceof DossierError) {
      console.error('--- dossier refusals ---');
      console.error(`buildDossier refused the entry: ${error.message}`);
      if (error.limit) console.error(`limit: ${error.limit}`);
      console.error('Fix the files above and run again; nothing was handed in.');
      console.error('--- end of dossier refusals ---');
    } else {
      console.error(`buildDossier failed: ${(error as Error).message}`);
    }
    process.exitCode = 1;
    return;
  }

  writeFileSync(join(outputDir, 'dossier.json'), dossier);
  console.log(`wrote ${join(outputDir, 'dossier.json')} (${dossier.length} bytes)`);

  // Verify what was just written before calling the run a success: the
  // dossier must parse and carry the schema buildDossier stamps, and the
  // playable page and its screenshots must be present in the output.
  verifyOutput(outputDir);
}

function verifyOutput(outputDir) {
  const dossierPath = join(outputDir, 'dossier.json');
  const parsed = JSON.parse(readFileSync(dossierPath, 'utf8'));
  if (parsed.schema !== 'makefun/dossier/v1') {
    fail(`dossier check failed: ${dossierPath} carries schema ${String(parsed.schema)}`);
    return;
  }
  for (const required of ['game/index.html', 'screenshots']) {
    if (!existsSync(join(outputDir, required))) {
      fail(`dossier check failed: ${required} is missing from ${outputDir}`);
      return;
    }
  }
  console.log('verified: dossier parses, schema makefun/dossier/v1, game/ and screenshots/ present');
}

main();
