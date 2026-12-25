<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="src/assets/wordmark-light.svg">
    <img alt="Swift" src="src/assets/wordmark-dark.svg" width="320">
  </picture>
</h1>

<p align="center"><em>Athlete insights, no strings attached.</em></p>

<!-- The tagline was "Training insights, no strings attached." until body scans and a food diary joined the log. The reason and every place to restore it are in the comment above TAGLINE in web/src/site.ts. -->

<p align="center">
  <a href="https://github.com/ayovev/swift/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/ayovev/swift/actions/workflows/ci.yml/badge.svg"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6">
  <img alt="No backend" src="https://img.shields.io/badge/backend-none-brightgreen">
</p>

Swift turns a SugarWOD training-history CSV into a dashboard you can read in
a minute. It runs entirely in your browser: **[app.tryswift.io](https://app.tryswift.io)**,
or [open it with sample data](https://app.tryswift.io/?demo) to look around first.
There is no account to make and no server to send your file to.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/overview-dark.png">
  <img alt="Swift's Overview page: totals for days trained, the most recent PR, body weight and the Progress headline, then days trained and the cardio, weightlifting and gymnastics split for each of the last 12 months." src="docs/images/overview-light.png">
</picture>


## What it shows

- **Consistency.** Days trained month by month, and every workout in your log
  for any date range.
- **Lifts and benchmarks.** Every session of every lift and named benchmark,
  with the PRs SugarWOD recorded.
- **What your training is made of.** A breakdown across the ten CrossFit
  general physical skills (the GPP domains), the proportional mix of
  metabolic conditioning, weightlifting and gymnastics (M/W/G), and how often
  each movement shows up. Every tag names the words it matched on, so you can
  check the reasoning.
- **Is each lift moving?** A verdict for every lift and benchmark (Up, Down,
  Not tested since, No clear change), a headline across them, and the evidence
  behind each. Body weight, from an InBody export or weigh-ins you enter, is
  stated beside a verdict and never changes it.
- **Relative strength.** Each lift's heaviest logged load against your body
  weight on the day, and how much of a change came from the load and how much
  from body weight.
- **Nutrition beside training.** Add a MyFitnessPal export or a Cal AI report and see each day's
  calories, protein, carbohydrate and fat, protein per pound of body weight,
  and average intake beside the change in body weight over the same months.
  Swift shows them side by side and never says one caused the other.
- **A timeline.** Add the things you changed (a program, a cut) and the things
  that happened (an injury, a trip) and see them on one axis beside your
  verdicts, with a before and after for each thing you changed.
- **Reports.** Printable pages (progress, training mix, body and training,
  skills) that you save as a PDF from the browser.
- **Your data, kept your way.** Back up everything to a file (optionally
  encrypted with a passphrase), restore it in another browser, or send it
  straight to your phone by scanning a QR code.

It loads one athlete's file at a time. "Coach" is a framing, not a separate
product: a coach reads an athlete's export the same way, can add their gym's
logo, name and color to the app ([Branding](docs/branding.md)), and there are
no multi-athlete views or comparisons. Try it without a file using the
[sample data](https://app.tryswift.io/?demo).

<table>
  <tr>
    <td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/breakdown-dark.png">
  <img alt="The Strength page in the Training section: the share of all workouts that train strength, then all ten domains compared, each with its change from the first half of the workouts to the second." src="docs/images/breakdown-light.png">
</picture>

</td>
    <td width="50%">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/progress-dark.png">
  <img alt="The Progress page: a headline across all lifts and benchmarks, then a verdict and the evidence for each." src="docs/images/progress-light.png">
</picture>

</td>
  </tr>
  <tr>
    <td align="center"><sub>Training: one of ten GPP domains</sub></td>
    <td align="center"><sub>Progress: a verdict for each lift and benchmark</sub></td>
  </tr>
</table>

*Screenshots use the bundled sample data.*

## Privacy

Your files never leave your browser. There is no account and no server.

| | |
| --- | --- |
| **Stays in your browser** | Your workout log, InBody history, nutrition log (daily totals from MyFitnessPal or Cal AI), weigh-ins, timeline entries, and your view settings, cached in the browser's own IndexedDB so a reload doesn't need a re-upload. **Start over** in Settings deletes all of it. |
| **Can leave your browser** | Anonymous usage events (a view was opened, a file loaded, a button used) with fixed names and coarse ranges. You can turn them off in **Settings → Privacy**, and they start off in a browser that sends Do Not Track or Global Privacy Control. Off means the analytics library is never even loaded. Settings lists everything that can be sent. Connection setup for device sync touches a public STUN server. |
| **Never leaves your browser** | Workout text, movement names, notes, filenames, exact row counts, body-composition values, or any identifier for you. |

The full account, including how device sync works without a server, is in
[docs/privacy.md](docs/privacy.md).

### Check it yourself

You don't have to take that on trust. Swift is open source and the claim is
small enough to verify.

- **In your browser.** Open DevTools, go to the Network tab, and upload a file.
  The only requests are the app's own files and, if analytics is on, small usage
  events. None of them contain your data.
- **Against the exact code you're running.** Settings → Privacy names the commit
  the live app was built from and links to it, so you can read the source of the
  build in front of you, not only the latest version of this repository.
- **In the code.** There is no backend directory and no API layer. The three
  things that touch the network are the sample-file download in `src/App.tsx`
  (from our own origin), the analytics client in `src/lib/posthog.ts`, and the
  STUN lookup in `src/lib/sync/webrtcTransport.ts`.
- **In the headers.** `vercel.json` sets a Content-Security-Policy on the live
  site. Its `connect-src` allows requests only to the app's own origin and
  PostHog, so the page can't make a fetch or XHR call to anywhere else. (WebRTC
  device sync is separate: it connects browser to browser, and only the STUN
  lookup leaves for a public server.)
- **In the types.** `SwiftEvent` in `src/lib/posthog.ts` is the entire analytics
  surface, written as a narrow union rather than a free-form object, so adding
  free-form content to an event is a type error.
- **In the tests.** `tests/analytics.test.ts` rebuilds real workout titles from
  the sample export and fails if any of them shows up in an event payload.
  `tests/syncAnalytics.test.ts` does the same for sync.
- **On your own copy.** Fork it, leave `VITE_PUBLIC_POSTHOG_KEY` empty, and
  Swift sends no analytics at all. It builds to static files you can host
  anywhere.

## How we know it's right

A claim about privacy, contrast or classification is only as good as what
checks it. Each of these fails the build when the thing it guards breaks:

- **Privacy.** [`tests/analytics.test.ts`](tests/analytics.test.ts) and
  [`tests/syncAnalytics.test.ts`](tests/syncAnalytics.test.ts) rebuild real
  workout titles from the sample export and fail if any reaches an analytics
  payload. [`tests/securityHeaders.test.ts`](tests/securityHeaders.test.ts)
  fails if the Content-Security-Policy lets the page send data anywhere but the
  app's own origin and the analytics host, or load a script from anywhere else.
- **Classification.** The GPP tags are checked row by row against a golden
  fixture produced by an independent reference implementation
  ([`tests/buildDashboardData.parity.test.ts`](tests/buildDashboardData.parity.test.ts)).
  Every place Swift deliberately differs is listed in that test with its reason,
  so an unintended change fails instead of slipping through.
- **No hidden clock.** Verdicts take today's date as an input, never from the
  clock, and [`tests/asOfDate.test.ts`](tests/asOfDate.test.ts) replays the
  sample at past dates and fails if anything from the future leaks in.
- **Contrast.** [`tests/themeContrast.test.ts`](tests/themeContrast.test.ts)
  measures every accent color in light and dark mode against WCAG contrast
  ratios. A coach's own brand color is adjusted until it passes the same rules
  ([`tests/brand.test.ts`](tests/brand.test.ts)); a threshold is never lowered
  to make a color fit.
- **Documentation.** [`tests/docs.test.ts`](tests/docs.test.ts) fails if a
  document links to a file, heading or analytics event that doesn't exist.
- **Static analysis and types.** CodeQL scans `main` and every pull request, and
  the whole codebase is strict TypeScript, with no JavaScript source.

Some things a test environment can't see are checked by hand in a real browser
before they ship: accessibility (axe-core over every view and its states, in
light, dark and forced colors), two-device sync, and anything that needs layout.
[docs/testing.md](docs/testing.md) says what is covered and what isn't, including
that no screen reader pass has been done yet.

## Quick start

Requires Node 26 (`engines` in `package.json`; CI and Vercel use the same) and
npm. Use npm, not yarn or pnpm.

```sh
npm install
npm run dev
```

Other scripts:

```sh
npm run build      # tsc -b && vite build, output in dist/
npm run preview    # serve the production build locally
npm test           # vitest run
npm run test:watch # vitest in watch mode
npm run typecheck  # tsc -b --noEmit
```

No configuration is needed. Analytics is optional and does nothing without a
key; `.env.example` shows the one variable (`VITE_PUBLIC_POSTHOG_KEY`) if you
want to set it in a gitignored `.env`.


## Getting your data in

In SugarWOD, open Account Settings and choose **Export Workouts**. SugarWOD
emails you a CSV; drop it on Swift's upload area. Swift expects SugarWOD's own export columns
(`date`, `title`, `description`, `best_result_raw`, `best_result_display`,
`score_type`, `barbell_lift`, `rx_or_scaled`, `pr`) and says in plain language
which one is missing if a file doesn't fit.

An InBody scan-history export is a separate, optional upload. It unlocks the
body-composition view and adds body-weight context to the Insights views. You can
also enter weigh-ins by hand.

[docs/guide.md](docs/guide.md) covers the rest: replacing a file, backing up and
restoring (with optional passphrase encryption), syncing to a second device, and
how the Timeline works.

## Documentation

- [Using Swift](docs/guide.md): data in, backups, sync, the timeline
- [Privacy: the details](docs/privacy.md)
- [The Overview page](docs/overview.md)
- [Branding](docs/branding.md): a coach's logo, name and color
- [Architecture](docs/architecture.md): how the code is organized
- [How classification works](docs/classification.md): the GPP and M/W/G logic
- [Testing](docs/testing.md)
- [ADR 0001: a marketing site beside the app, in one repo](docs/decisions/0001-marketing-site-and-app-split.md); the site itself is in [web/](web/README.md)
- [The movement lexicon](docs/movement-lexicon.md), [cross-device sync](docs/sync.md), [backup](docs/backup.md) and [the bundle split](docs/bundle-split.md): developer references for those areas
- [Contributing](CONTRIBUTING.md) and [Security](SECURITY.md)

Stack: Vite, React, TypeScript, Tailwind CSS, shadcn/ui, Recharts, PapaParse,
dayjs, and the browser's native WebRTC and Web Crypto.

## Known limitations

The progress verdict and the body-weight noise band are tuned on the
bundled sample and one real export, so their thresholds are starting
points. They are all in `src/lib/analytics/insightConfig.ts`, each with a note on how it was
chosen. Check them against your own history before trusting a number.

Other things to know: RX and Scaled lifts are judged separately, and an entry on the timeline is
context only: it never changes a verdict.

## Deployment

Static SPA on Vercel. `vercel.json` is already configured: `npm run build`,
output in `dist`, with a catch-all rewrite to `index.html` and the security
headers. There is no backend to deploy or operate. If PostHog is wanted in
production, set `VITE_PUBLIC_POSTHOG_KEY` as a build-time environment variable;
without it the deployed app runs without analytics. Vercel also supplies the
commit that Settings shows; a build anywhere else says it has none.

The marketing site at [tryswift.io](https://tryswift.io) is a separate project
in [web/](web/README.md).

## License

[MIT](LICENSE). Fork it, read it, run your own copy.

Swift is an independent project and is not affiliated with or endorsed by
SugarWOD, InBody, MyFitnessPal, Cal AI or CrossFit.
