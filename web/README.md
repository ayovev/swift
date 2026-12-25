# Swift's marketing site

The static pages at tryswift.io: what Swift does, pages for athletes and coaches, how to get an export,
pricing, an FAQ, how data is handled, about, the brand assets, privacy, terms and contact.
The app itself lives at the repo root. Why the two are split, and why they share a repo, is in
[ADR 0001](../docs/decisions/0001-marketing-site-and-app-split.md).

## Commands

Run from this folder. npm only.

```
npm install
npm run dev             # astro dev server
npm run build           # static build into dist/
npm test                # builds, then checks the built pages and the CSP
npm run typecheck       # astro check
npm run render:og       # re-render the link-preview image (src/assets/og-image.png)
npm run render:readme   # re-render the repo README's header (docs/images/header-*.png)
npm run trace:wordmark  # re-trace the wordmark in each page's HTML source (src/wordmarkTrace.ts)
```

## How it fits with the app

- **Its own project.** Its own `package.json` and lockfile, deployed as a second Vercel project with `web` as its root
  directory. The app's install, build and tests at the repo root don't see it.
- **The app's look, not a copy of it.** `src/styles/global.css` imports the app's `src/index.css` (tokens, dark mode,
  base layer). The site is monotone: filled buttons, links and the keyboard focus outline are ink (`--foreground`),
  never the accent, so it loads no accent stylesheet. The Brand page shows color only as its subject: the LED red
  swatch and the "Don't" examples (a blue point, a busy background) are meant to be there, and its links are ink like every other page's. The wordmark, favicons and screenshots are read from the app's
  folders and the README's `docs/images`. Change them there. Its own images are the printed Progress report on
  For coaches (`src/assets/report-progress.png`) and Intake and weight on For athletes (`src/assets/intake-weight-light.png` and
  `-dark.png`), because the README has neither.
- **Every page is built like Home.** A heading, at most one screenshot (For athletes has a second, in "Beside your training",
  where two charts on the same months are the point), then statements set large with one line under
  each (`src/components/Statements.astro`), numbered steps the same way (`src/components/Steps.astro`), short sections
  side by side, and at most one link where there is more to read. The detail lives on the FAQ and the Trust page, not on
  the audience pages. Privacy and Terms are the exception: they are read in full.
- **Static, with its own CSP.** Every page is pre-rendered HTML. `vercel.json` here allows scripts, styles, images and
  connections from this origin only, plus one inline script (the dark-mode switch in `src/themeScript.ts`) by hash.
  `tests/headers.test.ts` fails if that script changes without the hash. A form host or an embed is added here, never to
  the app's policy.
- **Where the app is.** `PUBLIC_APP_URL` (defaults to `https://app.tryswift.io`). Until the app moves there, set it to
  `https://tryswift.io` on the Vercel project.
- **The wordmark in the page source is generated.** `src/wordmarkTrace.ts` is traced from the app's wordmark by
  `scripts/traceWordmark.ts` (run `npm run trace:wordmark` here; it uses the Playwright already on the machine).
  Run it again after the wordmark changes, rather than editing the trace by hand.
- **Re-shooting the screenshots.** Take them from a production build of the app (`npm run build`, then
  `npx vite preview` at the repo root) in sample mode (`?demo`) at 1280 by 1040, with the browser clock pinned to the
  last day of a month. The sample extends itself to "today", so the clock sets every date in the pictures, and on any
  other day Overview's current month is a short hatched bar that reads like the athlete stopped training. Shoot the
  report on the same day: coach role, gym name "Sample Gym", period Last year, the top of the sheet at 16:10. Intake and weight is shot at 2x
  in a 1280 by 1600 window, in light and dark, with the Insights tab open and the default Last 6 months, clipped from the gap
  above the Intake card to the foot of the Month by month card, with no scrolling (the page is shorter than the window, so a
  scroll would clamp and shift the cut). Then check
  the home page's phone crop of Overview (the comment above it in `src/pages/index.astro` gives the region), and render
  the link-preview image again (`npm run render:og`) only if the figures in its dark band (`FIGURES` in `scripts/renderOgImage.ts`) no longer match what the app shows for the sample.
- **TypeScript 6, not 7.** `astro check` doesn't support TypeScript 7 yet. The app at the root stays on 7.

## Before tryswift.io serves this site

- Privacy and Terms are drafts (see the comment at the top of each page); have them reviewed.
- Any placeholder copy goes in a block marked `data-draft`; `grep -r data-draft src/pages` must find nothing. About's
  story and who-makes-it sections were dropped rather than shipped as drafts (see the comment at the top of the page).
- The app moves to `app.tryswift.io` first, as the ADR describes.
