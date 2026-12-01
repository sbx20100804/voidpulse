// VOIDPULSE — the hand-in step for this arcade-game entry.
//
// This file packages the finished game for the grader: it lays the playable
// files from game/ and the cover shots from screenshots/ into the output
// directory, then writes dossier.json there — the summary card the judge
// reads — using the vendored make.fun library. It holds no game logic
// itself; the game lives entirely in game/ and runs in a browser from
// there, offline, with no build step.
//
// Serve the game locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const GAME_NAME = 'VOIDPULSE';
const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's caps for this bounty: only text_max_bytes shapes the bytes
// buildDossier writes; the rest refuse an entry the scorer would refuse —
// more than 4 screenshots or one over 256 KiB, more than 993 files in
// game/ or 48 MiB of game files in all, or a path under game/ over 1000
// bytes. game/ counts beside /output's own 1000-entry cap, its
// screenshots/ and dossier.json, so the caps below leave that room.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Empty `dir` of its entries, leaving the directory itself in place. */
function clearInside(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

/** Every file under `dir`, as paths relative to it, with its size. */
function listFiles(dir: string, rel = ''): { path: string; bytes: number }[] {
  const found: { path: string; bytes: number }[] = [];
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const shown = rel === '' ? name : `${rel}/${name}`;
    const st = statSync(full);
    if (st.isDirectory()) found.push(...listFiles(full, shown));
    else if (st.isFile()) found.push({ path: shown, bytes: st.size });
  }
  return found;
}

/**
 * When buildDossier refuses, say why in plain terms: walk the output the
 * hand-in just laid out and name anything over a cap or missing, so the
 * fix is visible without re-reading the library's message.
 */
function whyRefused(dir: string): string[] {
  const problems: string[] = [];
  const fmt = (n: number): string => n.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  if (!existsSync(join(gameDir, 'index.html'))) {
    problems.push('game/index.html is missing');
  } else if (statSync(join(gameDir, 'index.html')).size > 1024 * 1024) {
    problems.push('game/index.html is over 1 MiB');
  }
  if (existsSync(gameDir)) {
    const files = listFiles(gameDir);
    if (files.length > (caps.game_max_files ?? Infinity)) {
      problems.push(`game/ holds ${fmt(files.length)} files (max ${fmt(caps.game_max_files ?? 0)})`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > (caps.game_max_bytes ?? Infinity)) {
      problems.push(`game/ comes to ${fmt(total)} bytes (max ${fmt(caps.game_max_bytes ?? 0)})`);
    }
    for (const f of files) {
      if (Buffer.byteLength(f.path) > (caps.game_path_max_bytes ?? Infinity)) {
        problems.push(`game/${f.path} is a path over ${fmt(caps.game_path_max_bytes ?? 0)} bytes`);
      }
    }
  } else {
    problems.push('game/ is missing');
  }
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    problems.push('screenshots/ is missing');
  } else {
    const shots = listFiles(shotsDir).filter((f) => !f.path.startsWith('.'));
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > (caps.screenshots?.max ?? 4)) {
      problems.push(`screenshots/ holds ${shots.length} images (max ${caps.screenshots?.max ?? 4})`);
    }
    for (const shot of shots) {
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(shot.path)) {
        problems.push(`screenshots/${shot.path} has a name the dossier will not take`);
      }
      if (shot.bytes > (caps.screenshots?.max_bytes ?? 262144)) {
        problems.push(`screenshots/${shot.path} is ${fmt(shot.bytes)} bytes (max ${fmt(caps.screenshots?.max_bytes ?? 262144)})`);
      }
    }
  }
  return problems;
}

// Lay out the hand-in: a clean output directory, the game, then the shots.
clearInside(outDir);
cpSync(join(repoRoot, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(repoRoot, 'screenshots'))) {
  cpSync(join(repoRoot, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = whyRefused(outDir);
  console.error(`${GAME_NAME}: no dossier.json written — buildDossier refused the entry.`);
  if (problems.length > 0) {
    for (const problem of problems) console.error(`  - ${problem}`);
  }
  console.error(`  (buildDossier's own words: ${err.message})`);
  process.exitCode = 1;
}

if (process.exitCode !== 1) {
  const gameFiles = listFiles(join(outDir, 'game'));
  const shots = listFiles(join(outDir, 'screenshots'));
  const dossierBytes = statSync(join(outDir, 'dossier.json')).size;
  console.log(
    `${GAME_NAME} handed in: ${gameFiles.length} game files, ${shots.length} screenshots, ` +
    `dossier.json ${dossierBytes.toLocaleString('en-US')} bytes -> ${outDir}`,
  );
}
