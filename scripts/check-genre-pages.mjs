#!/usr/bin/env node
// Every genre in data/spotify/genre_history.json must have a built
// /listening/genres/<slug>/ page in public/. Genre pages, once published, never
// drop out (docs/data/spotify-listening.md). Run after a build:
//   npm run cf:build && npm run test:genre-pages
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const history = JSON.parse(readFileSync(join(root, 'data/spotify/genre_history.json'), 'utf8'));
const publicDir = join(root, 'public');
if (!existsSync(join(publicDir, 'listening/genres/index.html'))) {
  console.error('✗ public/listening/genres/ not built; run npm run cf:build first');
  process.exit(1);
}

// Mirrors Hugo's urlize for the genre names Spotify uses: lowercase, drop
// anything that isn't a letter, digit, space or hyphen, spaces to hyphens.
// Accented letters are kept: /listening/genres/musique-concrète/.
const urlize = (s) => s.normalize('NFC').toLowerCase()
  .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '').trim().replace(/\s+/g, '-');

const genres = new Set(Object.values(history).flatMap((a) => a.genres));
const missing = [...genres].filter((g) => !existsSync(join(publicDir, 'listening', 'genres', urlize(g), 'index.html')));

if (missing.length) {
  console.error(`✗ ${missing.length} genre(s) in genre_history.json have no built page:`);
  for (const g of missing.sort()) console.error(`  /listening/genres/${urlize(g)}/  (${g})`);
  console.error('See docs/data/spotify-listening.md, "Genre pages never drop out".');
  process.exit(1);
}
console.log(`✓ all ${genres.size} genres ever published have a /listening/genres/ page`);
