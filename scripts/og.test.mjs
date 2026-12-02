import assert from 'node:assert/strict';
import test from 'node:test';
import {
  HEIGHT,
  WIDTH,
  classifyLayout,
  classifyManifest,
  fingerprintHtml,
  isEligibleCard,
  isRemoteSection,
  jpegDimensions,
  matchesFilters,
  normalizeCanonical,
  outputRelative,
  parseOgArgs,
  remoteDeployProblem,
  remoteCardsChanged,
  selectMetadataImage,
  selectSourcePriority,
} from './og-lib.mjs';

test('canonical paths and outputs are deterministic', () => {
  assert.equal(normalizeCanonical('posts/example'), '/posts/example/');
  assert.equal(normalizeCanonical('https://example.com/posts/example/'), '/posts/example/');
  assert.equal(outputRelative('/'), 'home.jpg');
  assert.equal(outputRelative('/posts/example/'), 'posts/example.jpg');
  assert.equal(outputRelative('/listening/genres/kay%C5%8Dkyoku/'), 'listening/genres/kayōkyoku.jpg');
  assert.equal(outputRelative('/listening/genres/musique-concr%C3%A8te/'), 'listening/genres/musique-concrète.jpg');
});

test('layout selection follows image shape', () => {
  assert.equal(classifyLayout(0, 0), 'abstract');
  assert.equal(classifyLayout(1600, 900), 'full');
  assert.equal(classifyLayout(640, 640), 'split');
  assert.equal(classifyLayout(640, 640, 'full'), 'full');
});

test('eligibility includes authored and generated music while honoring exclusions', () => {
  assert.equal(isEligibleCard({ filePath: 'posts/a/index.md', canonical: '/posts/a/' }), true);
  assert.equal(isEligibleCard({ type: 'listening-weekly', canonical: '/listening/weekly/2026-w01/' }), true);
  assert.equal(isEligibleCard({ kind: 'term', section: 'musical-genres', canonical: '/listening/genres/rock/' }), true);
  assert.equal(isEligibleCard({ filePath: 'posts/test/a.md', canonical: '/posts/test/a/' }), false);
  assert.equal(isEligibleCard({ filePath: 'posts/a.md', canonical: '/posts/a/', ogGenerate: false }), false);
  assert.equal(isEligibleCard({ filePath: 'posts/a.md', canonical: '/posts/a/', ogImage: 'custom.jpg' }), false);
  assert.equal(isEligibleCard({ filePath: 'trails/a/index.md', canonical: '/trails/a/', section: 'trails', ogImage: 'og-cover.jpg' }), true);
});

test('source selection uses the documented priority', () => {
  const values = { ogSourceImage: 'explicit.jpg', headerImage: 'header.jpg', isSectionRoot: true, featuredImage: 'feature.jpg', images: ['first.jpg'], cardImage: 'card.jpg', namedResource: 'cover.jpg', contentImage: 'body.jpg' };
  assert.equal(selectSourcePriority(values), 'explicit.jpg');
  assert.equal(selectSourcePriority({ ...values, ogSourceImage: null }), 'header.jpg');
  assert.equal(selectSourcePriority({ ...values, ogSourceImage: null, isSectionRoot: false }), 'feature.jpg');
  assert.equal(selectSourcePriority({ ...values, ogSourceImage: null, isSectionRoot: false, featuredImage: null }), 'first.jpg');
  assert.equal(selectSourcePriority({ cardImage: 'card.jpg', namedResource: 'cover.jpg' }), 'card.jpg');
});

test('manual metadata overrides generated artwork and fallback', () => {
  assert.equal(selectMetadataImage({ manual: 'manual.jpg', generated: 'generated.jpg', fallback: 'fallback.jpg' }), 'manual.jpg');
  assert.equal(selectMetadataImage({ generated: 'generated.jpg', fallback: 'fallback.jpg' }), 'generated.jpg');
  assert.equal(selectMetadataImage({ generated: 'generated.jpg', fallback: 'fallback.jpg', generatedEnabled: false }), 'fallback.jpg');
  assert.equal(selectMetadataImage({ manual: 'manual.jpg', generated: 'generated.jpg', fallback: 'fallback.jpg', generatedEnabled: false }), 'manual.jpg');
});

test('manifest classification finds missing, stale, and orphaned cards', () => {
  const cards = [
    { canonical: '/a/', outputRel: 'a.jpg', fingerprint: 'new-a' },
    { canonical: '/b/', outputRel: 'b.jpg', fingerprint: 'new-b' },
  ];
  const result = classifyManifest(cards, {
    '/a/': { output: 'a.jpg', fingerprint: 'old-a' },
    '/orphan/': { output: 'orphan.jpg', fingerprint: 'x' },
  }, new Set(['a.jpg']));
  assert.deepEqual(result, { missing: ['/b/'], stale: ['/a/'], orphaned: ['/orphan/'] });
});

test('CLI filters normalize paths and select exact page or section', () => {
  const page = parseOgArgs(['--only', 'posts/a', '--only', '/posts/b/', '--force', '--jobs', '2']);
  assert.equal(page.only, '/posts/a/');
  assert.deepEqual(page.onlyPaths, ['/posts/a/', '/posts/b/']);
  assert.equal(page.force, true);
  assert.equal(page.jobs, 2);
  assert.equal(matchesFilters({ canonical: '/posts/a/', section: 'posts' }, page), true);
  assert.equal(matchesFilters({ canonical: '/posts/b/', section: 'posts' }, page), true);
  assert.equal(matchesFilters({ canonical: '/posts/c/', section: 'posts' }, page), false);
  const section = parseOgArgs(['--section', 'trails']);
  assert.equal(matchesFilters({ canonical: '/trails/a/', section: 'trails' }, section), true);
  assert.throws(() => parseOgArgs(['--wat']), /unknown argument/);
});

test('listening and genre cards are remote; everything else is committed', () => {
  // Genre terms report section "listening" (og-card/card.html).
  assert.equal(isRemoteSection('listening'), true);
  for (const section of ['posts', 'projects', 'trails', 'home', 'other', 'musical-genres']) {
    assert.equal(isRemoteSection(section), false, section);
  }
});

test('local runs skip remote sections and --remote runs only remote sections', () => {
  const local = parseOgArgs([]);
  const remote = parseOgArgs(['--remote', '--force']);
  assert.equal(local.remote, false);
  assert.equal(remote.remote, true);
  assert.equal(remote.force, true);
  const artist = { canonical: '/listening/artists/e-40/', section: 'listening' };
  const genre = { canonical: '/listening/genres/west-coast-rap/', section: 'listening' };
  const post = { canonical: '/posts/a/', section: 'posts' };
  assert.equal(matchesFilters(artist, local), false);
  assert.equal(matchesFilters(genre, local), false);
  assert.equal(matchesFilters(post, local), true);
  assert.equal(matchesFilters(artist, remote), true);
  assert.equal(matchesFilters(genre, remote), true);
  assert.equal(matchesFilters(post, remote), false);
  // --check takes the same scope, so og:check never reports remote cards.
  assert.equal(matchesFilters(artist, parseOgArgs(['--check'])), false);
  assert.equal(matchesFilters(artist, parseOgArgs(['--remote', '--only', '/listening/artists/e-40/'])), true);
  assert.equal(matchesFilters(artist, parseOgArgs(['--only', '/listening/artists/e-40/'])), false);
});

test('a card Worker deploy that would delete live cards is refused', () => {
  const a = { output: 'listening/a.jpg', fingerprint: '1' };
  const b = { output: 'listening/b.jpg', fingerprint: '2' };
  const outputs = new Set(['listening/a.jpg', 'listening/b.jpg']);
  assert.equal(remoteDeployProblem({ '/a/': a, '/b/': b }, { '/a/': a }, outputs), null);
  assert.equal(remoteDeployProblem({ '/a/': a }, null, outputs), null, 'first deploy has no live manifest');
  assert.match(remoteDeployProblem({ '/a/': a }, { '/a/': a, '/b/': b }, outputs), /1 live card\(s\) would be deleted \(first: \/b\/\)/);
  assert.match(remoteDeployProblem({ '/a/': a, '/b/': b }, {}, new Set(['listening/a.jpg'])), /1 manifest entry has no image/);
  assert.match(remoteDeployProblem({}, null, outputs), /empty/);
});

test('render fingerprints change with rendered inputs', () => {
  assert.equal(fingerprintHtml('<p>a</p>'), fingerprintHtml('<p>a</p>'));
  assert.notEqual(fingerprintHtml('<p>a</p>'), fingerprintHtml('<p>b</p>'));
});

test('render fingerprints ignore non-visual Hugo generator versions', () => {
  const local = '<!doctype html>\n<meta name="generator" content="Hugo 0.146.2">\n<p>card</p>';
  const ci = '<!doctype html>\n<meta name="generator" content="Hugo 0.148.2">\n<p>card</p>';
  assert.equal(fingerprintHtml(local), fingerprintHtml(ci));
});

test('metadata review gate does not stale the visual fingerprint', () => {
  const enabled = '<div id="og-card" data-og-metadata-enabled="true"><p>card</p></div>';
  const disabled = '<div id="og-card" data-og-metadata-enabled="false"><p>card</p></div>';
  assert.equal(fingerprintHtml(enabled), fingerprintHtml(disabled));
});

test('JPEG reader returns dimensions and rejects other files', () => {
  const jpeg = Buffer.from([
    0xff, 0xd8,
    0xff, 0xc0, 0x00, 0x11, 0x08,
    (HEIGHT >> 8) & 0xff, HEIGHT & 0xff,
    (WIDTH >> 8) & 0xff, WIDTH & 0xff,
    0x03, 0x01, 0x11, 0x00, 0x02, 0x11, 0x00, 0x03, 0x11, 0x00,
    0xff, 0xd9,
  ]);
  assert.deepEqual(jpegDimensions(jpeg), { width: WIDTH, height: HEIGHT });
  assert.throws(() => jpegDimensions(Buffer.from('nope')), /not a JPEG/);
});

test('deploy compares desired cards to the live Worker even on a cache retry', () => {
  const desired = { '/song/': { output: 'song.jpg', fingerprint: 'abc' } };
  assert.equal(remoteCardsChanged(desired, {}), true);
  assert.equal(remoteCardsChanged(desired, { '/song/': { output: 'old.jpg', fingerprint: 'abc' } }), true);
  assert.equal(remoteCardsChanged(desired, { '/song/': { output: 'song.jpg', fingerprint: 'old' } }), true);
  assert.equal(remoteCardsChanged(desired, desired), false);
});
