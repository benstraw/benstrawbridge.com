# Cloudflare deployment

Production is a **static-assets-only Cloudflare Worker**, built and deployed by
Cloudflare Workers Builds from `main`. There is no server code. AWS Amplify is
retired and is not a fallback ([history/aws-teardown.md](../history/aws-teardown.md)).

## Pieces

| Piece | Where |
| --- | --- |
| Build command | `npm run cf:build` → `scripts/cf-build.sh` |
| Deploy / preview commands | `npx wrangler deploy` / `npx wrangler versions upload` (run by Workers Builds) |
| Worker config | `wrangler.jsonc`: name `benstrawbridge-com`, serves `./public`, `html_handling: auto-trailing-slash`, `not_found_handling: 404-page` |
| Path redirects | `static/_redirects` |
| Response headers | `themes/ryder/static/_headers` (no site copy) |
| Apex → www | Cloudflare **Redirect Rule** on the zone (not in the repo) |
| Build variables | Cloudflare dashboard: `HUGO_VERSION`, `PUBLIC_POSTHOG_KEY`, `PUBLIC_POSTHOG_HOST` |
| Deploy marker | `.github/workflows/posthog-deploy-annotation.yml` — [runbook](../runbooks/posthog-deploy-tracking.md) |
| Card Worker | `og-worker/wrangler.jsonc`: name `benstrawbridge-og`, assets only, `*.workers.dev` — [below](#the-card-worker) |

## Current production configuration

- Worker `benstrawbridge-com` (must match `wrangler.jsonc`), production branch
  `main`.
- Custom domains `www.benstrawbridge.com` and `benstrawbridge.com`.
- Apex Redirect Rule: hostname `benstrawbridge.com` → dynamic
  `concat("https://www.benstrawbridge.com", http.request.uri.path)`, 301,
  preserve query string. Hugo builds absolute `www` URLs, so serving HTML from
  the apex would make CSP `'self'` reject its own assets.
- `PUBLIC_POSTHOG_KEY` is the public `phc_…` project key. The private
  deploy-annotation key lives only in GitHub Actions — never in Cloudflare.

## The card Worker

A second static-assets-only Worker, `benstrawbridge-og`, serves the listening
and genre OG cards at `https://benstrawbridge-og.ben-574.workers.dev`
([seo/og-cards.md](../seo/og-cards.md#remote-cards)). It isn't built by Workers
Builds: GitHub Actions deploys it with `npm run og:remote:deploy`, using the
repo secrets `CLOUDFLARE_API_TOKEN` (an account API token with only Workers
Scripts edit and Account Settings read) and `CLOUDFLARE_ACCOUNT_ID`. No custom
domain, no route, no CSP entry: only builds and workflows fetch from it, and
every response carries `X-Robots-Tag: noindex`. Workers Free plan; asset
requests are free and unlimited.

The site build downloads every card from it (`resources.GetRemote`), so the
main Worker's output is unchanged. If the card Worker is down, the build still
succeeds and those pages fall back to the default OG image.

## The build

`cf-build.sh`:

1. `git submodule update --init --recursive` (theme).
2. Ensures Hugo **extended**. Cloudflare installs it from `HUGO_VERSION`, which
   must name the extended build, not just a number. If it's missing, the script
   downloads the version number it finds there (default `0.164.0`) into
   `node_modules/.cache/hugo/`.
3. `hugo --gc --minify --cleanDestinationDir`. This downloads ~1,700 OG cards
   (~130 MB) from the card Worker; a failed download never fails the build.

It does **not** run `og:check` or any test; see [development/checks.md](../development/checks.md).

### Previews

Every non-`main` branch is a preview (`WORKERS_CI_BRANCH` decides; unset means a
local run, treated as production). Previews differ in three ways:

- `PUBLIC_POSTHOG_KEY` is blanked — preview traffic never reaches analytics.
- `baseURL` is `/` (override with `CF_PREVIEW_BASEURL`); absolute `www` URLs
  would fail CSP `'self'` on `*.workers.dev`.
- `X-Robots-Tag: noindex` shares the catch-all rule with the framing policy in `public/_headers`.

Test both paths locally or in a cloud session:

```bash
npm run cf:build
WORKERS_CI_BRANCH=anything npm run cf:build
npx wrangler deploy --dry-run
```

## Headers

The CSP is a `<meta>` tag rendered by the theme, **not** a response header, so
hosting doesn't change it ([csp.md](csp.md)).

Response headers come from the theme's `static/_headers`, which Cloudflare
reads from `public/_headers`. Cloudflare **joins** the values of a header set by
more than one matching rule, so overlapping rules ship contradictory values
("…immutable, public, max-age=0, must-revalidate"). Ryder's file had that
problem until v0.5.1
([arts-link/ryder#115](https://github.com/arts-link/ryder/issues/115)), and
until then the site shadowed it with its own `static/_headers`. That copy is
gone. If you need a site-specific header rule, copy the theme's whole file to
`static/_headers`, because a site file replaces the theme's rather than adding
to it. Ryder's `tests/unit/headers.test.js` checks for overlaps; `:file`
matches one path segment, `*` matches across `/`.

**Keep rules non-overlapping for any one header.**

## Redirects

Path redirects live in `static/_redirects`, copied to `public/_redirects`.
Syntax `source target status`; `*` in the source, `:splat` in the target; first
match wins, so specific rules go above wildcards. Paths only — host redirects
(apex → www) are zone Redirect Rules.

Use a 301 here, not a Hugo `alias`, for anything that has ever ranked
([seo/invariants.md](../seo/invariants.md#redirects-vs-aliases)). The bluff-creek
alias that used to sit in `content/trails/bluff-creek-trail/index.md` is gone;
the 301 is the only redirect. After a deploy, confirm each one:

```bash
curl -sI https://benstrawbridge.com/trails/ | grep -i '^location'   # → https://www.benstrawbridge.com/trails/
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/bluff-creek-trail/ | grep -i '^location'
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/ | grep -i '^location'   # → /trails/
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/oberrieder-dog-park/ | grep -i '^location'   # → /trails/pv-tour/
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/bluff-trail/ | grep -i "^location"   # → /trails/bluff-trail/
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/ballona-wetlands/ | grep -i '^location'   # → /trails/ballona-wetlands/
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/del-rey-lagoon/ | grep -i '^location'   # → /trails/del-rey-lagoon/
curl -sI https://www.benstrawbridge.com/projects/hiking/westchester-playa-vista-playa-del-rey-hiking-guide/ballona-creek-bike-path/ | grep -i '^location'   # → /trails/ballona-creek-bike-path/
curl -sI https://www.benstrawbridge.com/projects/content-adaptors/spotify/foo/ | grep -i '^location'
curl -sI https://www.benstrawbridge.com/listening/artists/page/2/ | grep -i '^location'   # → /listening/a-z/
```

Placeholders work too: `/listening/artists/page/:n/` covers the retired
paginated artist index (pages 2–40 and beyond) in one rule, so page counts never
need listing. Placeholder and splat rules count against Cloudflare's 100
dynamic-redirect limit; plain paths against the 2,000 static limit. To test
locally, build and serve `public/` with `npx wrangler dev`, then `curl -I`.

## 404s

`not_found_handling: 404-page` serves `public/404.html` with status 404 at the
requested URL (no redirect). The page reports to PostHog —
[analytics/posthog.md](../analytics/posthog.md#404-tracking).

## Rollback

Cloudflare keeps prior Worker versions. Roll back from the dashboard
(Workers → `benstrawbridge-com` → Deployments), or revert the commit on `main`
and let Workers Builds redeploy. A revert also produces a fresh PostHog deploy
marker; a dashboard rollback does not.
