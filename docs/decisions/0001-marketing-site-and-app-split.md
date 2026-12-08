# ADR 0001: A marketing site beside the app, in one repo

Back to the [README](../../README.md).

- **Status:** Accepted. `web/` is scaffolded; the app has not moved to `app.` yet
- **Date:** 2026-11-30
- **Decides:** where a marketing site lives (domain and repository), and where the app moves to make room for it

## Context

Swift is close to all app. The in-app landing page (`src/components/landing/Landing.tsx`) has an upload area, the
sample-data button, the export guide and "How it works", and that is the whole public face of the product. The next
step is a pilot with a few gyms, and a coach or athlete should be able to see what Swift does, and decide it is worth
the trouble, before they work out how to export a SugarWOD CSV.

What is already true and shapes the choice:

- **The app is a single-page app with no router.** `vercel.json` rewrites every path to `index.html`, so every page
  serves the same empty shell until JavaScript runs. Search engines and link previews (the iMessage, Slack and Facebook
  group cards that gym owners actually share) read that shell, not the page.
- **The CSP is part of the privacy promise.** `connect-src` allows only our own origin and PostHog, so "your data never
  leaves the browser" is enforced by the browser, not just stated (hard constraint 1 in `CLAUDE.md`,
  `tests/securityHeaders.test.ts`). A marketing site will want things that policy rightly blocks: a hosted form for pilot
  sign-ups, perhaps a video embed, Open Graph images.
- **The upload screen is kept light on purpose** (`docs/bundle-split.md`, `tests/lazySplit.test.ts`). Marketing pages
  inside the SPA would work against that.
- **Everything the app keeps is tied to its origin.** IndexedDB (the workout log, InBody rows, weigh-ins, timeline
  entries, view preferences) and `localStorage` (theme, brand, chart view, analytics choice, audience) belong to
  `tryswift.io` today. Moving the app to another host starts it empty there.
- **The best marketing already exists.** Sample mode renders the full dashboard from the bundled export with no upload.
  The marketing site's main job is to get a visitor into it, then into their own export.

## Decision

### Domains: marketing at the apex, the app on `app.`

- `tryswift.io` (and `www.`, redirecting to it) serves the **marketing site**: static, pre-rendered HTML.
- `app.tryswift.io` serves the **app**, unchanged apart from its new host.

The subdomain is named for what it is, not for a tier. `pro.` or similar would imply a paid plan, and the business model
is undecided (see "Open questions").

Separate origins give each site its own CSP. The marketing site can allow a form host or an embed while the app's policy
stays exactly as strict as it is, and the claim "the app's origin does nothing but run the app" stays easy to audit.
The existing HSTS header already sets `includeSubDomains`, which covers `app.` without change.

### Repository: one repo, the marketing site in a `web/` folder, the app left at the root

The marketing site is a separate npm project in `web/`, with its own `package.json` and `package-lock.json`, built by a
static site generator (Astro is the working choice: static output, TypeScript throughout, so hard constraint 3 still
holds). It is deployed as a second Vercel project from the same repo, with `web` as its root directory. The app stays at
the repo root, where it is.

Why one repo rather than two:

- **One person, one product.** Both sites describe the same features, and a change to one often needs the other (a new
  view and its screenshot, a renamed control and the guide that names it). One repo means one branch, one review and one
  commit for both, and nothing to keep in step across repos.
- **Shared look without a package.** The marketing site can import the Tailwind tokens from `src/index.css` and the Swift
  mark by relative path, so both look like one product without publishing a design package.
- **Docs stay checked.** The marketing site's export guide and privacy policy are rewrites of `docs/guide.md` and
  `docs/privacy.md`. Next to them, the same review catches the two drifting apart.
- **Separate deploys are still separate.** Two Vercel projects with their own root directories, and an ignored-build
  step on each so a change to only one side does not redeploy the other.

Why the app stays at the root rather than moving to `app/`: every path in `CLAUDE.md`, `docs/`, the tests, the CI
workflow and `vercel.json` assumes it. Moving it would touch most of the repo for no change in behavior. If a third
package ever appears, a later move to a conventional layout (an `apps/` folder with npm workspaces) is a mechanical
change on its own branch.

Why not npm workspaces now: two independent projects with their own lockfiles keep the app's install, build and test
exactly as they are (`npm ci`, `npm run build`, `npm test` from the root, unchanged). Workspaces would change the root
`package.json`'s role and the lockfile for a benefit that only arrives with shared packages.

### Options considered and not chosen

| Option | Why not |
|---|---|
| **Marketing pages inside the SPA** (new routes on the current host) | Needs a router and pre-rendering to be readable by search engines and link previews; shares the app's CSP, so a sign-up form would loosen the app's policy; adds to the bundle the upload screen loads. |
| **Marketing at a path on one host** (`tryswift.io/app`) | Keeps one origin, so the CSP and storage are still shared; the SPA's catch-all rewrite and the marketing pages would fight over routing. |
| **Two repos** | Right when different people own the two sites, or when the marketing site moves to a hosted CMS. Neither is true now, and splitting later is easy (move `web/` out with its history). Starting split means keeping the brand, copy and screenshots in step by hand. |
| **Monorepo with the app moved to `app/`** | The clean layout, at the cost of rewriting every path the repo's docs and tests check. Not worth it for two packages. |

## Consequences

### The app's move to `app.` loses stored data unless it is carried over

IndexedDB and `localStorage` do not follow a change of host. To keep this cheap:

- **Move before the pilot**, while the only stored data is the owner's own.
- For anyone already using `tryswift.io`, the old host shows a one-time notice for a while, pointing to Backup in
  Settings and then Restore on `app.tryswift.io`. Backup and restore already carry every athlete dataset (`docs/backup.md`),
  so no new transfer code is needed. Preferences (theme, brand, chart view, analytics choice) do not move; they are
  per-device by design and quick to set again.
- The apex starts serving the marketing site only once the notice has been up long enough to be seen. Until then the
  marketing site can be previewed on its Vercel URL.

### Headers and tests

- `vercel.json` stays the app's. The marketing site gets its own headers in `web/`, with its own CSP, and its own test that
  pins it, in the same spirit as `tests/securityHeaders.test.ts`.
- The app's root test run does not collect anything under `web/` (Vitest only includes `tests/**`), and the root
  `tsconfig.json` references only the app and node configs, so the app's build and suite are unaffected. CI gains a
  second job that installs, builds and tests `web/` in that folder.

### Analytics on the marketing site

Hard constraint 2 is about workout data, which the marketing site never has, but the same stance applies: no cookies,
no session recording, no autocapture, and the same Do Not Track and Global Privacy Control handling. That keeps the site
free of a cookie banner, and keeps its privacy policy consistent with the app's.

### A demo link

The marketing site's main call to action opens the app straight into sample mode, through a query parameter that the app
reads once on load and that runs the same handler as "Or try it with sample data". Sample mode stores nothing, so the
link cannot leave data behind. This is the one app change the split needs besides its new host.

Built as `?demo` (`src/lib/demoLink.ts`). It is honored only when the browser has no stored workout log: over a stored
log the athlete's own dashboard opens, because sample mode's "Use your own" runs Start over without a confirmation and a
demo opened over real data would put a one-click wipe in reach. It skips the first visit's athlete-or-coach choice, which
is asked when the visitor leaves the sample for their own file.

## Scope of the first marketing site

For the pilot, and no more until the pilot says otherwise:

- **Home**: the value in one line, real screenshots from sample mode, the privacy sentence, and the demo link as the
  primary action.
- **For coaches and gyms**: the athlete sends a CSV, the coach makes a branded report (`docs/branding.md`, `docs/reports.md`).
- **Getting your export**: the SugarWOD steps with screenshots, and what an InBody file adds.
- **Privacy policy** and **Terms**: the policy is rewritten from `docs/privacy.md` and must cover PostHog and its opt-out.
- **Contact or pilot sign-up**: a `mailto:` link or a hosted form, allowed by the marketing site's CSP only.

Deferred: a blog, a features catalog (folded into Home until it outgrows it) and pricing (until the business model is
decided).

## Open questions

- **Business model.** With no backend and no accounts, the usual sign-in paywall does not fit. Candidates: free for
  athletes with the coach features (branding, reports) unlocked by an offline-checkable license key; a per-gym deployment;
  or free through the pilot and decided after it. The last is the default for now, and the reason the subdomain is not
  named for a tier.
- **Trademarks.** The app uses "SugarWOD" and "CrossFit", and quotes CrossFit's definitions of the GPP domains. Public
  marketing pages carry more risk than the tool does: they need a "not affiliated with" line and wording that does not
  imply endorsement, and a check with someone who knows trademark law before anything is sold.
- **Static site generator.** Settled: Astro, pinned to an exact version. It reads the app's `src/index.css` directly
  (the one wrinkle is resolving `tailwindcss` from the marketing site's own install, aliased in its Astro config), and
  at first computed the default accent with the app's palette code at build time. That was later dropped: the site went
  monotone (ink buttons, links and focus outline), so it loads no accent at all. It uses TypeScript 6, because
  `astro check` does not support 7 yet; the app stays on 7.
