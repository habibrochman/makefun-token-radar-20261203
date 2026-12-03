// Token Radar — the token-radar-01 entrypoint (Node 22, standard library only).
//
// Run it against the sealed snapshot and it scores every pre-token protocol
// with the radar-2 model in lib/model.ts, then lays out everything the
// grader needs in the output directory:
//
//   board.json    the ranked board (198 rows: 40 watchlist + 158 early)
//   data.js       the same board as a script the dashboard reads
//   dashboard/    the static page (index.html + app.css + app.js)
//   screenshots/  the three 1440x900 views of that page
//   dossier.json  the summary the judge reads, built last so the scorer
//                 can rebuild it from the output and compare bytes
//
// The snapshot comes from /input/snapshot.json, or from --input
// <snapshot.json|directory>. Outside the grader's container the output
// directory defaults to /output and MAKEFUN_OUTPUT_DIR overrides it:
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json
//
// The dashboard never fetches anything: it reads data.js beside the page.
// The model, the page and the farm plan are the entry's own work; the shape
// of the output (file names, caps, dossier) is the gate's, so keep it.

import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

// Caps the scorer enforces (reference/gate.json). The text cap shapes the
// dossier's bytes; the screenshot and dashboard caps refuse outright.
const TEXT_CAP_BYTES = 65_536;
const SHOT_LIMITS = { max: 4, max_bytes: 524_288 };
const SHOT_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

// The repository root: the dashboard/ and screenshots/ copied out live here.
const repoRoot = fileURLToPath(new URL('.', import.meta.url));

/**
 * Read a `--name <value>` / `--name=<value>` flag from the command line.
 * A bare `--name` with a value after it wins over the `--name=value` form;
 * with neither present the fallback is returned.
 */
function flagValue(name: string, fallback: string): string {
  const argv = process.argv;
  for (let i = 2; i < argv.length; i += 1) {
    if (argv[i] === `--${name}` && i + 1 < argv.length) return argv[i + 1]!;
  }
  const prefix = `--${name}=`;
  for (const token of argv.slice(2)) {
    if (token.startsWith(prefix)) return token.slice(prefix.length);
  }
  return fallback;
}

/** Fail with the entry's message on stderr and the given exit code. */
function fail(message: string, code: number): never {
  process.stderr.write(message);
  process.exit(code);
}

/**
 * Copy a directory's regular files into `to`, skipping dotfiles.
 * Returns the names copied. A missing source directory copies nothing.
 */
function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

function run(): void {
  const inputGiven = flagValue('input', '/input');
  const snapshotPath = inputGiven.endsWith('.json')
    ? inputGiven
    : join(inputGiven, 'snapshot.json');
  if (!existsSync(snapshotPath)) {
    fail(
      `token radar: no snapshot at ${snapshotPath}: pass --input <snapshot.json|directory> or mount the sealed /input\n`,
      2,
    );
  }
  const outDir = flagValue('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

  const snap = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
  const { board: ranked, radar: stats } = buildRadar(snap);
  const issue = boardIssue(ranked, snap);
  if (issue !== null) {
    fail(`token radar: the model wrote a board the gate refuses: ${issue}\n`, 1);
  }

  mkdirSync(outDir, { recursive: true });
  writeFileSync(join(outDir, 'board.json'), `${JSON.stringify({ rows: ranked })}\n`);
  writeFileSync(join(outDir, 'data.js'), dataScript(stats));

  copyDir(join(repoRoot, 'dashboard'), join(outDir, 'dashboard'));
  const shots = copyDir(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'));
  if (shots.length < 3) {
    fail(
      `token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`,
      1,
    );
  }
  for (const name of shots) {
    if (!SHOT_NAME.test(name)) {
      fail(
        `token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`,
        1,
      );
    }
  }

  // The dossier goes last: the scorer rebuilds it from this output and
  // compares bytes, so it must see exactly the files written above.
  writeFileSync(
    join(outDir, 'dossier.json'),
    buildDossier(outDir, {
      text_max_bytes: TEXT_CAP_BYTES,
      screenshots: SHOT_LIMITS,
      dashboard: { max_files: 400, max_bytes: 4_194_304 },
    }),
  );

  process.stdout.write(
    `token radar: ${snap.protocols.length} protocols, ${snap.watchlist.length} on the watchlist, ${ranked.length} rows scored (${stats.early_size} early, ${stats.live_size} live set aside)\n` +
      `token radar: wrote ${join(outDir, 'board.json')}, ${join(outDir, 'data.js')}, ${join(outDir, 'dashboard')} (3 files), ${join(outDir, 'screenshots')} (${shots.length} images) and ${join(outDir, 'dossier.json')}\n`,
  );
}

run();
