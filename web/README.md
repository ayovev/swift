# Swift's marketing site

The static pages at tryswift.io: what Swift does, pages for athletes and coaches, how to get an export,
pricing, an FAQ, how data is handled, about, privacy, terms and contact.
The app itself lives at the repo root. Why the two are split, and why they share a repo, is in
[ADR 0001](../docs/decisions/0001-marketing-site-and-app-split.md).

## Commands

Run from this folder. npm only.

```
npm install
npm run dev         # astro dev server
npm run build       # static build into dist/
npm test            # builds, then checks the built pages and the CSP
npm run typecheck   # astro check
```

## How it fits with the app

- **Its own project.** Its own `package.json` and lockfile, deployed as a second Vercel project with `web` as its root
  directory. The app's install, build and tests at the repo root don't see it.
- **The app's look, not a copy of it.** `src/styles/global.css` imports the app's `src/index.css` (tokens, dark mode,
  base layer). The site is monotone: filled buttons, links and the keyboard focus outline are ink (`--foreground`),
  never the accent, so it loads no accent stylesheet. The wordmark, favicons and screenshots are read from the app's folders and the README's `docs/images`. Change them there.
- **Static, with its own CSP.** Every page is pre-rendered HTML. `vercel.json` here allows scripts, styles, images and
  connections from this origin only, plus one inline script (the dark-mode switch in `src/themeScript.ts`) by hash.
  `tests/headers.test.ts` fails if that script changes without the hash. A form host or an embed is added here, never to
  the app's policy.
- **Where the app is.** `PUBLIC_APP_URL` (defaults to `https://app.tryswift.io`). Until the app moves there, set it to
  `https://tryswift.io` on the Vercel project.
- **The wordmark in the page source is generated.** `src/wordmarkTrace.ts` is traced from the app's wordmark by
  `scripts/traceWordmark.ts` (run `node scripts/traceWordmark.ts` here; it uses the Playwright already on the machine).
  Run it again after the wordmark changes, rather than editing the trace by hand.
- **TypeScript 6, not 7.** `astro check` doesn't support TypeScript 7 yet. The app at the root stays on 7.

## Before tryswift.io serves this site

- Privacy and Terms are drafts (see the comment at the top of each page); have them reviewed.
- About holds placeholder copy, in blocks marked `data-draft`. Write them, or drop the block, until
  `grep -r data-draft src/pages` finds nothing.
- The app moves to `app.tryswift.io` first, as the ADR describes.
