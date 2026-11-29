+++
title = 'A Night of Site Work: New Type, a Reading Page, and 116 MB Out of Git'
date = 2026-11-29T06:30:00-08:00
draft = true
summary = "Eighteen pull requests merged between 7:30 in the evening and 6:20 the next morning. New body type, a contained reading page, a stack of SEO repairs, and 1,521 generated images moved out of the repository."
description = "Eighteen pull requests in one night: Atkinson Hyperlegible Next, a 68-character reading page, schema and description fixes, and 1,521 OG cards moved to a free Worker."
homeFeatureIcon = "fa-solid fa-code-branch"
tags = [
  "hugo",
  "ryder-theme",
  "typography",
  "accessibility",
  "seo",
  "cloudflare",
  "web-development"
]
+++

Between 7:34 on Saturday evening and 6:18 on Sunday morning, eighteen pull requests landed on this site. That is not a normal night, and it is not a brag about velocity — most of them were repairs to things I had been looking at for months without fixing. They fall into four piles: how the text reads, what search engines see, what the repository carries, and what I deleted.

<!--more-->

## The type

Body text was Titillium Web 400 at 16–18px in gray-700. On my own screen it read thin and faint, and some of the meta text was 10–11px in neutral-400 on white — about a 2.5:1 contrast ratio, which is a fail in any reading of WCAG.

Reading text is now **Atkinson Hyperlegible Next**, the typeface the Braille Institute commissioned specifically to keep letterforms distinguishable for low-vision readers. It is 18px on phones, 20px from 768px, and 21px from 1280px, at a 1.6 line height in `#1f2937`. The wordmark keeps Titillium Web, because the wordmark is a logo and not something you read.

The fonts are served from this origin rather than from Google's, which removes a third-party connection from every page load. Nothing on the site is under 12px any more.

## The reading page

A post used to be text running the full width of the browser. Now it sits on a contained sheet — square corners, a 4px brand-blue rule across the top, white on a gray page in light mode and `zinc-800` on near-black in dark. On a phone it runs edge to edge, because there is no room for the margin to mean anything.

Inside that sheet, text blocks are capped at 68 characters. At the new 20px body size a full-width line was running about 90 characters, which is past the point where your eye starts losing the return.

Two things about this are worth recording because they cost me time:

**The measure has to be one width for every block.** I first capped the text at `68ch`. The `ch` unit measures in each element's own font size, so an `h2` got a 1,210px cap while a paragraph next to it got 793px. Each block centered on its own width, which made the headings look left-aligned against centered body copy. The cap is now computed from the body size, so a heading and the paragraph under it start at the same pixel.

**The dark sheet was invisible for a day.** Tailwind's `dark:bg-neutral-900` on `body` compiles to a selector with two classes, which beats the `:root body` rule that was setting the page color. The page and the sheet ended up 1.01:1 apart — identical, to the eye — so all you could see was the blue rule floating on nothing.

The whole thing is one stylesheet that finds the theme's article grid with `:has()`. No theme templates are forked, which matters because this site's theme is a submodule I also maintain.

## What search engines see

The SEO work was unglamorous and overdue.

**53 pages had no description.** Hugo falls back to the page summary, so their search results and social cards were showing image captions ("Lemon Chia Granola Final"), alert labels, and in a few cases 600 characters of raw body text with the newlines still in it. Each of the 53 now has a written sentence of 126–160 characters. The worst offenders were pages with real traffic: the XSLT RSS post at 378 impressions over 90 days, a beet smoothie at 252 impressions and position 6.6 with no clicks at all.

**Almost everything claimed to be a blog post.** The structured data said `BlogPosting` on 2,043 pages — tag listings, genre pages, weekly listening logs, the lot. After a theme bump that is 69 `BlogPosting`, 881 `CollectionPage` and 1,093 `WebPage`. Pages where the social description disagreed with the meta description went from 856 to 1.

**The hiking tree is gone.** A legacy hub that predated `/trails/` was still collecting impressions and sending people to half-maintained pages. It is 301'd to `/trails/`, four trails moved over with GPX tracks and real descriptions, and `/trails/` is now grouped by area. Two trail URLs with misspelled slugs — `wisdon-tree` and `mount-dissapointment` — were corrected, with redirects, because both had search impressions.

That consolidation is written up as an experiment with a baseline, guardrail pages, and a documented threshold for calling it off. The honest version is that the volume is small and I will not know anything for 90 days.

## Genre pages that stopped disappearing

The `/musical-genres/` pages are generated from what Spotify says about the artists I listen to, and Spotify quietly re-tags artists. E-40 went from `cali rap` and `west coast rap` to `west coast hip hop` and `g-funk`. The aggregator rebuilt from the new tags, so the moment no artist carried a genre, its page 404'd. Forty genres had vanished that way, including one with 142 search impressions over 180 days.

There is now an append-only history file mapping every artist to every genre it has ever carried, seeded from every committed version of the data going back through the repository's history. A genre page, once published, stays published. A test fails the build if any genre in the history has no page.

## 116 MB out of the repository

This site generates a social card image for every page. That had grown to 1,606 committed JPEGs at 126 MB, and 1,521 of them were listening and genre cards that went stale every single week when the Spotify sync ran.

Those now live on a second Cloudflare Worker — static assets only, no script, `noindex` on every path, on the free plan at no cost — and the site build downloads them at build time. The card URLs did not change. If the Worker is unreachable, the build logs one warning and falls back to the default card; I tested that against an unresolvable host and a refused connection before merging.

The build guard I am most pleased with: the deploy script refuses to publish a card set that would delete any card currently live.

## Subtraction

I removed the affiliate product catalog — seven product pages, a department-store category, and a link-builder form. Over 90 days each product page had two or three impressions and no clicks. They are 404s rather than redirects, on purpose: there is no equivalent page, and pointing a life jacket at `/projects/` is a soft 404 with extra steps. That reasoning is now written down so nobody helpfully adds redirects later.

## Accessibility

Two template-level Lighthouse failures fixed: a weekly label at 3.3:1 on the cream card moved to 6.8:1, and footer group headings went from `h4` to `h2` so they stop skipping a level. On a local build the homepage went from 91 to 96 and a post from 94 to 96. The two remaining flags were theme bugs; those came in with the next theme release, along with on-demand map loading and a framing policy.

## What I would watch

The trails redirects are the only change here with a real downside case, and it is measured on two guardrail pages over eight weeks. Everything else is either additive or a straightforward repair. The thing I am least sure about is the 68-character measure — it is correct by the typographic rule of thumb, and it may still read as too narrow on a desktop monitor. That one I will know by living with it.
