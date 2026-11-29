// WRECKYARD hand-in (Node 22, standard library only).
//
// The game is plain static files under game/ (index.html + ES modules, no
// library, no network request) and 3-4 screenshots under screenshots/.
// This program copies both into the hand-in directory (/output, or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json
// with the kit's vendored make.fun library, so the judge can read the
// game from its screenshots and its source outline.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this competition: the dossier text budget, the
// screenshot count/size limits, and game/'s file count/size limits.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function fail(message: string): never {
  console.error(`main.ts: ${message}`);
  process.exit(1);
}

// Walk a directory tree and return every relative path + size, so a
// refusal can say exactly which file broke which cap.
function walkTree(root: string, rel = ''): { path: string; bytes: number; dir: boolean }[] {
  const found: { path: string; bytes: number; dir: boolean }[] = [];
  for (const name of readdirSync(join(root, rel))) {
    const p = rel ? `${rel}/${name}` : name;
    const st = statSync(join(root, p));
    if (st.isDirectory()) {
      found.push({ path: p, bytes: 0, dir: true });
      found.push(...walkTree(root, p));
    } else if (st.isFile()) {
      found.push({ path: p, bytes: st.size, dir: false });
    } else {
      found.push({ path: p, bytes: -1, dir: false });
    }
  }
  return found;
}

function checkTree(): string[] {
  const problems: string[] = [];
  const gameDir = join(here, 'game');
  if (!existsSync(gameDir)) return ['game/ is missing'];
  const entries = walkTree(gameDir);
  const files = entries.filter((e) => !e.dir);
  const badLinks = entries.filter((e) => e.bytes < 0);
  for (const e of badLinks) problems.push(`game/${e.path} is not a plain file`);
  if (entries.length > 993) problems.push(`game/ has ${entries.length} entries (max 993)`);
  const totalBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  if (totalBytes > 50331648) problems.push(`game/ is ${totalBytes} bytes (max 50,331,648)`);
  if (!files.some((f) => f.path === 'index.html')) problems.push('game/index.html is missing');
  const index = files.find((f) => f.path === 'index.html');
  if (index && index.bytes > 1048576) problems.push(`game/index.html is ${index.bytes} bytes (max 1,048,576)`);
  const shotsDir = join(here, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir)
      .filter((n) => !n.startsWith('.'))
      .sort();
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > 4) problems.push(`screenshots/ has ${shots.length} files (max 4)`);
    for (const name of shots) {
      const bytes = statSync(join(shotsDir, name)).size;
      if (bytes > 262144) problems.push(`screenshots/${name} is ${bytes} bytes (max 262,144)`);
      if (!/^[A-Za-z0-9._-]+$/.test(name)) problems.push(`screenshots/${name} has an illegal name`);
    }
  }
  return problems;
}

const problems = checkTree();
if (problems.length > 0) {
  fail(`refused before copying:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
}

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, CAPS));
} catch (err) {
  if (err instanceof DossierError) {
    fail(`no dossier.json written: buildDossier refuses this entry: ${err.message}`);
  }
  throw err;
}

console.log(`WRECKYARD handed in: game/ + screenshots/ + dossier.json -> ${outDir}`);
