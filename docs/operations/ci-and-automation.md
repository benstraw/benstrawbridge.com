# CI and automation

Cloudflare Workers Builds is the deploy pipeline
([deployment/cloudflare.md](../deployment/cloudflare.md)). GitHub Actions does
everything else:

| Workflow | Trigger | Does | Secrets / vars |
| --- | --- | --- | --- |
| `posthog-deploy-annotation.yml` | `check_run` completed: `Workers Builds: benstrawbridge-com`, success, commit on `main` | Creates a deduplicated PostHog deploy annotation; `continue-on-error` so it can never fail a deploy | `POSTHOG_CI_API_KEY` (secret), `POSTHOG_PROJECT_ID`, optional `POSTHOG_HOST` — [runbook](../runbooks/posthog-deploy-tracking.md) |
| `sync-spotify-data.yml` | Mondays 06:00 UTC; manual | Pulls play data from `benstraw/obsidian-music-garden`, aggregates, renders and deploys stale listening and genre OG cards (`continue-on-error`, a failure is a warning), commits to `main` | `GARDEN_REPO_TOKEN`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` — [data/spotify-listening.md](../data/spotify-listening.md) |
| `og-cards.yml` | Pushes to `main` touching card templates, listening/genre content, `data/spotify/`, `hugo.toml`, the generator or `og-worker/`; manual with `force` | Renders stale listening and genre OG cards and deploys them to the card Worker | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID` — [seo/og-cards.md](../seo/og-cards.md#remote-cards) |
| `claude.yml` | `@claude` in an issue, issue comment, PR review or review comment | Runs Claude Code (`anthropics/claude-code-action@v1`) with git-only extra tools | `CLAUDE_CODE_OAUTH_TOKEN` |
| `claude-code-review.yml` | Manual only (`workflow_dispatch`) | Runs the `code-review` plugin against a PR | `CLAUDE_CODE_OAUTH_TOKEN` |

Both card workflows run `.github/actions/og-remote-cards/action.yml` and share
the concurrency group `og-remote-cards`, because each card Worker deploy
replaces its whole file list. GitHub keeps one pending run per group, so a
third run queued behind two others cancels the older pending one; the next run
catches up anyway, since it renders whatever is stale. `CLOUDFLARE_API_TOKEN` is
an account API token (Workers Scripts edit, Account Settings read); never
commit it or paste it anywhere else. Run `og-cards.yml` with `force` after
changing a card template in a way the fingerprint can't see (fonts, the
renderer), or to recover from a bad deploy.

`npm run test:posthog-deploy` statically guards the annotation workflow's
production filter, pinned action SHA, `continue-on-error`, and dedupe prefix.
Run it whenever that file changes.

There is no test or lint workflow. The gates in
[development/checks.md](../development/checks.md) are run before pushing.

## Agent configuration

| File | Purpose |
| --- | --- |
| `AGENTS.md` | Entry point for every coding agent; points here |
| `CLAUDE.md` | `@AGENTS.md` — Claude Code loads AGENTS.md through it |
| `.github/copilot-instructions.md` | Short Copilot brief (content creation, key paths) |
| `.claude/settings.json` | Registers the SessionStart hook; small permission allowlist |
| `.claude/hooks/session-start.sh` | Cloud-session bootstrap — [development/local-and-cloud.md](../development/local-and-cloud.md) |
| `.claude/commands/new-walking-tour.md` | `/new-walking-tour`: interviews the user and builds a `/trails/` page |

`bd` (beads) was removed from this project; there is no `.beads` database.

The integration PR workflow runs the OG retry and filename tests, builds a
preview and checks browser interactions and HTTP responses in local Wrangler.
