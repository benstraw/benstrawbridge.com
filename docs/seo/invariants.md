# SEO invariants

Easy to break, expensive to notice. Verify against **built HTML** in `public/`,
not templates — several are decided by fallback chains.

- **Meta descriptions resolve `.Description` → `.Summary` → `params.description`.**
  Since Ryder v0.5.2 one partial (`utils/page-description.html`) supplies the
  meta tag, `og:description`, `twitter:description` and the JSON-LD, so they
  can no longer disagree; before that, 856 pages had a per-term meta
  description and the site sentence in Open Graph. A summary fallback is cut at
  the last full sentence within 160 characters, but it is still whatever the
  body starts with: give every hand-written page a real `description`.
  A root-level `description` in `hugo.toml` is **silently discarded**; only the
  one under `[params]` is read. That fallback must read as a real sentence — it
  was the 19-character `'Dot Com Consulting'` on 1,091 of 3,005 built pages
  until 2026-09.
- **`params.taxonomyDescription` keeps term pages from sharing one description**
  (Ryder v0.5.0+). Without it all ~820 term pages fall through to
  `params.description` (measured: 819 identical descriptions on v0.4.3). Keys are
  the taxonomy's **singular** name; each value needs **exactly one `%s`** — Go
  appends `%!(EXTRA string=…)` to a format with no verb, and that lands in the
  meta tag. `/tags/` itself keeps the site description by design.
- **Generated pages set their own descriptions.** The artist adaptor
  (`content/listening/artists/_content.gotmpl`) sets one explicitly because the
  page body read "1 plays" on artists heard once. The weekly adaptor does too
  (since 2026-12-02): "Benstraw's Music Brain, <dates>:" then plays,
  artists, the top artist and up to three genres, within 160 characters. Its body alone was a 40-character "190 plays
  · Top artist: X".
- **`params.titleShort` ("Ben Strawbridge") is the `<title>` suffix.** Precedence:
  per-page `sectionTitle` → `titleShort` → `site.Title` (34 chars, truncated
  nearly every SERP title). Only `listening` and `musical-genres` ("Benstraw's
  Music Brain") and `trails` ("benstrawbridge.com") set a different
  `sectionTitle`. One equal to `titleShort` is redundant. Pages from content
  adapters (artists, weeks) don't get a section cascade, so their adapters
  set it themselves (since 2026-12-02; until then they ended in
  "| Ben Strawbridge").
- **One `<h1>` per page, and it's the page title, never the wordmark.** Ryder
  v0.5.0 made the wordmark a `<span>`; `showHomeTitle = true` renders the home
  title as `<h1>` (unset it and the home page has no heading). Measured: 2,158
  pages with exactly one, 0 with two. Pages with none are Hugo's meta-refresh
  stubs (pagers, `aliases`), `/tanda-light/` (static passthrough) and
  `/projects/pick-a-square-game/grid-basic/` (scratch `grid-basic/baseof.html`).
  Never fix a missing heading by demoting a title to `<h2>`.
- **Taxonomy and term pages are `["HTML", "OGCard"]` — no RSS.** Hugo's default
  added 825 near-empty, unlinked `index.xml` feeds. Re-adding RSS brings all 825
  back.
- **`layouts/robots.txt` exists to emit the `Sitemap:` line.** `enableRobotsTXT`
  alone produces only `User-agent: *`. Keep the directive.
- **`/links/` entries are noindex**, out of the sitemap and have no OG card;
  `/links/` itself is indexed. The `[[cascade]]` that does this is
  `target.kind = "page"`-scoped — an untargeted cascade also noindexed the list
  page on the first attempt.
- **Previews are noindex** (`X-Robots-Tag` added by `cf-build.sh`). Production
  must never get that header.
- **Structured data:** site-wide `Person` (`params.schema.type`), which is also
  every page's `publisher` by `@id` (`/#person`); the home page is `WebSite`.
  Ryder v0.5.2 picks the page type by kind: sections, taxonomies and terms are
  `CollectionPage`, regular pages `BlogPosting`. Artist and weekly listening
  pages set `schemaType = "WebPage"` in their content adapters
  (`content/listening/*/_content.gotmpl`), because they are logs, not
  articles; a section `[[cascade]]` did not reach adapter pages on Hugo 0.167.
  Measured 2026-11-29: 1,093 `WebPage`, 881 `CollectionPage`, 69 `BlogPosting`.
  Per-page extras (trail `TouristTrip`, etc.) are in
  `layouts/partials/head/schema-extra.html`. That file also emits the
  BreadcrumbList for pages that hide the visible trail (`showBreadCrumbs =
  false`, which drops the theme's) but set `schemaBreadcrumbs = true`: the
  playlists and Shazam pages, whose compact header has a "← Listening" link
  instead. `breadcrumbHome = false` drops Home from the visible trail only,
  because the logo links home; every BreadcrumbList still starts with Home. Validate with Google's Rich
  Results test after changing it.
- **`/llms.txt`** is a home output format (`LLMSTxt`). Keep it in
  `[outputs] home` — outputs aren't inherited from the theme.

- **Artist crawl paths must stay server-rendered links.** `/listening/artists/`
  (the cloud) links every artist with 2+ plays; its "Full A–Z artist list" link
  goes to `/listening/a-z/`, which links all of them, including the ~⅓ heard
  once that the cloud omits. Alpine only sets `data-sort`; it is not needed to
  discover a URL. One-play artist pages are kept on purpose (best CTR in Search
  Console, and they carry genre terms) — don't delete them or hide the A–Z link.
- **Retired `/listening/artists/page/N/` URLs are 301s, not 404s.** The index
  used to paginate 24 per page (pages 1–40). Rules in `static/_redirects` send
  `page/1/` to `/listening/artists/` and every other `page/:n/` to
  `/listening/a-z/`. Don't remove them when "cleaning up" the redirects file.
- **Genre pages never move or drop out once published.** They live at
  `/listening/genres/<genre>/` (the `musical-genres` taxonomy, remapped by
  `[permalinks]` in `hugo.toml` on 2026-12-02); `/musical-genres/*` 301s
  there via `static/_redirects`. Keep those rules for good. Spotify
  re-tags artists (E-40 went from "west coast rap" to "west coast hip hop"),
  which used to delete the old genre's term page and turn ranked URLs into 404s
  (`/musical-genres/west-coast-rap/` had 142 impressions in 180 days when it
  went). Each artist page now carries its current genres plus every genre it
  has ever had, from the append-only `data/spotify/genre_history.json`
  ([data/spotify-listening.md](../data/spotify-listening.md#genre-pages-never-drop-out)).
  Never remove entries from that file. `npm run test:genre-pages` (after a
  build) fails if any genre in it has no page. A 301 in `static/_redirects` is
  only for a genre that truly can't be kept.

## Redirects vs aliases

**Hugo `aliases` are not redirects.** They emit a meta-refresh page, and this
site has proof they don't consolidate ranking: the bluff-creek page was deleted
in `ae0f1ee` so its alias would fire, and five months later Google still
indexed the stub at position **6.26 — above the real page at 6.74** (15 clicks,
814 impressions). Use a real 301 in `static/_redirects` for anything that has
ever ranked. Mechanics: [deployment/cloudflare.md](../deployment/cloudflare.md#redirects).

## Measuring

Search Console exports, and how to compare them honestly, are in
[search-console/README.md](../search-console/README.md). Site-wide counts are in
[operations/site-stats.md](../operations/site-stats.md). Useful audits on a
build:

```bash
# pages sharing the fallback description
grep -rl --include=index.html "$(grep -oP "description = '\K[^']+" config/_default/hugo.toml)" public | wc -l
# pages with zero or multiple h1
for f in $(find public -name index.html); do c=$(grep -o '<h1' "$f" | wc -l); [ "$c" -ne 1 ] && echo "$c $f"; done | sort | uniq -c | head
```

Trail TouristTrip audiences come from the page's touristType, tourType and
dog-friendly tag. Check the built JSON-LD when updating the trail description.
