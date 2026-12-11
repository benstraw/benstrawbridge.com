# Forked Ryder partials

Six templates in `layouts/` are **deliberate forks** of theme files, not new
site-only templates. A theme bump that changes the upstream versions will not
touch them, so diff each against the submodule on every Ryder bump:

```bash
diff -u themes/ryder/layouts/_default/list.html layouts/_default/list.html
```

| Site override | Forked from | Why |
| --- | --- | --- |
| `layouts/partials/utils/taxonomy-string.html` | `themes/ryder/layouts/partials/utils/taxonomy-string.html` | Footer: order by count, cap per group |
| `layouts/partials/taxonomy-cloud.html` | `themes/ryder/layouts/partials/taxonomy-cloud.html` | Cloud: per-taxonomy count floor, A–Z / Most-used toggle, full-width centered layout, chips link to each term page's `RelPermalink`; genre chips get a pastel hue from a hash of the name, like the artist pills on `/listening/artists/` (the theme builds `site.BaseURL` links, which point at production from `hugo server` and drop the trailing slash) |
| `layouts/partials/card-image.html` | `themes/ryder/layouts/partials/card-category-color.html` | Category card with a lead image |
| `layouts/_default/list.html` | `themes/ryder/layouts/_default/list.html` | Per-page card type in section lists |
| `layouts/_default/home.html` | `themes/ryder/layouts/_default/home.html` | Link filtering, injected modules, two theme bugs |
| `layouts/404.html` | `themes/ryder/layouts/404.html` | PostHog `404` event |

The first two exist because `musical-genres` is built from Spotify data — 512
terms, 243 of them (47%) applying to exactly one artist — and the theme renders
every term. A draft upstream issue is in
[ryder-issue-footer-taxonomy.md](ryder-issue-footer-taxonomy.md).

The long-term fix is upstreaming all of these to Ryder, which retires the forks.
`utils/card-type.html` must go up with `list.html` — the fork calls it.

## Card: `card-image.html`

`card-image.html` is `card-category-color.html` with a lead image spliced in,
and its premise is that the two are interchangeable inside one grid — so a fix
to the shared markup has to land in both or a feed renders two different cards.
This happened: Ryder v0.4.2 sanitized the summary branch in
`card-category-color.html` (arts-link/ryder#86) and the fork kept dumping
`.Summary` as raw HTML.

The guarded bug is worse than cosmetic. `.Summary` is *rendered HTML*; absent
`<!--more-->` and a `summary` key, Hugo truncates it at `summaryLength` (100)
words, and the cut need not land on an element boundary — an unclosed wrapper
re-parents every card that follows it. The fork has a **wider** blast radius
than the theme partial: it is the section-wide `listCardType` on `/projects/`
and a per-page card elsewhere.

`card-trail.html`, `card-link.html`, `card-weekly.html` and `card-artist.html`
also descend from this card but aren't forks: `card-trail.html` and
`card-link.html` run their blurbs through `plainify`, and the other two build
their own bodies without `.Summary`.

`card-link.html` exists because a `/links/` entry is front matter only — no
body, so `.Summary` is empty and the theme card drew every link on a tag,
category or home feed as a bare title. It prints `description` instead, and is
picked by `cardType = "-link"` in the page-targeted cascade in
`content/links/_index.md`. An entry's own page is noindexed bookmark data, so
when `link_url` is set the card's link goes straight to that URL in a new tab
and the card shows an "External Link" pill (the trail card's tour-type pill
style) beside an "Added <date>" line — printed by the card itself, since the
site's `showSummaryMeta = false` hides the theme's date line; `/links/<topic>/` landing pages have no `link_url` and link to
themselves. Its markup is otherwise the theme card's, so a change
to `card-category-color.html` on a Ryder bump has to be copied into it.

## Footer: `taxonomy-string.html`

The theme applies only a `minCount` floor and ranges the taxonomy **map**, which
is alphabetical and uncapped — ~78 links on every page, "acid jazz" (7 artists)
before "jazz" (97), growing with the library.

The fork orders by page count, applies `minCount` as a floor, then caps at
`maxTerms` on each `[[params.footer.taxonomies]]` entry. Removing `maxTerms`
restores the unbounded list for that group. Currently 32 genres + 20 tags =
**52 links**.

Before retuning the caps:

- **`minCount` decides the eligible pool, not `maxTerms`.** It filters first, so
  a cap above the pool is inert. Measured: `musical-genres` has 512 terms but 67
  with 10+ artists and 55 with 12+; `tags` has 263 but 33 with 5+ uses and 24
  with 6+.
- **Land caps on a clean count boundary** — taking every term at or above a
  count rather than splitting a tie. `.ByCount` tie-breaks alphabetically
  (observed on Hugo 0.164.0, not documented), so a split tie is stable but hides
  some equally-used terms for no visible reason.

  | genres cap | threshold | tags cap | threshold |
  | --- | --- | --- | --- |
  | 44 | 20+ pages | 40 | 4+ uses |
  | 41 | 22+ | 33 | 5+ |
  | 38 | 23+ | 23 | 6+ |
  | **32** ← set | **24+** | **20** ← set | **7+** |
  | 30 | 25+ | 15 | 8+ |
  | 28 | 28+ | 13 | 9+ |
  | 27 | 30+ | 11 | 10+ |
  | 26 | 31+ | 10 | 11+ |
  | 23 | 32+ | 8 | 12+ |

  A genre's count is its artists **plus the weeks** it was a top genre in:
  weekly pages carry `musical-genres` terms since 2026-12-01, so each genre
  page can list its weeks and their playlists. Genre counts measured that day
  from `public/listening/genres/index.html` (575 terms, 95 with 10+ pages).
  Gaps are counts absent from the data (nothing has exactly 18 artists).
  These counts drift as the weekly Spotify sync adds artists.
- **Derive this table from built output**, not source. `public/tags/index.html`
  is unfiltered and carries every term with its count. An earlier version
  regex-parsed front matter across mixed TOML/YAML and was off by one to three
  in every row. Genre counts no longer map 1:1 to `data/spotify/artists.json`
  either, since weeks count too, so read them from the built cloud as well.
- **Ordering and bounding matter more than size.** Even at caps that barely
  shrink the list, the fork buys `jazz` leading, and a fixed ceiling as the
  library grows.

## Cloud: `taxonomy-cloud.html`

`params.taxonomyCloud.minCount` is a **per-taxonomy** table; a taxonomy absent
from it, or set to 1, gets the theme's behaviour. Currently
`"musical-genres" = 2` (575 terms → 325 chips on 2026-12-01). `/tags/` is deliberately not
listed and shows every term.

Dropping a term from the cloud does **not** orphan it: Hugo still builds every
term page, and `layouts/listening-artist/single.html` links every genre an
artist carries.

Taxonomy listings also get an **A–Z / Most used** toggle (`taxonomyCloudSort`
in `assets/js/extended.js`), gated to `Page.Kind == "taxonomy"` so the theme's
`taxonomy-cloud` shortcode (embedded in `content/posts/tag-cloud/`) renders
without it. The reordering is **CSS, not JS**: each chip carries `--oc` (negated
count) and `order: var(--oc)`, inert while the parent is a block; only
`data-sort="count"` makes it a flex row.

- A–Z (including no-JS and the shortcode) renders exactly as before; the toggle
  is `x-cloak`ed so it never appears dead.
- Equal `order` resolves by DOM order (alphabetical), so "Most used" is count
  desc then A–Z with no rank computed.
- Active state uses `aria-pressed` with Tailwind's `aria-pressed:` variant. Don't
  return a class string from JS — Tailwind never sees it.

On a taxonomy listing the cloud also **breaks out of the page column**. The
list templates wrap their main column in `max-w-screen-lg` (1024px), which suits
prose and starves a tag cloud: the chips wrapped into a narrow left-aligned
block with dead space beside it. The cloud now takes the full
`100vw - 1.5rem` (with a small side gutter), like the artist cloud on
`/listening/artists/`; it was capped at 80rem until 2026-12-02. It gets there via
`left-1/2` + `-translate-x-1/2` against a parent that is itself centred in the
viewport, and its chips are centred (`text-center` for the A–Z block layout,
`justify-center` for the count-mode flex row). The 1.5rem off `100vw` is
scrollbar clearance; drop it and a classic scrollbar turns the breakout into
horizontal overflow. The `container` class stays on the shortcode embed only —
on a listing it would re-cap the cloud at the current breakpoint.

Preserve:

- **Don't reorder the default view.** Sorting by count in the template turned
  the cloud into a monotonic size ramp. `.ByCount` appears only to find the
  displayed min and max for the font scale.
- **The font scale is computed over surviving terms.** The `+1` on `$max` is
  load-bearing: it keeps `log($max) - log($min)` non-zero when all shown terms
  share a count.

## List: `list.html`

The theme reads `listCardType` **once, outside the range**, so a page's own card
choice was never consulted on a section list and two feeds could disagree about
the same page. The fork calls `utils/card-type.html` inside the range with the
container's `listCardType` as the fallback. `/projects/` (`"-image"`) and
`/trails/` (`"-trail"`) are unchanged; only a page that asks for its own card
gets one. The helper's `Kind == "page"` guard keeps a section `_index.md` from
drawing an item card when a `[cascade]` puts `cardType` on it.

The diff is three lines inside the `range`; reconcile by re-applying that hunk.
`npm run test:list-cards` guards the behaviour.

## Home: `home.html`

Six deltas, all marked `SITE:` in the file's header comment — that comment is
the authoritative list.

| # | Delta | Retirable? |
| --- | --- | --- |
| 1, 2 | `/links` pages with no `link_url` are skipped in feature and feed loops; link pages with one are kept even with no summary | No — `link_url` is site-only |
| 3, 5 | `home-links-module.html` and `home-listening-module.html` injected between bands | Only once Ryder grows an extension point |
| 4 | Card wrapper gated on what actually renders, not `or .Title .Content` | **Theme bug** (empty bordered card when `showHomeTitle` is false). Upstream it |
| 6 | Card partial resolved per page via `utils/card-type.html` | Same fix as `list.html`; goes up with it |

The home title is the page `<h1>`. Don't demote it to avoid clashing with the
wordmark — see [seo/invariants.md](../seo/invariants.md).

## 404: `404.html`

Markup is verbatim; the only delta is a script tag for `assets/js/not-found.js`.
See [analytics/posthog.md](../analytics/posthog.md#404-tracking). On a bump,
re-copy the theme markup and keep the script block.

### `/trails/` has its own list layout

`layouts/trails/list.html` replaces the list layout for `/trails/` only. The
flat, date-sorted grid is split into groups: `content/trails/_index.md` holds an
ordered `[[areas]]` list (`key`, `title`, `intro`), each trail sets `area` to one
of those keys, and `weight` orders cards inside a group. A trail whose `area`
matches no key fails the build. There is no pagination. Cards still come from
`listCardType` (`-trail`). When bumping Ryder, compare against the theme's
`_default/list.html` header and prose block, which this file copies.

Ryder v0.5.3 supplies named share links, larger pagination targets, a header
artwork partial and optional on-demand Leaflet. The site supplies the header
picture and shares its image selection with the section OG cards. The trail
list calls the same content header as other site lists.

## Header menu breakpoint: `assets/css/extended/main-nav.css`

Not a partial fork; a CSS override of the theme header's breakpoint. Since
2026-12-02 the main nav has six items (Listening added). With six, the theme's
md+ horizontal row squeezes the wordmark onto two lines between 768 and about
900px. So the menu button and dropdown stay until 1024px, and lg and up get
the theme's row. The rule undoes `md:hidden` on the button and `md:inline` on
`#nav-menu` in `themes/ryder/layouts/partials/header.html`, and `md:flex` on
`.main-menu-ul` in the theme's `main.css`. Recheck those three on a Ryder bump.
If the menu shrinks back to five items, delete the file.
