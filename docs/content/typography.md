# Typography

The site's type is set at the site level, on top of Ryder, in
[`assets/css/extended/typography.css`](../../assets/css/extended/typography.css)
and the reading page in
[`assets/css/extended/reading-panel.css`](../../assets/css/extended/reading-panel.css).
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
| Reading, headings and interface text | Atkinson Hyperlegible Next 400/500/700 |
| Wordmark | Titillium Web, unchanged (`logo_fontClass`, `.logo-wordmark`) |
| Body size | 18px phones, 20px from 768px, 21px from 1280px, line-height 1.6 |
| Line length | 68ch for text blocks in `.prose`; photos and maps full width |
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

## The reading page

Posts and trails sit on a contained page: a square-cornered sheet with a
4px brand-blue rule across the top (sky-800, sky-300 in dark mode), white on
a `gray-200` page color (`zinc-800` with a `zinc-700` edge on near-black
`zinc-950` in dark mode; the dark sheet has to be clearly lighter than the
page or it disappears). On phones the
sheet runs edge to edge. Text blocks directly inside `.prose` (paragraphs,
lists, headings, quotes) are capped at 68ch and centered; photos, maps,
tables and the trail's boxed sections keep the full width.

The sheet is found with `:has()` (the theme's article grid that holds
`.article-header`, and the trail's wrapper around `#trail-content-raw`), so no
template is forked. If Ryder changes `single.html`'s grid, check this still
matches. The page color applies site-wide.

Ben chose this (2026-11-29) on a preview over a white rounded sheet, a warm
cream sheet, and full-width text. Long lines were about 90 characters at 20px;
68ch is within the usual 45–75 range for comfortable reading.

## How the face was chosen

Ben compared sans and serif candidates in a specimen, then tried Atkinson
Hyperlegible Next and Source Sans 3 on a preview branch, each with matching or
Titillium headings. He chose Atkinson with matching headings (2026-11-28): it
was designed by the Braille Institute for low-vision readers and has the most
distinct letter shapes. Its slashed zero is expected, not a rendering bug.

## Rules for new templates

- No text under 12px; use `text-sm` for meta, not `text-xs`.
- Light grays no lighter than `neutral-600`; dark-mode grays no darker than
  `neutral-300`. Every light gray gets a `dark:` partner.
- Text on an always-dark surface (the listening hero) uses light grays in both
  modes.
