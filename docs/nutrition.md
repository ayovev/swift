# PRD: Nutrition

Status: v0.3. Steps 1 to 3 are built: the file, the daily totals and where they are stored; the Nutrition section; and the two Insights views. "Build status" says which requirements are met.

## Summary

An athlete who logs food in MyFitnessPal can add its export to Swift. Swift keeps one row per day (calories, protein, carbohydrate and fat) and shows it in a Nutrition section of its own, as a record. Two Insights views put it beside the data Swift already has: **Protein** (grams per pound of body weight over time) and **Intake and weight** (average intake per period beside the change in body weight over the same periods).

Nutrition is shown *beside* training and body composition, never as their cause. That is the rule the rest of the app already keeps (the Body and training report, Relative strength), and the data makes it necessary here: a food diary is incomplete, the days missing from it are not random, and logged intake tends to run under real intake.

## Problem and goals

Athletes ask two questions Swift cannot answer today: "Am I eating enough protein for how I train?" and "Does what I eat explain my weight trend?". The first can be shown directly. The second cannot be answered honestly from this data (see "What the data can support"), so Swift shows intake and weight on the same periods and lets the athlete look.

**Goals**

1. An athlete adds a MyFitnessPal export in the same way as an InBody file, and it is read, stored and carried exactly like the other datasets (sync, backup, Remove, Start over).
2. Every number about intake says how many days it rests on, and which days were left out and why.
3. Protein is stated per pound of body weight, using the pooled body-weight series the Insights views already use.
4. Intake and weight are shown on the same periods without a sentence relating them.
5. Hard constraints 1 and 2 are unchanged: the file never leaves the browser, and analytics stay closed-vocabulary.

**Non-goals**

- Coach-facing reports. Athletes only for now; a report can come later through the existing Reports section.
- Targets, standards or grades (see "Future improvements" for an athlete-set protein target).
- Estimated energy expenditure (TDEE) or any model of why weight changed.
- Micronutrients, meal timing and food items.

## The MyFitnessPal export

Measured on one real export (another athlete's, used to learn the format and not committed to this repository).

- **One CSV**, named like `Nutrition-Summary-<from>-to-<to>.csv`. The dates in the name are the window the athlete chose when exporting, not the data's own span.
- **21 fixed columns**: `Date`, `Meal`, `Time`, `Calories`, `Fat (g)`, `Saturated Fat`, `Polyunsaturated Fat`, `Monounsaturated Fat`, `Trans Fat`, `Cholesterol`, `Sodium (mg)`, `Potassium`, `Carbohydrates (g)`, `Fiber`, `Sugar`, `Protein (g)`, `Vitamin A`, `Vitamin C`, `Calcium`, `Iron`, `Note`.
- **One row per meal slot per logging session**, not per food. Several rows can share a date and a meal, so the day is the unit. There are no food names.
- **Dates** are `YYYY-MM-DD`; rows are in date order.
- **Meal names are the athlete's own** (this one has a "Pre-Workout" slot), so nothing may assume Breakfast, Lunch and Dinner.
- **Time is when the entry was logged, not when it was eaten** ("Breakfast, 7:25 PM"), and is often blank. It is not read.
- **Note** is free text. It was empty in the export measured, but it is never read, stored or shown.
- **Units.** Calories carry no unit in the header. In the export measured they are kilocalories: calories match 4 kcal per gram of protein and carbohydrate and 9 per gram of fat to within a few percent. An athlete who set MyFitnessPal to kilojoules would export kilojoules; that file has not been seen. The vitamin and mineral columns are probably percent of daily value. Only calories and the three macros are read.

**Patterns in the export measured**, which the rules below and the synthetic sample both have to handle:

- About half the days in its span were logged, with gaps of up to two and a half months.
- Weekends were logged less often than weekdays.
- A few days hold one meal only, far below a normal day.
- The first few days of the log are several times a normal day (the athlete learning portion sizes, probably). They would dominate any average.

## The Cal AI report

Cal AI exports a PDF report, not a CSV. Measured on one real report (another person's, used to learn the format and not committed to this repository; `tests/fixtures/cal-ai-report-synthetic.pdf` is an invented report in the same layout, made by `scripts/generate-cal-ai-fixture.ts`).

- **A real text layer.** Cal AI prints the report from a web page, so every number is text and pdf.js reads it in the browser. No AI step and no upload: an athlete adds the PDF the way they add a CSV.
- **Summary pages first**: the person's name, birth date, gender, height and weights, a weight history, and weekly sums over irregular spans. None of it is read.
- **Then a block per logged day**: the date on its own line ("May 8, 2025"), a header row (Foods, Calories, Protein, Carbs, Fat, Fiber, Sugar, Sodium, Time), one row per food, and a closing line ("TOTAL Calories eaten: N Calories burned: N Net (eaten-burned): N"). A day can run onto the next page, where the header row repeats; a long food name wraps onto lines of its own.
- **Every day checks itself.** In the report measured the food rows add up exactly to calories eaten on every day, and the macros account for the calories (4/4/9) to within one percent. Swift refuses the whole file if any day's rows do not add up, because a row it failed to read would otherwise be a quietly wrong day.
- **Calories eaten is the day's figure.** Burned and net are not read (no expenditure, as for MyFitnessPal).
- **Only the four totals are kept.** Food names, times, fiber, sugar and sodium are discarded on read, as MyFitnessPal's extra columns are. The days are the same `NutritionDay` either file gives, so every rule and view below applies unchanged.
- **One report seen**, in English, with US dates, grams and calories. A report laid out otherwise is refused with a plain sentence, never guessed at. A kilojoule report would be converted by the same check as the CSV.
- **pdf.js is the largest download in the app** and is fetched only when a PDF is picked; its worker is served from our own origin, which the CSP already allows.

## What the data can support

| Question | What Swift shows | What it does not claim |
| --- | --- | --- |
| How much was logged? | Days logged, days counted and days left out (with the reason), per period | That an unlogged day was a day without food |
| What was eaten? | Average calories, protein, carbohydrate and fat per counted day | Exact intake: a diary undercounts |
| Enough protein? | Protein in grams per pound of body weight, over time | A target, or that more is better |
| Does intake explain weight? | Average intake per period beside the weight change over that period, with the existing noise band | Expenditure, a surplus or deficit, or a cause |

**Training days against rest days is deliberately not shown.** Rest days fall disproportionately on the weekends that are logged least, so the comparison would partly measure which days were logged.

## Requirements

**The file (step 1)**

- N1. The parser accepts the Nutrition Summary CSV and rejects any other file with a plain sentence, through the same `CsvErrorCategory` vocabulary as the other uploads. It needs `Date`, `Calories`, `Fat (g)`, `Carbohydrates (g)` and `Protein (g)`; the other columns may be absent.
- N2. It totals rows by date into one row per day (calories, protein, carbohydrate, fat) and keeps nothing else: no meal names, times, other nutrients or notes.
- N3. A row with an unreadable date or number is dropped, as the other parsers drop unreadable rows; a file with no usable row is rejected.
- N4. A file whose calories are kilojoules (the median ratio of calories to the energy in its macros is near 4.184) is converted to kilocalories on read.

**Which days count (step 1)**

- N5. A day is *partly logged* when its calories are under a share of the athlete's own median logged day, and *implausible* when they are over a multiple of it. Both are left out of every average and are listed, never hidden. The thresholds are constants in `insightConfig.ts`.
- N6. The rules are applied when the data is read, not when it is stored, so a change to a threshold needs no new upload.

**Storage and movement (step 1)**

- N7. The daily totals are stored in IndexedDB under their own key, only for an upload (never in sample mode), removed by Settings' Remove and by Start over.
- N8. They travel in sync and backup as the `nutrition` dataset, validated all or nothing. An older build rejects a sync manifest naming it, so both devices need the current build.
- N9. Settings' "Your data" lists the dataset with Add or Replace file and Remove.

**The Nutrition section (step 2)**

- N10. A section of its own between Training and Body, with one view to start: days logged and left out, and daily calories and macros over the selected date range and grouping, with the chart and table switch.
- N11. The section relates intake to nothing else.
- N12. With no file, the view says what the file is and how to export it, with an upload control.

**Insights (step 3)**

- N13. Protein: grams per pound of body weight per counted day, over time, from the pooled body-weight series. Without a body weight it says what it needs, as Relative strength does.
- N14. Intake and weight: per period, average intake over counted days and the number of counted days, beside the weight change with the noise band's "within normal variation". No sentence relates them, and the view's title names no question.
- N15. These views take a period from the shared date presets, since full history as of today is not a useful window for intake.

**Throughout**

- N16. Analytics carry no food, calorie, macro or count. Removing the dataset is the existing `dataset_removed` event; nothing new is sent in step 1.
- N17. The parser, rules and views are loaded only when needed, never by the upload screen.

## Decisions

- **Beside, not because.** Nothing states or implies that intake caused a change in weight, body composition or performance.
- **Daily totals only.** Every other column is discarded on read. A future view needing fiber, for example, would need the athlete to upload the file again; that is accepted.
- **Thresholds are relative to the athlete.** A fixed calorie cut-off would misjudge a small athlete or a large one; the athlete's own median does not.
- **Athletes only for now.** Coaches can be added through Reports later.
- **No protein target**, built in or set by the athlete, in the first version.

## Future improvements

- **An athlete-set protein target.** The athlete enters their own grams per pound, and the Protein view shows days at or above it. It would be a preference the athlete chose, never a standard Swift supplies. Undecided: whether it is a per-device preference (like the theme) or athlete data that syncs and backs up.
- **A stale-file nudge**, like the InBody file's, once it is known how often athletes re-export.
- **A Nutrition report** for coaches.
- **Overview**: a line or a panel, once the views have been used.

## Build status

- Step 1: built. N1 to N9 and N16. The parser, the day rules, storage, sync, backup, Remove, Start over and the Settings row with Add or Replace file. The thresholds are checked on one athlete's export only. A kilojoule export has not been seen, so N4 rests on the arithmetic alone.
- Step 2: built. N10 to N12. The view (`src/components/dashboard/NutritionTab.tsx`, from `buildNutritionData`) shows the file's facts, the average counted day, days logged and counted per bucket, the four daily averages per bucket as charts or a table, and the days left out with their reason. Days are judged against the whole history, so a date range never changes which days count. A point resting on fewer than `NUTRITION_THIN_BUCKET_DAYS` (3) counted days is a hollow dot apart from the line, with a key under the chart, as the share charts draw a bucket of few workouts; the bar is never more than the days the bucket holds inside the chosen range (`thinNutritionBucket`), so daily grouping is never thin. Each point's tooltip says how many counted days it rests on. The section row now scrolls sideways under 640px, since six sections do not fit at phone width.
- Step 3: built. N13 to N15. Protein and Intake and weight are `src/components/dashboard/NutritionInsightsTab.tsx`, from `src/lib/analytics/insights/nutritionInsights.ts`. Each takes its own period from the app's presets, the last six months by default, grouped by week for three months or less and by month otherwise. Protein divides each counted day's protein by body weight that day through Relative strength's ladder, and marks a day whose weight comes from a distant reading as approximate. Intake and weight draws calories and body weight as two charts on one x axis, not one chart with two y axes, and states the weight change as first reading to last inside each period, with the noise band. Neither view relates the two in a sentence.
- Cal AI: built. The nutrition picker takes a MyFitnessPal CSV or a Cal AI PDF, told apart by the file's first bytes (`src/lib/nutrition/readNutritionFile.ts`), and both become the same days. Settings names the app when this browser read the file, and says "Food diary" after a sync or restore, which carry no app. The views and copy say "food diary" where either app is meant. Export steps are not written for either app.
- Marketing site: done. For athletes asks the two questions (protein, and intake beside weight); the FAQ says what is read from the file and that there is no target; the export guide names the Nutrition-Summary file without numbered steps, since no one behind Swift has walked MyFitnessPal's export menus; Pricing, Privacy and the Trust page list the dataset. The home page and For coaches mention it only in passing: the home page says a food diary can be added beside the log, and For coaches says a Swift backup carries it and the nutrition views open from one. Neither promises a coach report, since there is none.
