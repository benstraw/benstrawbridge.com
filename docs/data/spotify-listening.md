# Spotify data and `/listening/`

The `/listening/` section and the `musical-genres` taxonomy are generated from
Spotify play history. Nobody writes these pages by hand.

## Pipeline

```
Spotify API ──(5×/day)──▶ benstraw/obsidian-music-garden  data/plays/, data/genres.json
                           └─(weekly)─▶ public Spotify playlist per finished week ──▶ data/playlists.json
                           └─(weekly)─▶ reads Ben's Shazam playlist ──▶ data/shazam.json
                                   │
              .github/workflows/sync-spotify-data.yml  (Mondays 06:00 UTC, or manual)
                                   │  scripts/sync-spotify-data.sh <garden path>
                                   ▼
data/spotify/plays/<year>/<YYYY-Www>.json   rsync --delete of raw weekly shards
data/spotify/genres.json                    copied genre cache, keyed by artist id
data/spotify/playlists.json                 copied weekly playlist index, if the garden has one
data/spotify/shazam.json                    copied Shazam playlist tracks, if the garden has them
        └── scripts/aggregate_spotify.py ──▶ data/spotify/artists.json
                                             data/spotify/weekly/<year>/<YYYY-Www>.json
                                             data/spotify/genre_history.json (append-only)
                                   │
              og:generate --remote ──▶ card Worker   (listening + genre OG cards,
                                   │                   never blocks the push)
              commit "spotify: sync play data YYYY-MM-DD" by github-actions[bot], pushed to main
                                   ▼
Workers Builds deploys ──▶ content adaptors render the pages
```

**Only finished weeks are published.** Shards are ISO weeks keyed by UTC
(Monday 00:00 → Sunday 23:59 UTC). The sync holds back the week in progress:
`sync-spotify-data.sh` excludes its plays shard from the rsync, and
`aggregate_spotify.py` skips any week at or after the cutoff
(`SPOTIFY_CUTOFF_WEEK`, defaulting to the current UTC ISO week) and prunes
weekly shards with no finished week behind them. So the Monday run adds the
week that just ended, and the newest `/listening/weekly/` page, the home-page
card and the artist counts all describe that week, never a stub of a few hours
of the new one. The held-back plays arrive with the following Monday's sync.

The workflow checks out `benstraw/obsidian-music-garden` with the
`GARDEN_REPO_TOKEN` secret, runs the sync with Python 3.11, and commits only if
`data/spotify/` changed. Because it pushes to `main`, every sync is a production
deploy (and gets a PostHog deploy marker).

Before the push, the same job renders the artist, week and genre OG cards the
new data made stale and deploys them to the card Worker
([seo/og-cards.md](../seo/og-cards.md#remote-cards)), so the site build the push
triggers already has them. Those steps are `continue-on-error`: a failure shows
as a workflow warning and the data still ships. The cards are not committed.
After a sync by hand, push and let `og-cards.yml` render them (it runs on
`data/spotify/**` pushes).

To run it by hand with a local checkout of the garden beside this repo:

```bash
scripts/sync-spotify-data.sh ../obsidian-music-garden
git add data/spotify && git commit -m "spotify: sync play data $(date -u +%F)"
```

## Data files

| File | What | Written by |
| --- | --- | --- |
| `plays/<year>/*.json` | Raw weekly play shards | sync (rsync) |
| `genres.json` | Genre cache by Spotify artist id | sync (copy) |
| `playlists.json` | Optional. `shazam` (`id`, `url` of Ben's Shazam playlist) and `weeks`, keyed `YYYY-Www`: `id`, `url`, `name`, `tracks`, `shazam_added`, `created_at`. A week can carry only `shazam_added`, with no playlist | sync (copy), written by the garden |
| `shazam.json` | Optional. `playlist` (`id`, `url`) and `tracks`, newest added first: `added_at`, `id`, `name`, `url`, `artists` (`id`, `name`), `album`, `images` | sync (copy), written by the garden |
| `artists.json` | One record per artist slug: `id`, `name`, `spotify_url`, `total_plays`, `first_seen`, `last_seen`, `genres`, `images`, `top_tracks` | `aggregate_spotify.py` |
| `weekly/<year>/*.json` | Per-week summary: totals, unique artists, top artist and images | `aggregate_spotify.py` |
| `genre_history.json` | Append-only. Spotify artist id → `{name, genres}`, every genre that artist has ever carried on this site. Never edit entries out | `aggregate_spotify.py` |
| `topArtists.json`, `topArtists_first.json`, `topTracks*.json` | Historical top-N API snapshots; the aggregator uses `topArtists.json` to backfill genres | legacy, kept |
| `snapshot-2024-06.json` | Preserved June 2024 baseline (created once from `topArtists_first.json`) | sync, once |

Slugs come from `slugify()` in the aggregator, which mirrors Hugo's `urlize`.
If they ever diverge, artist links break; change both together.

As of 2026-10-04: 940 artists, 7,354 total plays, weekly shards 2026-W07 →
2026-W39.

## Pages

- `content/listening/artists/_content.gotmpl` → one page per artist at
  `/listening/artists/<slug>/`, `type = "listening-artist"`, carrying
  `musical-genres` terms. It sets an explicit meta description (the summary
  would read "1 plays" on single-play artists).
- `/listening/artists/` (`layouts/listening-artist/list.html`) is a pill cloud,
  not a grid: artists with 2+ plays, font size scaled by log(plays), image +
  name + count. DOM is alphabetical; `--ol` (negated last-played day, then plays) reorders by
  CSS when `data-sort="recent"` (default) and `--oc` (negated plays) when
  `data-sort="plays"`. Artists with no `last_seen` (older than the weekly shards)
  sort after all dated ones. Artists heard once (a third of them) are not in
  the cloud; their pages stay, and `/listening/a-z/` (`layouts/listening-artist-az/`)
  lists every artist A–Z, linked from the bottom of the cloud. The old
  paginated `/listening/artists/page/N/` URLs 301 to the cloud (page 1) or the
  A–Z ([seo/invariants.md](../seo/invariants.md)).
  Don't delete those pages: they're ranked URLs and carry genre terms. Sort
  control: `artistCloud` in `assets/js/extended.js`.
- `content/listening/weekly/_content.gotmpl` → one page per ISO week at
  `/listening/weekly/<YYYY-Www>/`, `type = "listening-weekly"`, with
  `layouts/partials/weeknav.html` for prev/next.
- `content/listening/playlists/index.md` → `/listening/playlists/`,
  `type = "listening-playlists"`: a Linktree-style column of weekly Spotify
  playlists, latest first ([below](#weekly-playlists)).
- `content/listening/shazam/index.md` → `/listening/shazam/`,
  `type = "listening-shazam"`: every Shazamed track, newest first, grouped by
  the day it was added ([below](#shazam)).
- The playlists and Shazam pages are a narrow, Linktree-style column. They set
  `headerType = "-compact"` and `showBreadCrumbs = false`: the header is just
  the wordmark and the menu toggle at the column's `max-w-xl` width
  (`layouts/partials/header-compact.html`). The menu is a dropdown at every
  width; `assets/css/extended/compact-header.css` undoes the theme's md+
  horizontal row. The toggle copies Ryder's `header.html` markup, so check it
  on a Ryder bump.
- **The dark bar** (since 2026-12-02). The compact header and the page's
  title make one dark `neutral-900` block, notched like the weekly hero:
  `header-compact.html` is the top (wordmark, menu, an emerald rule) and
  `layouts/partials/listening-compact-hero.html` the bottom (a "← Listening"
  pill, the `<h1>`, the intro and, on Shazam, the "Play the playlist on
  Spotify" button). The corner cuts and the stacking fix are the
  `compact-bar-*` rules in `compact-header.css`: the header's fill is a
  clipped `::before`, because a clip-path on the block would cut off the
  menu dropdown. Kept short on purpose; a kicker, stat chips and extra links
  were tried and were too bulky. Section labels below it ("Latest playlist")
  have a thin rule to their right.
- The hub, `/listening/` (`layouts/listening/list.html`), shows short lists,
  each with a link to the full one: the 4 newest weeks (the first 2
  featured), the top 8 recent artists, the top 8 genres and the 6 newest
  Shazamed songs (trimmed on 2026-12-01).
- Layouts: `layouts/listening/`, `listening-playlists/`, `listening-shazam/`, `listening-artist/`, `listening-weekly/`,
  `musical-genres/`; cards `card-artist.html`, `card-weekly.html`.
- Breadcrumbs on genre pages: Hugo puts a taxonomy under home whatever its
  URL, so the theme's trail is off there (`showBreadCrumbs = false` in
  `content/musical-genres/_index.md`), and `layouts/musical-genres/list.html`
  and `head/schema-extra.html` draw the trail from
  `partials/utils/genre-crumbs.html`: Listening » Genres on the page, Home »
  Listening » Genres in the JSON-LD.
- Tagline: everything under `/listening/` (genres included) shows
  `logo_tagline = "MUSIC BRAIN"` under the wordmark, in the header and on OG
  cards (decided 2026-11-29). It's set in both section `_index.md` files and
  also in the artist and weekly adaptors, because adaptor pages don't get the
  section `[cascade]`. That's also why their `sectionTitle` is the site
  default. Change all four together.
- Home: `/listening/` is in `excludedSections`; `home-listening-module.html`
  shows the latest week instead.
- Artist images load from `i.scdn.co` at runtime — that host is in the CSP
  `img-src` ([deployment/csp.md](../deployment/csp.md)).
- Known gap: artist pages have no `date`, so they sort to the bottom of any
  date-ordered feed (TODO at the top of the artists adaptor).

## Weekly playlists

**The garden makes the playlists; this site only links to them.** After each
ISO week ends (UTC), `obsidian-music-garden` creates a public Spotify playlist
of every track played that week, most played first, and records it in its
`data/playlists.json`. It also counts how many songs were added to Ben's Shazam
playlist that week. Shazam songs are not merged into the weekly playlists
(decided 2026-12-01). The Monday sync copies the file to
`data/spotify/playlists.json`; if the garden has no such file, the copy is
skipped.

- `/listening/playlists/` (`layouts/listening-playlists/single.html`) joins
  `hugo.Data.spotify.weekly` with `playlists.weeks` by week key. Weeks with no
  playlist `url` are left out. The newest gets the large notched card with a
  "Listen on Spotify" button. The next 3 are dark notched rows linking to
  Spotify and to their `/listening/weekly/` page, then a big "See every past
  week" button to `/listening/weekly/`, where every card has its own Listen
  button. (A month-by-month archive was tried and dropped on 2026-12-01: the
  weekly list already covers every week.) A "← Listening" link at the top goes
  back to the hub, here and on `/listening/shazam/`. The "+N new on my Shazam list"
  line appears only when `shazam_added > 0` and links to
  [`/listening/shazam/`](#shazam).
- Each weekly page's hero shows a "Listen on Spotify" button when that week
  has a playlist url, and so does each weekly card (`card-weekly.html`: a
  small "Listen" button in the stats rail, on `/listening/`, `/listening/weekly/`
  and the home page).
- No `playlists.json`, or none with a url: the page shows an empty state and
  the build still passes. Links only, no Spotify embed (decided 2026-12-01),
  so the CSP is unchanged: anchors to `open.spotify.com` need no directive.
- The page's OG card is generated once real data lands:
  `npm run og:generate -- --only /listening/playlists/`.

## Shazam

**The Shazam track list is published.** The garden reads the playlist Shazam
saves to Ben's Spotify account and writes `data/shazam.json`; the Monday sync
copies it to `data/spotify/shazam.json` when it exists.

- `/listening/` ends with "Recently Shazamed", under Top Musical Genres: the
  6 newest tracks with album art, artists, the date added and a link to
  `/listening/shazam/`. The section is hidden when the file is missing or has
  no tracks.
- Each weekly page ends with "Shazamed this week" (since 2026-12-02): the
  tracks whose `added_at` UTC date falls between the week's `date_start` and
  `date_end`, in the same rows. Six show, and the rest are in a native
  `<details>`. The section is hidden when nothing was added that week.
- `/listening/shazam/` (`layouts/listening-shazam/single.html`) lists every
  track, grouped by the **UTC** day it was added, the same clock as the ISO
  weeks and the playlists page's weekly `shazam_added` count. A song tagged on
  a Sunday evening in Los Angeles therefore lands on Monday. Group headings use
  `<time datetime>`. Each row links to the track on Spotify; the header links
  to the Shazam playlist and to `/listening/playlists/`. With no data it shows
  an empty state.
- **Back-to-back repeats are dropped** (since 2026-12-02). The same track id
  added twice in a row is a double tap or a Shazam glitch, seconds apart, not
  a second Shazam. `layouts/partials/shazam-tracks.html` keeps the newest copy
  and every list reads from it: the hub section, `/listening/shazam/`, the
  weekly "Shazamed this week" section (through `shazam-week-tracks.html`) and
  the playlists page's "+N new" counts. Those counts are recomputed from the
  deduped list, so they can be lower than the garden's `shazam_added`, which
  is only the fallback when `shazam.json` is missing. A song Shazamed again
  later, after other songs, stays. The Spotify playlist itself is unchanged.
- Rows come from `layouts/partials/shazam-track-row.html`. An artist links to
  `/listening/artists/<slug>/` only when its Spotify id is in `artists.json`
  (`spotify-artist-id-slugs.html`, called with `partialCached`); otherwise the
  name is plain text, because a Shazamed artist may never have been played.
- The playlists page's "+N new on my Shazam list" lines link here, not to
  Spotify.
- Album art loads from `i.scdn.co`, already in the CSP `img-src`.
- The page's OG card is generated once real data lands:
  `npm run og:generate -- --only /listening/shazam/`.

## Genre pages never drop out

A genre page (`/listening/genres/<genre>/`; it was `/musical-genres/<genre>/`
until 2026-12-02, and those URLs 301 to the new ones) exists only while some artist page carries
that term. Spotify re-tags artists over time, and the garden's `genres.json`
picks up the new labels (E-40 went from `cali rap`, `west coast rap` to
`west coast hip hop`, `g-funk`). Before 2026-11-28 that silently deleted the
old genre pages: 40 genres had dropped out, including
`/musical-genres/west-coast-rap/` (142 Search Console impressions in 180 days)
and `/musical-genres/contemporary-country/`, which then returned 404.

The rule: **once a genre page is published, it stays.**

- `aggregate_spotify.py` (`update_genre_history`) folds every sync's genres
  into `data/spotify/genre_history.json`, keyed by Spotify artist id. Genres are
  only ever added. The weekly workflow already commits all of `data/spotify/`,
  so the file updates itself with no manual step.
- The artist adaptor sets each page's `musical-genres` (and the visible
  `musicalGenres` list) to its current genres followed by its retired ones from
  the history. A retired genre's page keeps listing the real artists Ben heard
  in it, with their links, and the artist page keeps linking to it. Meta
  descriptions still use current genres only.
- The file was seeded on 2026-11-28 from every committed version of
  `artists.json`, `topArtists.json` and `topArtists_first.json` (890 artists,
  576 genres, 40 of them retired).
- `npm run test:genre-pages`, after a build, fails if any genre in the history
  has no built page.
- The aggregator warns if an artist in the history is missing from
  `artists.json`, because that artist's retired genres would lose their only
  page. If that happens, bring the artist back or, if the genre truly can't be
  kept, add a 301 in `static/_redirects` to the closest live genre.

New genres and returning ones change the genre counts below and need OG cards
(`npm run og:generate -- --only /listening/genres/<slug>/`).

## Genre taxonomy effects

Weekly pages carry `musical-genres` terms too (since 2026-12-01): the
weekly adaptor sets each week's `top_genres` names, all 10. A genre page
(`layouts/musical-genres/list.html`) therefore has two kinds of pages:

- **Intro sentence.** Built from the three most played artists and the page
  counts: "Most played here: A, B, C. 116 artists and 16 weeks of my listening
  fall under jazz." The genre name comes from a page's own term, because Hugo
  title-cases term titles. If `data/spotify/genre_descriptions.json`
  (`{"<genre-slug>": "Text."}`) ever exists, its text replaces the sentence.
  No genre descriptions exist yet, here or in obsidian-music-garden.
- **Weeks with <genre>**, on page 1 only: dark notched rows, newest first,
  showing the week, the genre's plays that week and a Listen button when the
  week has a playlist. Six show; the rest are in a native `<details>`. The
  rows are `layouts/partials/listening-week-rows.html`, shared with artist
  pages.
- **Artists**, paginated as before. Weeks are left out of the paginated set.
- Artist pages get the same **Weeks with <artist>** rows (since 2026-12-01),
  with the artist's plays that week. No taxonomy: each week's `top_artists`
  lists every artist played that week, with its page slug, so
  `layouts/partials/spotify-artist-weeks.html` (called with `partialCached`)
  builds one slug → weeks map per build. An artist in a week's list is in
  that week's playlist. Artists only heard before the weekly data starts
  (February 2026) have no section.
- The Amazon "CD's and Vinyl" affiliate callout was removed on 2026-12-01: it
  never earned anything.

Every new artist or week can add genre terms. That moves the footer and cloud counts
documented in [theme/ryder-forks.md](../theme/ryder-forks.md) — the caps are
bounded on purpose so the footer can't grow without limit. Re-derive the cap
table from `public/listening/genres/index.html` if you retune it.

The retired `/projects/content-adaptors/spotify/` adaptor 301s to
`/listening/artists/` via `static/_redirects`.

`/fineprint/spotify-data-use-disclosure/` describes this data use; keep it
accurate if the pipeline starts collecting anything new.

## Weekly cards and portraits

`layouts/partials/card-weekly.html` is styled after the weekly page's hero: a
notched `bg-neutral-900` panel (`.wk-notch-*` in
`assets/css/extended/weekly.css`, shared by every listening page), the top
artist's photo on the right fading into the panel, a faint week number behind,
white stat numbers, `bg-white/10` genre chips, and a notched "Listen" button
when the week has a playlist. It is dark in both themes. The listening landing
page, the weekly list and the home module all use it. Weeks stack on phones
and sit two across from the medium breakpoint. The two featured weeks (and the
home module's card) always show their top three artists with play bars and a
third genre; compact cards don't. Each cell is a size container, and a
featured card gets roomier padding and a bigger title once it is 28rem wide.
The latest card on `/listening/playlists/` shows the same top-three list.

The weekly detail page renders every artist link in the initial HTML. Portraits
in the collapsed list get a source on first expansion. Both disclosures expose
their state through `aria-expanded`. Artist thumbnails use the smallest Spotify
image wide enough for the slot.
