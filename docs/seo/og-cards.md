# Open Graph cards

Every authored page gets a generated 1200×630 social card. Hugo can't
composite images like this, so a card is a **screenshot of a Hugo-rendered
page**. Cards live in two places:

| Cards | Where | How many (2026-11-29) |
| --- | --- | --- |
| Authored pages: posts, projects, trails, recipes, section and taxonomy pages | Committed under `assets/images/og/generated/`, tracked in `manifest.json` there | 74 files, 6.8 MB |
| `/listening/`, genres included (section `listening`) | Not in git. Served by the **card Worker** and downloaded by every site build ([below](#remote-cards)) | 1,673 files, 129 MB |

Both publish at the same URL, `/images/og/generated/<path>.jpg`.

## Pipeline

1. The `OGCard` output format (`config/_default/hugo.toml`) renders
   `<canonical-path>/og-card.html` for home, pages, sections, taxonomies and
   terms. Templates: `layouts/_default/*.ogcard.html`,
   `layouts/trails/single.ogcard.html`, shared partials in
   `layouts/partials/og-card/`. The file is `noindex` and never linked.
2. `scripts/generate-og.mjs` builds the site, serves `public/` on loopback,
   opens each card in Chromium (Playwright), waits for `window.__ogCardReady`,
   and writes `assets/images/og/generated/<path>.jpg` (or `.og-remote/<path>.jpg`
   with `--remote`) at JPEG quality 84.
3. Each manifest entry stores a **fingerprint of the rendered card HTML**. A card
   is stale when its fingerprint changes, so editing a title, image or template
   marks exactly the affected cards.
4. At build time `layouts/partials/common-partials/opengraph/get-featured-image.html`
   picks the image for `og:image`, Twitter and schema metadata:
   explicit `og_image` → generated card (when `generated_og_metadata_enabled`,
   always for trail pages): committed first, then the card Worker → bundle
   `*feature*` / `*cover*` / `*thumbnail*` → `og_image_default`.

Card source imagery: `og_source_image` wins; otherwise a section home uses its
header background, then featured and content images. Pages with
`og_generate = false` (the `/links/` entries) are skipped.

## Commands

```bash
npm run og:generate                          # render missing or stale cards
npm run og:generate -- --only /posts/slug/   # one page (repeat --only for more)
npm run og:generate -- --section trails      # one section (= npm run og:trails)
npm run og:generate -- --force               # rebuild everything
npm run og:check                             # freshness + integrity, no screenshots
npm run og:generate -- --remote              # listening + genre cards into .og-remote/
npm run og:remote:pull                       # download the live cards into .og-remote/
npm run og:remote:deploy                     # deploy .og-remote/ to the card Worker
npm run og:test                              # unit tests for og-lib.mjs
npm run og:gallery && npm run og:gallery:check   # /og-tests/ review galleries (after a build)
npm run og:review-preview                    # stage galleries + cards into public/ for review
npm run card:shot -- --url … --out …         # 16:9 screenshot for a cardImage (not OG)
```

`og:check` **warns** rather than fails, and Cloudflare builds don't run it, so a
missing card ships silently as the generic image. Run it before committing
content and fix what it reports. A full run prunes cards whose page no longer
exists; targeted runs (`--only`, `--section`) never prune.

Default runs and `og:check` cover only committed cards and skip the listening
section; `--remote` covers only it. A listening or genre card in
`assets/images/og/generated/` is an orphan, and a full local run prunes it.

Commit the JPEG and `manifest.json` together with the content change.

## Remote cards

**Listening and genre cards are not in git.** They were 1,519 of 1,606
committed cards and 118 of 126 MB (2026-11-28), they change on every Spotify
sync without anyone touching content (a genre card shows its most-played
artist), and they'd add about 57 MB of history a year. Decided 2026-11-29.

```
weekly sync / og-cards.yml (GitHub Actions)
  .og-remote/ ← Actions cache, topped up from the Worker (og:remote:pull)
  og:generate --remote (stale cards only) → og:remote:deploy
       ▼
  card Worker benstrawbridge-og  (assets only, *.workers.dev)
  https://benstrawbridge-og.ben-574.workers.dev/manifest.json, /<path>.jpg
       ▼  every site build (Workers Builds, previews, local)
  get-featured-image.html → og-card/remote-card.html:
  GetRemote <host>/<path>.jpg?v=<fingerprint> → resources.Copy
       ▼
  public/images/og/generated/<path>.jpg   (same URL as a committed card)
```

- **Which sections:** `REMOTE_SECTIONS` in `scripts/og-lib.mjs`, currently
  `listening`. Genre terms report section `listening`
  (`layouts/partials/og-card/card.html`), so it covers the genre pages at `/listening/genres/` too.
- **The Worker:** `og-worker/wrangler.jsonc`, name `benstrawbridge-og`, serves
  `.og-remote/` (gitignored) with no script, on the Workers Free plan.
  `og-worker/_headers` adds `X-Robots-Tag: noindex` to every path. Only builds
  and the workflows fetch from it; visitors never do, so it needs no DNS,
  custom domain or CSP entry. Asset requests are free and don't count toward
  the 100,000 daily request limit; the 20,000-file limit leaves about 25 years
  of growth at ~730 new cards a year.
- **The host:** `params.og_remote_host` in `config/_default/hugo.toml`.
  Anything that isn't an `https://` URL turns the download off; the generator's
  own builds set `HUGOxPARAMSxOG_REMOTE_HOST=off` because card HTML doesn't need
  it.
- **The download:** `layouts/partials/og-card/remote-manifest.html` fetches
  `manifest.json` once per build, with a query string that changes every 10
  minutes so Hugo's file cache (which keeps remote resources forever) never
  serves an old manifest locally. `remote-card.html` fetches each card by
  `?v=<fingerprint>`, so the cache keeps cards forever yet picks up a
  re-rendered one. Both are `partialCached`.
- **A failed fetch never fails the build.** Everything is wrapped in `try`;
  any failure logs one `og-remote:` warning and the page falls through to the
  next image in the chain (`og_image_default` for these pages). Verified
  2026-11-29 with an unresolvable host and a refused one.
- **Cost:** none measurable. A production build with a cold cache took 5.6 s
  with the download and 8.7 s with it off (the fallback image is processed per
  page), on a Mac, Hugo 0.167.0.
- **Non-ASCII slugs:** card files are named with the decoded path
  (`musical-genres/kayōkyoku.jpg`). The og:image URL is percent-encoded
  (`…/kay%C5%8Dkyoku.jpg`), and the request is decoded before the file lookup,
  so the two must differ this way. `outputRelative()` in `og-lib.mjs` decodes
  each segment, and `get-featured-image.html` decodes the canonical with
  `urls.PathUnescape`. Until 2026-11-29 the files were named with the encoded
  string literally, and those og:image URLs 404ed.

### Deploys

A Worker deploy replaces the whole file list: a file left out is deleted. So:

- **Always deploy with `npm run og:remote:deploy`**, never a bare
  `wrangler deploy`. It fetches the live manifest and refuses if any live card
  is missing from `.og-remote/manifest.json` or any entry has no valid JPEG.
  It copies `og-worker/_headers` in first.
- **The workflows top up from the Worker first** (`og:remote:pull`, which skips
  files whose fingerprint already matches), so an evicted Actions cache costs a
  ~130 MB download, not a full re-render.
- `.github/actions/og-remote-cards/action.yml` does restore → pull → generate →
  save cache → deploy, and compares desired filenames and fingerprints with the live manifest before skipping a deploy. Both
  `sync-spotify-data.yml` (before the data push, `continue-on-error`, a failure
  becomes a workflow warning) and `og-cards.yml` (template, adaptor, data or
  generator pushes to `main`, plus `workflow_dispatch` with `force`) use it,
  under the shared concurrency group `og-remote-cards`
  ([ci-and-automation.md](../operations/ci-and-automation.md)).
- From a Mac: `npm run og:generate -- --remote` then `npm run og:remote:deploy`,
  with `npx wrangler login` and `CLOUDFLARE_ACCOUNT_ID` set (the login sees more
  than one account). A full `--remote --force` run took 25 s for 1,673 cards
  with `--jobs 8` on 2026-11-29.

**Timing.** The weekly sync deploys cards before it pushes, so the site build
it triggers has them. A push that `og-cards.yml` handles starts its site build
before the cards exist, so a brand-new page shows the fallback image until the
next site deploy (at most a week, at the next sync). A changed card keeps its
URL and is picked up the same way.

**Galleries.** `/og-tests/` shows committed cards only; the listening gallery
was removed. Review remote cards from `.og-remote/` after a run.

**Rollback.** Restore the deleted cards from git history (the commit that
removed them), revert the `get-featured-image.html` change, and the card Worker
can stay or go; nothing else depends on it.

**Why not R2.** R2 at this size would cost $0, but it needs an R2 subscription
through checkout and a payment method on the Cloudflare account, and spending
limits don't cover it. Switch if a payment method goes on the account anyway,
or if cards ever stop being regenerable from git.

**Authored cards stay in git** for now: they change only when Ben edits, a
committed card is live with the first deploy (Facebook, LinkedIn and Slack
cache the first image they see), they can be reviewed in a branch preview, and
trail cards need map tiles nobody has tried on a GitHub runner. Move them when
a trail card renders on a runner, the card workflow can trigger a site rebuild
after deploying, and previews either get cards or don't need them.

## Flags

- `params.generated_og_metadata_enabled = true` — use generated cards in page
  metadata (approved 2026-09-25). Set `false` to restore the older chain
  without deleting cards. Trail cards are used regardless.
- `params.publish_generated_og_assets = true` — publish the JPEGs from `assets/`
  so the `/og-tests/` galleries work even with metadata selection off.

## Trail cards: generate locally

Trail cards draw the GPX track over real map tiles (USGS topo for Hiking Tours,
OpenStreetMap for Walking Tours), mirroring `layouts/shortcodes/tour-map.html`.
**Keep `single.ogcard.html` and `tour-map.html` in sync.**

They can't be generated in a Claude Code cloud session. The tile hosts are in
the environment allowlist and `curl` gets 200, but Chromium's tile requests die
with `ERR_CONNECTION_RESET` through the agent proxy (verified 2026-08-05). The
generator fails loudly — a tile error count or a ready timeout — and writes
nothing. That is correct. **Run trail cards on a real machine.**

The readiness handshake requires `tilesLoaded > 0`. An earlier version keyed off
the GPX alone, so hung tile requests produced a blank-map card and a "success".
Don't weaken that check.

`--stub-tiles` serves a flat 1px tile in place of the map to exercise the
plumbing. It **overwrites committed cards** — discard them afterwards
(`git checkout assets/images/og/generated/`).

The browser: if `npm install` resolves a Playwright whose Chromium build isn't
in the image, the scripts fall back to `/opt/pw-browsers/chromium`. Don't run
`npx playwright install`.

No CSP change is involved: tiles are fetched by the screenshotter, never by a
visitor, and the `og:image` is same-origin.
