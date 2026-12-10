# Using Swift

The full walkthrough for getting data in, keeping it, and moving it. Back to the [README](../README.md).

**Your own export.** In SugarWOD, open Account Settings and choose **Export
Workouts**. SugarWOD emails you a CSV; drop it on Swift's upload area or pick it with the file
picker. Swift expects SugarWOD's own export columns (`date`, `title`,
`description`, `best_result_raw`, `best_result_display`, `score_type`,
`barbell_lift`, `rx_or_scaled`, `pr`). If a file is missing columns, is empty,
isn't a CSV or has no readable dates, you get a plain-language message saying
which, not a parser error.

**Sample data.** The landing page has an "Or try it with sample data" option that
loads a bundled export and renders the full dashboard with no upload. A one-line
strip, "Sample data · Use your own", stays at the top the whole time so it is
never mistaken for your results; **Use your own** returns to the upload screen.
A link to the app ending in `?demo` (the website's "See it with sample data")
opens the sample straight away, unless this browser already holds your own log,
in which case your dashboard opens as usual.

**Body composition, optionally.** An InBody scan-history export is a separate,
optional upload with its own view under **Body**. It expects InBody's own
columns; only `date` and `Weight(lb)` are required, so a slimmer export works.
It adds body-weight context to the Insights views. You can also enter weigh-ins
by hand on the Body composition page (pounds only, one per day, with an optional note);
on a day with both, the scan is used.

**Insights.** **Progress** gives each lift and named benchmark a verdict (Up,
Down, Not tested since or No clear change) from its recent sessions, with a
headline across them and a chart behind each row. RX and Scaled are judged
separately. **Timeline** is where you add what you changed (a program, a cut) and
what happened (an injury, a trip): each entry has a kind, an area (Training,
Nutrition, Health, Travel or Other), a start date and an end date or Ongoing.
Entries sit on one axis above the verdicts. For something you changed, Swift
also shows how your lifts and benchmarks compared during it against just before
it. An entry is context: it never changes a verdict, and Swift never says it
caused one. **Relative strength** divides the heaviest load you logged for each
RX lift by your body weight on the day you lifted it. It uses the logged load,
not an estimated 1RM, and it needs an InBody file or a weigh-in. A lift logged
far from any reading still counts, with the nearest reading and a mark that the
ratio is approximate. Under each lift it shows the ratio from your first quarter to the latest, for
example 0.83× to 1.22×, and one bar, with zero always in the middle, splitting that rise of 0.39× into what a
heavier load raised the ratio by and what a lower body weight raised it by ("Heavier load raised the ratio
0.31×, lighter body weight raised the ratio 0.08×"; they add up to the rise, and a heavier
body weight lowers it), beside the plain load and body weight, as numbers
and never as a reason. **Protein** and **Intake and weight** need a MyFitnessPal
export or a Cal AI report. Protein divides each counted day's protein by your body weight that day,
as grams per pound. Intake and weight shows your average logged day beside the
change in body weight from the first reading to the last, month by month (week
by week for three months or less), on the same calendar and with no sentence
joining them. Both take their own period, the last six months unless you choose
another. A day that looks only partly logged, or implausibly large against your
own median day, is left out of every average and listed on the Nutrition page.

**Finding your way around.** The header has six sections. **Overview** is where
things stand now, from your whole history: days trained, your most recent PR,
body weight and the Progress headline, each opening its own section. **Training**
holds your workout list, Lifts (every lift, benchmark and PR), the ten GPP
domains, the three modalities and a Movements view, where you can pick one
movement or a whole family, such as every kind of clean, and narrow it to
dumbbell, kettlebell or barbell when your workouts say which. **Nutrition** is
your food diary (from MyFitnessPal or Cal AI), day by day. **Body** is body composition. **Insights** is
Progress, Timeline, Relative strength, Protein and Intake and weight. **Reports**
are printable pages. The date range and grouping
sit under each page's title as a sentence you can click: "Showing all time,
grouped by month". The dates the range covers are listed beneath it. To see the workouts behind a chart point, click or tap it, or
focus the chart and use the arrow keys and Enter. On a domain, modality or
Movements chart the list below narrows to that month, week or quarter; on
Overview's months or a lift's dots you get a link to those workouts. You can also
drag across a chart to set the date range. Every chart has a table version: the
**Table** switch in a chart's header flips them all. Replacing a file, syncing,
backup, accent color, dark mode and Start over are all in **Settings**, the
page behind the button at the top right. **Back** returns you to where you were.

**Updating your data.** A fresher export doesn't need a fresh start. In
**Settings**, **Replace file** next to your workout log swaps in a new SugarWOD
CSV, and the one next to body composition does the same for InBody (also on the
Body composition page). Each replaces only that dataset. When the stored log is more
than 30 days old, Overview and the Insights views show a quiet line offering the
same action, and the Body composition page does the same once your InBody file is more
than 90 days old (scans come less often than workouts). **Remind me later** hides
each for a while. Only an athlete sees these lines; a coach never does. **Remove** deletes just one dataset (InBody, weigh-ins, the nutrition log or the
timeline) after a confirmation; the workout log has no Remove, so **Start over**
is how it goes. **Keep my data** asks your browser not to clear what is stored,
which matters most in Safari.

**Privacy.** **Settings → Privacy** turns anonymous usage statistics off for this
browser, and lists everything Swift can send. A browser that asks sites not to
track it starts with them off.

**Backing up.** Clearing your browser's site data, or moving to a new computer,
would lose what is stored here, including timeline entries and weigh-ins, which
exist nowhere else. **Settings → Backup → Download** saves one file with your
workout log, body composition history, weigh-ins and timeline entries (not
accent, mode, grouping, date range or branding). **Restore**, in Settings and on
the landing page for a fresh browser (or by dropping the file on the upload
area), replaces each dataset the file contains after you confirm, and restores
nothing if any part of the file is unusable. By default the file is plaintext and
holds your full training and body composition history, so keep it somewhere
private. To protect it, tick **Protect with a passphrase** (at least 8
characters, entered twice): the file is encrypted in your browser with AES-256-GCM
and Restore asks for the passphrase. Swift can't recover a forgotten passphrase,
since there is no account and no server, so a password manager is a good home for
it. An encrypted file still shows its export time and rough size, nothing about
what is inside.

**Syncing from another device.** The landing page's **Sync from another device**
(and, once you have your own data loaded, **Send to a device** and **Receive from
a device** in Settings) walks you through a two-QR pairing: the device with your
data shows a code, the other scans it and shows a code back, and once that is
scanned too your data transfers directly between the two browsers. It is all or
nothing, with one confirmation if anything would be replaced. See
[Privacy](privacy.md) for how that stays server-free.

## Branding

A coach can add their gym's logo, name and brand color: **Settings → Branding**,
shown while the role is set to Coach (change it under **Role**). The logo appears
beside the Swift mark in the header and on the landing page; Swift's own mark is
always there too. The color becomes the accent, adjusted automatically if it
would be hard to read in either mode, and the form says when it did that. The
logo can be a PNG, JPEG or WebP up to 5 MB; SVG isn't accepted. A logo that would
disappear against the page (white on light, black on dark) sits on a small plate.
When you add a logo, Swift offers up to three of the colors in it under the color
field; pick one to use it, or choose your own. It never changes your color by itself,
and a black and white logo has none to offer.
Branding stays on this device: it isn't uploaded, synced or included in a backup,
and **Start over** doesn't remove it, so a coach moving between athletes keeps it.
**Remove branding** clears it. Athletes don't see a coach's branding; it shows
only on the coach's own device.
