# Experiment: listening section rewrite (December 2026)

The listening rewrite in
[#171](https://github.com/benstraw/benstrawbridge.com/pull/171). The
baseline below was taken on 2026-12-02, before merge. The production
deploy annotation in PostHog marks the start.

## What changed

- **Titles:** artist and weekly `<title>`s end in "| Benstraw's Music Brain"
  instead of "| Ben Strawbridge". That's about 1,058 artist pages and 42 weeks.
- **Genre URLs:** genre pages moved from `/musical-genres/<g>/` to
  `/listening/genres/<g>/`, with one 301 each in `static/_redirects`.
  About 576 terms; it's the same taxonomy. Breadcrumbs now read
  Home » Listening » Genres.
- **Genre pages:**
  - The Amazon CTA is gone.
  - Each page has a data-built intro.
  - Artists are sorted by plays.
  - Each page lists the weeks the genre appears in.
- **Artist pages:**
  - They list their weeks.
  - They show 10 tracks plus "show more".
  - The Added and Last heard pills link to the week pages.
  - They use the shared header.
- **Weekly pages:**
  - Restyled, with Listen buttons and a "Shazamed this week" section.
  - Meta descriptions start "Benstraw's Music Brain, <dates>:".
- **New pages:** `/listening/playlists/` and `/listening/shazam/`.
- **Hub:** trimmed to 4 weeks, 8 artists, 8 genres and 6 Shazams.

## Expect

- **Artist pages:** clicks should hold, since the artist name still leads
  the title. Click-through may rise a little.
- **Genre pages:** impressions dip while Google follows the 301s, then
  recover at the new URLs within a few weeks. Sum the old and new URLs
  when comparing.
- **Genre and weekly pages:** both should gain impressions from the new
  cross-links.
- **Recrawl:** expect some churn while about 1,100 retitled pages are
  recrawled.

## Baseline

**Source:** Search Console data synced into PostHog. That's project
`benstrawbridge.com`, table `gscgooglesearchconsole_search_analytics_by_page`.

- Web search only.
- Data runs through **2026-11-29**, the latest synced day.
- Position is the impression-weighted daily average.

**Buckets, by URL prefix:**

- **Artists:** `/listening/artists/`
- **Artists A–Z:** `/listening/a-z/`
- **Weekly:** `/listening/weekly/`
- **Genres:** `/musical-genres/` plus `/listening/genres/`
- **Hub:** `/listening/` itself
- **Rest of site:** everything else. This is the control.

### By section

| Bucket | Clicks 28d | Impr. 28d | Pos. 28d | Prior clicks | Prior impr. | Prior pos. | Clicks 90d | Impr. 90d | Pos. 90d | Pages w/ impr. 90d |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Artists | 1 | 1,571 | 12.0 | 2 | 1,359 | 9.0 | 5 | 3,766 | 11.2 | 413 |
| Genres | 0 | 983 | 13.3 | 0 | 600 | 14.0 | 3 | 2,477 | 14.7 | 168 |
| Weekly | 0 | 47 | 12.3 | 0 | 4 | 6.0 | 0 | 93 | 10.6 | 33 |
| Artists A–Z | 0 | 24 | 26.5 | 0 | 25 | 22.7 | 0 | 49 | 24.6 | 1 |
| Hub | 0 | 1 | 1.0 | 0 | 1 | 2.0 | 0 | 2 | 1.5 | 1 |
| Rest of site (control) | 28 | 2,469 | 12.4 | 29 | 1,842 | 8.9 | 90 | 6,933 | 10.8 | 259 |

**The windows:**

- **28d:** 2026-11-02 to 2026-11-29.
- **Prior:** the 28 days before, 2026-10-05 to 2026-11-01.
- **90d:** 2026-09-01 to 2026-11-29.

**Reading the numbers:**

- Listening pages earn impressions but almost no clicks: 8 in 90 days,
  against 90 for the rest of the site.
- So the main thing to watch is click-through. Ranking matters less here.

### Top pages, 90 days

| Page | Clicks | Impr. | Pos. | Impr. 28d |
| --- | --- | --- | --- | --- |
| `/musical-genres/crank-wave/` | 0 | 819 | 9.8 | 575 |
| `/musical-genres/indie-jazz/` | 0 | 234 | 10.6 | 57 |
| `/musical-genres/experimental-indie-rock/` | 0 | 106 | 12.3 | 37 |
| `/musical-genres/adult-standards/` | 0 | 97 | 11.1 | 0 |
| `/musical-genres/contemporary-post-bop/` | 0 | 79 | 25.3 | 31 |
| `/listening/artists/the-equals/` | 0 | 356 | 2.5 | 74 |
| `/listening/artists/common-rider/` | 0 | 207 | 5.8 | 105 |
| `/listening/artists/bennie-maupin/` | 0 | 163 | 13.3 | 86 |
| `/listening/artists/sat-chit/` | 1 | 132 | 9.9 | 29 |
| `/listening/artists/joey-valence-brae/` | 0 | 117 | 3.2 | 93 |
| `/listening/artists/kenny-dorham/` | 0 | 106 | 12.9 | 84 |
| `/listening/artists/hayley-sakkara/` | 1 | 98 | 13.1 | 69 |

For each genre page, compare the old URL plus the new `/listening/genres/`
URL against the old figure.

## Checks

1. **About 2 weeks after merge:**
   - Search Console shows the `/listening/genres/` URLs indexed.
   - The 301s are followed.
   - The new titles show in results.
2. **About 4 weeks after merge:**
   - Compare 28-day windows against this baseline, with the rest of the
     site as the control.
   - Look at artist-page click-through, genre impressions (old and new URLs
     summed) and weekly impressions.
3. **At 8 weeks:** repeat the comparison with 90-day windows.
