#!/usr/bin/env node
// The card Worker's side of the remote OG cards (docs/seo/og-cards.md#remote-cards).
//
//   node scripts/og-remote.mjs pull     download the live cards into .og-remote/
//                                       (skips files whose fingerprint already matches)
//   node scripts/og-remote.mjs deploy   copy og-worker/_headers in, refuse if the
//                                       deploy would delete live cards, then
//                                       wrangler deploy --config og-worker/wrangler.jsonc
//
// The host comes from params.og_remote_host in config/_default/hugo.toml, or
// OG_REMOTE_HOST when set.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { HEIGHT, WIDTH, jpegDimensions, remoteCardsChanged, remoteDeployProblem } from './og-lib.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const REMOTE_DIR = path.join(ROOT, '.og-remote');
const MANIFEST_PATH = path.join(REMOTE_DIR, 'manifest.json');
const CONCURRENCY = 16;

async function remoteHost() {
  if (process.env.OG_REMOTE_HOST) return process.env.OG_REMOTE_HOST.replace(/\/+$/, '');
  const config = await fs.readFile(path.join(ROOT, 'config', '_default', 'hugo.toml'), 'utf8');
  const match = config.match(/^\s*og_remote_host\s*=\s*["']([^"']+)["']/m);
  if (!match) throw new Error('params.og_remote_host is not set in config/_default/hugo.toml');
  return match[1].replace(/\/+$/, '');
}

async function readJson(file, fallback) {
  try { return JSON.parse(await fs.readFile(file, 'utf8')); }
  catch (error) { if (error.code === 'ENOENT') return fallback; throw error; }
}

// Returns the live manifest, or null when the Worker has never been deployed (404).
async function liveManifest(host) {
  const response = await fetch(`${host}/manifest.json?t=${Date.now()}`, { headers: { 'cache-control': 'no-cache' } });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`${host}/manifest.json returned ${response.status}`);
  return response.json();
}

async function existingOutputs(manifest) {
  const found = new Set();
  for (const entry of Object.values(manifest.cards || {})) {
    try {
      const { width, height } = jpegDimensions(await fs.readFile(path.join(REMOTE_DIR, entry.output)));
      if (width === WIDTH && height === HEIGHT) found.add(entry.output);
    } catch { /* missing or not a valid card */ }
  }
  return found;
}

async function pull() {
  const host = await remoteHost();
  const live = await liveManifest(host);
  if (!live) throw new Error(`${host} has no manifest.json yet; generate with npm run og:generate -- --remote --force`);
  const local = await readJson(MANIFEST_PATH, { version: live.version, cards: {} });
  const present = await existingOutputs(local);
  const todo = Object.entries(live.cards).filter(([canonical, entry]) =>
    local.cards[canonical]?.fingerprint !== entry.fingerprint || !present.has(entry.output));
  console.log(`› pulling ${todo.length} of ${Object.keys(live.cards).length} card(s) from ${host}`);
  let cursor = 0;
  let done = 0;
  const failures = [];
  await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
    while (cursor < todo.length) {
      const [canonical, entry] = todo[cursor++];
      try {
        const response = await fetch(`${host}/${entry.output.split('/').map(encodeURIComponent).join('/')}?v=${entry.fingerprint}`);
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const body = Buffer.from(await response.arrayBuffer());
        jpegDimensions(body);
        const out = path.join(REMOTE_DIR, entry.output);
        await fs.mkdir(path.dirname(out), { recursive: true });
        await fs.writeFile(out, body);
        local.cards[canonical] = entry;
        if (++done % 200 === 0) console.log(`  ${done}/${todo.length}`);
      } catch (error) {
        failures.push(`${canonical}: ${error.message}`);
      }
    }
  }));
  local.version = live.version;
  local.cards = Object.fromEntries(Object.entries(local.cards).sort(([a], [b]) => a.localeCompare(b)));
  await fs.mkdir(REMOTE_DIR, { recursive: true });
  await fs.writeFile(MANIFEST_PATH, `${JSON.stringify(local, null, 2)}\n`);
  for (const failure of failures.slice(0, 10)) console.error(`✗ ${failure}`);
  if (failures.length) throw new Error(`${failures.length} card(s) failed to download`);
  console.log(`✓ .og-remote/ has ${Object.keys(local.cards).length} card(s)`);
}

async function deploy(extraArgs) {
  const host = await remoteHost();
  const local = await readJson(MANIFEST_PATH, null);
  if (!local) throw new Error('.og-remote/manifest.json is missing; run npm run og:remote:pull or og:generate -- --remote first');
  let live;
  try { live = await liveManifest(host); }
  catch (error) { throw new Error(`can't read the live manifest to check the deploy is safe: ${error.message}`); }
  const problem = remoteDeployProblem(local.cards, live?.cards, await existingOutputs(local));
  if (problem) throw new Error(`refusing to deploy: ${problem}`);
  if (extraArgs.includes('--if-changed') && !remoteCardsChanged(local.cards, live?.cards)) {
    console.log('✓ the live Worker already serves the desired cards');
    return;
  }
  extraArgs = extraArgs.filter(arg => arg !== '--if-changed');
  await fs.copyFile(path.join(ROOT, 'og-worker', '_headers'), path.join(REMOTE_DIR, '_headers'));
  console.log(`› deploying ${Object.keys(local.cards).length} card(s) (live: ${live ? Object.keys(live.cards).length : 'none'})`);
  execFileSync('npx', ['wrangler', 'deploy', '--config', path.join('og-worker', 'wrangler.jsonc'), ...extraArgs], { cwd: ROOT, stdio: 'inherit' });
}

const [command, ...rest] = process.argv.slice(2);
const run = { pull, deploy: () => deploy(rest) }[command];
if (!run) {
  console.error('usage: node scripts/og-remote.mjs pull|deploy [wrangler args]');
  process.exitCode = 2;
} else {
  run().catch((error) => { console.error(`\n✗ ${error.message}`); process.exitCode = 1; });
}
