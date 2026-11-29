# Plan: serve listening and genre OG cards from a free card Worker

**Status:** proposed 2026-11-29, not started. Decided: no R2, no paid plan,
no payment method on the Cloudflare account. When this ships, fold the result
into [og-cards.md](og-cards.md) and delete this page.

Generated OG cards for `/listening/` and `/musical-genres/` stop being committed
to git. A GitHub Action generates them and deploys them to a second
static-assets-only Worker on the Workers Free plan. The site build downloads
them from that Worker, so every card URL stays exactly what it is today.

## Why

- **Weight.** Those two sections are 1,519 of the 1,606 committed cards and
  118 MB of 126 MB (2026-11-28). The repo pack is already 306 MB.
- **Churn.** These cards change without anyone touching content. A genre card
  shows its most-played artist's photo, so a weekly sync reorders genres and
  makes their cards stale. About 220 cards were stale on `main` because nobody
  regenerates after a sync. Keeping them fresh in git would add about 16 MB a
  week to history.
- **Growth.** About 730 new cards a year: roughly 640 artists (198 new between
  2026-08-03 and 2026-11-23), 52 weeks and new genres. At about 78 KB a card,
  that's about 57 MB a year.

## What stays in git, and when it should move

Authored pages keep committed cards: 87 files and 8 MB (projects 36,
posts 20, trails 10, and section and taxonomy pages). They're a different kind
of file:

- **They only change when Ben edits.** Six commits touched them between
  2026-09-13 and 2026-11-28. A weekly sync changes none of them.
- **The card is live the moment the post is.** It's committed with the post, so
  the first deploy already has it. If cards were generated after the push, a
  new post would ship with the generic card. Facebook, LinkedIn and Slack cache
  the first image they see, so sharing a post right after publishing would
  stick the generic card to that share.
- **Cards can be reviewed before publishing.** A branch preview and
  `og:review-preview` show the real card in the PR. Remote cards are generated
  only from `main`.
- **Trail cards need map tiles.** No one has tested whether a GitHub runner
  can load them ([og-cards.md](og-cards.md#trail-cards-generate-locally)).

Move them too (phase 6) once all of these hold: a trail card renders on a
GitHub runner; the card workflow starts a site rebuild after deploying new
cards, so a new post gets its card within minutes; and Ben accepts that cards
don't appear in PR previews, or the workflow also deploys preview cards.

## Why not R2

R2 usage at this size would be $0: the free tier is 10 GB of storage, 1M
Class A and 10M Class B operations a month, and egress is free. But R2 requires
an R2 subscription through checkout, and Cloudflare requires a valid payment
method for usage-based subscriptions. Spending limits cover only Workers and
Durable Objects, not R2, and budget alerts only send email. Sources:
[R2 pricing](https://developers.cloudflare.com/r2/pricing/),
[R2 get started](https://developers.cloudflare.com/r2/get-started/),
[billing policy](https://developers.cloudflare.com/billing/understand/billing-policy/),
[spend management](https://developers.cloudflare.com/billing/manage/spend-management/)
(all read 2026-11-29).

Switch to R2 if a payment method goes on the account for another reason, or if
cards ever stop being regenerable from git.

## Costs and limits: all $0, no card

| Piece | Free allowance | Our use |
| --- | --- | --- |
| Card Worker static assets | 20,000 files per version, 25 MiB per file; [asset requests "free and unlimited"](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/) | ~1,700 files now, +~730 a year: about 25 years of room |
| Workers Free daily request limit (100,000) | Doesn't apply to asset-only requests | No Worker script, so nothing counts |
| GitHub Actions | Standard runners are [free for public repos](https://docs.github.com/en/billing/concepts/product-billing/github-actions) | Weekly sync plus occasional template pushes |
| Actions cache | 10 GB per repo; entries unused for 7 days are evicted | ~130 MB, read and written every week |
| Workers Builds | 3,000 build minutes a month, 20-minute timeout | The main build gains a download of ~130 MB (measure in phase 3) |

## How it works

```
weekly Spotify sync (GitHub Actions)
  aggregate → hugo build → og:generate --remote (stale cards only)
     │   cards live in .og-remote/ , restored from and saved to the Actions cache
     ▼
  wrangler deploy  ──▶  card Worker "benstrawbridge-og" (assets only)
                         /listening/artists/e-40.jpg … /manifest.json
     ▼
  commit data/spotify → push main → Workers Builds builds the site
                                       │ Hugo fetches manifest.json, then each
                                       │ card by URL (fingerprint in the URL)
                                       ▼
                              public/images/og/generated/<path>.jpg  (same URL as today)
```

### 1. The card Worker

- Its own config, `og-worker/wrangler.jsonc`: name `benstrawbridge-og`, assets
  directory `../.og-remote`, `not_found_handling: "none"`, no script.
- Served from its `*.workers.dev` hostname. Only the build and the Action fetch
  from it; visitors and crawlers never do. That means no DNS, no custom domain
  and no CSP entry. Add `_headers` with `X-Robots-Tag: noindex` for every path.
- Asset paths mirror today's output paths under `assets/images/og/generated/`,
  plus `/manifest.json` (the remote sections' manifest, same shape as today's).
- Deploys must list every file. A deploy that leaves a file out removes it,
  though unchanged files aren't uploaded again
  ([direct upload](https://developers.cloudflare.com/workers/static-assets/direct-upload/)).
  That's why the Action needs the full set on disk, which comes from the cache.

### 2. Generator changes (`scripts/generate-og.mjs`, `og-lib.mjs`)

- A list of remote sections in one place: `listening` (the musical-genres
  terms already report `section: "listening"` in the manifest).
- `--remote`: work only on remote sections, read and write
  `.og-remote/manifest.json` and `.og-remote/<path>.jpg`. Never prune: genre
  and artist pages never go away ([invariants.md](invariants.md)), and an
  orphan card is harmless.
- Default (local) runs and `og:check` skip remote sections, so the committed
  manifest covers only authored pages.
- `--remote --force` regenerates everything. That's the path when the cache was
  evicted. Time it in phase 2 (expect 10–15 minutes for ~1,700 cards).
- `.og-remote/` goes in `.gitignore`.

### 3. Hugo changes

Only the site override `layouts/partials/common-partials/opengraph/get-featured-image.html`
changes. Theme partials (`opengraph.html`, `twitter_cards.html`, `schema.html`)
keep receiving an image resource, so nothing in `themes/ryder` is forked.

For a page in a remote section:

1. Fetch `manifest.json` once per build (`partialCached`) with
   `resources.GetRemote`, wrapped in `try`. Add a query string that changes
   every 10 minutes so a local file cache never serves an old manifest.
2. If the page has an entry, `GetRemote` the card at
   `<host>/<output>?v=<fingerprint>`, then `resources.Copy` it to
   `images/og/generated/<path>.jpg`. The fingerprint in the URL means Hugo's
   file cache can keep cards forever and still pick up a changed card.
3. On any failure (host down, no entry), fall through to the existing chain, as
   a page with no generated card does today. **A failed fetch must never fail
   the build.**

Config: the host goes in `params.og_remote_host`. `security.http.urls` defaults
to allowing any URL; confirm no override blocks the host. `publish_generated_og_assets`
and the `/og-tests/` galleries need a decision: list remote sections from the
remote manifest, or leave them out of the galleries.

Previews use the same production manifest, so they get real cards too.

### 4. Workflows

- **`sync-spotify-data.yml`**, after the aggregator and **before** the commit
  and push: restore the `.og-remote` cache (key `og-remote-<run_id>`, restore
  key `og-remote-`), `npm ci`, install Playwright Chromium, build Hugo, run
  `og:generate --remote` (`--force` if the cache was missing), deploy the card
  Worker, save the cache. Then push. The site build that the push triggers
  finds the new cards already deployed.
  **The card steps must never block the data push.** Mark them
  `continue-on-error` (or run them in a separate job the push doesn't depend
  on) and surface a failure as a workflow warning. An expired token or a
  Cloudflare outage should cost fresh cards for a week, not a week of
  listening data.
- **New `og-cards.yml`** on pushes to `main` that touch card templates,
  `content/listening/**`, `content/musical-genres/**`, the adaptors or the
  generator, plus `workflow_dispatch` with a `force` input. It runs the same
  steps without the data commit. The site build for that push ran before the
  cards were deployed, so a brand-new page shows the generic card until the
  next deploy (at most a week, at the next sync). Changed cards keep their URL
  and are picked up by the next deploy. Acceptable; see open questions.
- Both share a `concurrency` group so two card deploys never overlap.
- Secrets, GitHub Actions only: `CLOUDFLARE_API_TOKEN` (an account API token
  with Workers Scripts edit permission only) and `CLOUDFLARE_ACCOUNT_ID`. Never
  commit them.

### 5. Removing the cards from git

In the PR that switches the template: delete
`assets/images/og/generated/listening/**` and `musical-genres/**`, and drop
their entries from the committed `manifest.json`. That stops growth. It doesn't
shrink the 306 MB already in history. Rewriting history (`git filter-repo`
plus a force push) would, but GitHub keeps PR refs, so the remote barely
shrinks. Don't do it without Ben deciding to.

## Phase 0: credentials (Ben)

Only phase 4 needs these. Phases 1–3 can use `npx wrangler login` on the Mac.

**Cloudflare account API token.** Use an account API token, not a user token.
Cloudflare calls account tokens
"[ideal for scenarios like CI/CD](https://developers.cloudflare.com/fundamentals/api/get-started/account-owned-tokens/)",
and they keep working if user logins change.

1. Open [Account API tokens](https://dash.cloudflare.com/?to=/:account/api-tokens)
   (dashboard: **Manage account** → **Account API tokens**) → **Create Token**.
2. Start from the **Edit Cloudflare Workers** template
   ([template permissions](https://developers.cloudflare.com/fundamentals/api/reference/template/)).
   It grants more than a deploy needs. Delete these rows: Workers R2 Storage,
   Workers KV Storage, Workers Tail and Workers Routes. Keep **Workers Scripts:
   Edit** and **Account Settings: Read**. Cloudflare doesn't publish a minimum
   permission list for `wrangler deploy`. If the first deploy fails with an
   authentication error, add rows back one at a time.
3. Name it `benstrawbridge-og deploy (GitHub Actions)`. Leave the expiration
   empty or set a reminder.
4. **Continue to summary** → **Create Token**. Copy the `cfat_…` value now; it
   is shown only once.

**Account ID.** In the dashboard press `Cmd+K`, type `Copy account ID` and pick
it. Or use **Workers & Pages** → **Account Details** → copy next to
**Account ID**
([how to find it](https://developers.cloudflare.com/fundamentals/account/find-account-and-zone-ids/)).

**GitHub secrets.** Both are repository secrets, as Cloudflare's
[GitHub Actions guide](https://developers.cloudflare.com/workers/ci-cd/external-cicd/github-actions/)
expects.

- In the browser:
  [repo Settings → Secrets and variables → Actions](https://github.com/benstraw/benstrawbridge.com/settings/secrets/actions)
  → **New repository secret**, once for `CLOUDFLARE_API_TOKEN` and once for
  `CLOUDFLARE_ACCOUNT_ID`.
- Or with the CLI, which prompts for the value so it never lands in shell
  history: `gh secret set CLOUDFLARE_API_TOKEN --repo benstraw/benstrawbridge.com`,
  then the same for `CLOUDFLARE_ACCOUNT_ID`. Check with
  `gh secret list --repo benstraw/benstrawbridge.com`.

Never paste the token into a chat, a commit or a file. Actions minutes on
standard runners are
[free for public repositories](https://docs.github.com/en/billing/concepts/product-billing/github-actions),
and this repo is public.

## Phases

0. **Ben:** the credentials above.
1. Create the card Worker and do a first deploy from a full local
   `og:generate --remote --force`. Check a few URLs on `*.workers.dev`.
2. Generator `--remote` mode, tests in `og.test.mjs`, `.gitignore`.
3. The `get-featured-image.html` change. Verify against built HTML: the
   `og:image` for `/listening/artists/e-40/` and `/musical-genres/west-coast-rap/`
   is unchanged, the JPEG exists in `public/`, and a build with the host
   unreachable still succeeds with the fallback card. Measure added build time.
4. Workflows. Test with `workflow_dispatch`, then watch one real Monday sync.
5. Delete the cards from git. Update `og-cards.md`, `spotify-listening.md`,
   `cloudflare.md`, `ci-and-automation.md` and `checks.md`. Delete this page.
6. Authored cards, when the conditions in "What stays in git" hold: test a
   trail card on a GitHub runner, add the post-deploy rebuild, then move them.

## Rollback

Revert the template change and restore the deleted cards from git history. The
card Worker can stay or be deleted; nothing else depends on it.

## Open questions

- Could the card workflow start a site rebuild so new pages don't wait for the
  next sync? Workers Builds documents only git pushes as a trigger. An empty
  bot commit would work, but it's noisy.
- Should the `/og-tests/` galleries include remote sections?
- Serving the cards same-origin through a `/og/*` route instead of downloading
  them at build: the docs say routes take precedence over Custom Domains on the
  same hostname, but they don't say how a route prefix maps to asset paths.
  Not needed with the build-time download.
