# Typography

The site's type is set at the site level, on top of Ryder, in
[`assets/css/extended/typography.css`](../../assets/css/extended/typography.css).
Nothing in `themes/ryder` is edited.

## Why it changed (2026-11)

Ryder sets everything in Titillium Web 400. At body sizes it has thin strokes,
a small x-height and narrow letters, and the typography plugin colored it
gray-700 (gray-300 in dark mode), so long posts read thin and faint even though
the contrast ratio passed. The meta labels were 11–12px uppercase slate-500,
and the link-card dates were neutral-400 on white (about 2.5:1).

## What's set

| Thing | Value |
| --- | --- |
| Reading and interface text | Atkinson Hyperlegible Next or Source Sans 3 (being chosen, below) |
| Wordmark | Titillium Web, unchanged (`logo_fontClass`, `.logo-wordmark`) |
| Body size | 18px phones, 20px from 768px, 21px from 1280px, line-height 1.6 |
| Body color | `#1f2937` light, `#e5e5e5` dark; headings `#111827` / `#fafafa` |
| Prose links | weight 500, 1.5px underline, 3px offset |
| Theme labels | 13px, 0.08em tracking, slate-600 / slate-300 |
| Site templates | no `text-xs`, nothing under 12px; grays at neutral-600 light, neutral-300 dark |

How it hooks in:

- `[params.fonts] googleFontsFamily` in `config/_default/hugo.toml` loads the
  faces through the theme's `head/fonts.html`. Google Fonts' hosts were already
  in the CSP.
- `[params.twClasses] body` drops the theme's `font-titillium` from `<body>`, so
  `typography.css` sets the body face. The wordmark keeps its own class.
- `typography.css` points every `--tw-prose-*` and `--tw-prose-invert-*`
  variable at its own tokens, and gives `prose`, `prose-lg` and `prose-xl`
  one shared size, so every page that uses `prose … dark:prose-invert` reads
  the same without template changes.
- It overrides the theme's label classes (`.article-header-meta-label`,
  `.aside-*-heading`, `.share-module-label`, `.footer-section-title`) by
  selector. These belong upstream as theme settings eventually.

## Choosing between the finalists

While `typePreview = true` is in `[params]`, `extend_head.html` emits
`<meta name="ryder-type-preview">` and `assets/js/extended.js` adds a small
"Type" dropdown in the bottom-right corner. It sets `<html data-type="…">`
and remembers the choice in localStorage:

| Option | `data-type` |
| --- | --- |
| Atkinson (default) | none |
| Atkinson + Titillium headings | `atkinson-titillium` |
| Source Sans 3 | `source` |
| Source Sans 3 + Titillium headings | `source-titillium` |

**Before merging to `main`:** set the winning tokens on `:root`, delete the
`data-type` variants, the picker CSS and JS, the meta tag and `typePreview`,
and drop the unused family from `googleFontsFamily`.

## Rules for new templates

- No text under 12px; use `text-sm` for meta, not `text-xs`.
- Light grays no lighter than `neutral-600`; dark-mode grays no darker than
  `neutral-300`. Every light gray gets a `dark:` partner.
- Text on an always-dark surface (the listening hero) uses light grays in both
  modes.
