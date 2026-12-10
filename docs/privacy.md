# Privacy: the details

The short version is in the [README](../README.md#privacy). This is the full account.

Nothing you upload leaves your browser.

Swift has no backend, no database and no accounts. The CSV is read through the
browser's File API, parsed, classified and aggregated entirely in the page you
have open. Nothing you upload is sent anywhere.

- **The local cache.** Uploaded rows (SugarWOD and, if you add them, InBody and
  MyFitnessPal or Cal AI), your weigh-ins and timeline entries, and your selected date range and grouping are
  kept in the browser's IndexedDB so closing the tab doesn't force a re-upload.
  It never leaves your browser. **Replace file** in Settings swaps in a fresh file
  for one dataset without touching anything else. **Start over** clears
  everything at once, so it asks you to confirm once real data is loaded (sample
  mode resets in one click, since nothing from the sample is ever stored).
  Clearing your browser's site data does the same, which is why Settings also has
  a file backup. Of a MyFitnessPal file or a Cal AI report only each day's calories, protein,
  carbohydrate and fat are kept; food and meal names, times, other nutrients and notes are
  discarded as the file is read, and so is everything on a Cal AI report's summary pages
  (name, birth date, height, weights). The report PDF is read in the browser by pdf.js; it is
  never uploaded, and no AI service sees it. **Remove** next to body composition, weigh-ins, the timeline or nutrition
  deletes just that dataset (after a confirmation); the workout log has no Remove,
  because the dashboard needs it, so **Start over** is how it goes. **Keep my
  data** asks the browser not to clear this storage when space runs low or, in
  Safari, after about a week without a visit.
- **Branding (coaches).** A gym logo, name and brand color are kept in the
  browser's localStorage on this device only. The logo is re-drawn in the browser
  so only its pixels are kept, with no embedded location or camera data. None of
  it is uploaded, synced, included in a backup or sent to analytics. **Start
  over** does not remove it; **Remove branding** in Settings does.
- **Device sync.** **Send to a device** and **Receive from a device** (Settings;
  the landing page offers **Sync from another device**) connect two browsers
  directly over WebRTC, with a QR code standing in for a signaling server. Nothing
  passes through a server Swift controls. Only connection setup, never your
  workout data, briefly touches a public STUN server, the same as a peer-to-peer
  video call. The workout log, body composition history, weigh-ins, timeline
  entries and nutrition log come across; accent, light or dark mode, grouping and date range stay
  on each device. If the receiving device already has data you confirm once before
  anything is replaced. A sync is all or nothing, and if any part of what arrives
  is unusable nothing is applied. Both devices need the current version.
- **Analytics.** You can turn this off in Settings → Privacy, per browser. A
  browser that sends Do Not Track or Global Privacy Control starts with it off
  unless you turn it on there. Off means nothing is sent and the analytics
  library is never loaded. When a PostHog key is configured and it is on, Swift sends anonymous
  usage events: page opened, upload attempted, succeeded or failed, sample data
  used (from its button or from a link), sync attempted, succeeded or failed, tab viewed, a few named interactions
  (a backup downloaded or restored, branding saved, a dataset removed), theme, date range and
  grouping changed. The payloads carry only fixed strings and coarse buckets,
  never workout text, filenames, row counts or any identifier. `SwiftEvent` in
  `src/lib/posthog.ts` types the whole surface narrowly, and
  `tests/analytics.test.ts` and `tests/syncAnalytics.test.ts` assert it.
- **Which code is running.** Settings → Privacy names the commit the live app was
  built from and links to it on GitHub, so everything above can be checked against
  the source of the build you are using. Following the link is an ordinary visit to
  GitHub; nothing is sent from the app. A copy built anywhere but the live site's
  deploy says it records no commit.
