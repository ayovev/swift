# PRD: Reports

Status: v0.5. The report shell, the three launch reports and the Skills report are built (see "Build status"; the Skills report is specified in "Skills report"). Phase 1 and 2 of the phasing are done; what is left is checks and polish. Requirements below are the target, and "Build status" says which are met.

## Summary

Reports turns what Swift already computes into a document an athlete or coach can save and hand over. We recommend three reports: two that need only a SugarWOD export (**Progress report**, **Training mix report**) and one that needs SugarWOD plus InBody (**Body and training report**). The Progress report can cover the period since a date you choose, such as the last report, and it includes a review of the changes an athlete made when they have Timeline entries.

The first version is built on the browser's print-to-PDF, so no file is uploaded, no backend is added and no dependency is needed. Coaches get their gym's logo, name and color from the existing branding feature; the Swift mark stays on every report.

## Problem and goals

Swift answers an athlete's questions on screen, but nothing leaves the screen in a form that can be handed to a coach, an athlete or a gym owner. Today the only options are a screenshot or the live app. There is no print stylesheet, PDF, image export or share card in the codebase (`docs/branding.md` records this and leaves reports to their own PRD, which this is).

**Goals**

1. A coach or athlete produces a clean, readable report from data already loaded, in under a minute and without leaving the browser.
2. Reports state what the data shows and how sure it is, in the app's voice, so a coach can hand one to an athlete without explaining it.
3. Value without InBody: two of the three launch reports work from a SugarWOD export alone.
4. A coach's brand (logo, name, color) appears on the report through `useBrand()`, with the Swift mark always present.
5. Hard constraints 1 and 2 are unchanged: no training data leaves the browser except as a file the person saves themselves, and analytics stay closed-vocabulary.

**Non-goals**

- Rosters, multi-athlete reports or hosted report links (no backend, no accounts).
- Reports that give advice, targets or programming (the app states what happened; it does not coach).
- New analysis. A report only arranges numbers the dashboard already computes.

## Users and jobs to be done

| User | Job | What they hold |
| --- | --- | --- |
| Athlete, SugarWOD only | Show a coach, training partner or themselves a period of training and where lifts stand | Workout log |
| Athlete, SugarWOD + InBody | Put body composition beside training over the same months | Workout log, scans, manual weigh-ins |
| Coach | Hand an athlete a branded review at the end of a block, or before a check-in | One athlete's export at a time, plus brand |

A coach is a framing, not a separate account: one athlete's file is loaded at a time, and branding lives on the coach's device only. Reports follow the same rule. The athlete audience gets the same reports, unbranded.

## What the data can support

The strongest reports lean on analysis that is already built and tested, and say nothing the data cannot back.

| Source | Fields | What it supports | What it cannot |
| --- | --- | --- | --- |
| SugarWOD | Date, title, description, score, barbell lift, RX or Scaled, PR flag | Consistency, lift and benchmark progression (est. 1RM verdicts), PRs, GPP domain tags, M/W/G split, movements | Intensity, sleep, nutrition, why a number moved. Notes are never read |
| InBody | Weight, skeletal muscle mass, soft lean mass, body fat mass, body fat %, BMI, InBody score | Body weight, lean and fat trends, scan-to-scan change | Anything about performance. Only date and weight are guaranteed on every export tier |
| Weigh-ins | Date, weight in lb, optional note | More frequent weight points, pooled with scans | Lean or fat mass |
| Timeline entries | Kind, area, dates, name, note | Context for a period; a before and after for something the athlete changed | A cause. An entry never changes a number or verdict |

Three existing rules carry straight into reports:

- **Verdicts use the full history as of the end of the report's period** (today unless a custom period ends earlier), not the Training date range, so a report states its basis rather than implying a range.
- **A lift's pounds are always an estimate** ("est. 1RM"), and a record names the logged set it came from.
- **Body composition never feeds a verdict or count.** A report may show it beside training; it never relates the two in a sentence.

## Recommended reports

The order is by value to the person receiving it. Progress is the one report only Swift can produce, because it rests on the verdict engine; the rest arrange views that already exist.

| Report | Needs | For | Contents |
| --- | --- | --- | --- |
| 1. Progress report | SugarWOD | Coach to athlete, athlete to self | Headline (Improving, Steady, Declining) with counts. Each lift and benchmark with its verdict, est. 1RM change, and the logged set a record came from. PRs in the period. Subjects moved up to RX. A subject with too few sessions is listed as such, not judged. **Since a chosen date:** each subject's verdict then and now, PRs and sessions logged since. **Changes you made:** for each Timeline entry the athlete changed, before and after verdicts, with entries that merely happened shown as context |
| 2. Training mix report | SugarWOD | Coach to athlete, athlete to self | Days trained per month, M/W/G split per month, the ten GPP domains on one shared axis (tags, not a share of 100), most-trained movements, workouts with no recognized movement counted once in a footer |
| 3. Body and training report | SugarWOD + InBody | Coach to athlete, athlete to self | Pooled body weight line with its noise band, lean and fat mass from scans, scan dates, and over the same months days trained per month beside them, with the Progress headline as of today. Timeline entries marked on the axis |
| 4. Skills report | SugarWOD | Coach to athlete, athlete to self | A fixed list of movements grouped M, W and G, each with a check when a workout including it was logged RX, as of the start and the end of the period, and the ones done for the first time in the period marked. See "Skills report" |

**Why these three first**

- **Progress** answers the question both audiences ask most ("am I getting stronger?") using logic that is already thresholded and tested. It is also the most sensitive report, so it ships with its basis and caveats printed on the page.
- **Training mix** is the one a coach uses to talk about programming balance ("this block was 60% G"). It reuses the comparison-strip idea: ten domains as separate bars, three modalities as one stacked bar. They must stay two different forms.
- **Body and training** is the reason to add InBody. Put side by side and never causally linked, it is the view neither source gives alone. Without scans it can still run on weigh-ins, and with neither it is not offered.

**What we considered and left out**

- A single "everything" report. It duplicates the dashboard and answers no one question.
- Anything scored, graded or compared to a norm (body fat targets, percentile lifts). The app does not claim what it cannot validate.
- Workout descriptions and athlete notes. Notes are never read; descriptions bulk the page and add privacy exposure without adding a number.

## Skills report

**Does the idea make sense?** Yes. It answers a different question from the other three. Progress asks whether lifts and benchmarks are moving, Training mix what the training was made of, Body and training how the body changed beside it. The Skills report asks which movements the athlete has done as prescribed, and which are new since a date. That is a record of what has been accomplished, which a coach hands over at the end of a block ("you got your first bar muscle-up") and an athlete keeps.

**What a check means.** A skill is *done as prescribed* on a date when the athlete has logged, on or before that date, at least one workout whose recognized movements include the skill and whose SugarWOD flag is RX. That is all the data says. Three limits, stated once on the page rather than hedged everywhere:

- **RX is the workout's flag, not the movement's.** A workout logged RX covers every movement in it, and the app cannot see a scaled movement inside it. "As prescribed" is the athlete's own logged claim. A description often spells out every version of a workout (RX, Intermediate, Beginner), so for an RX workout only the RX version is read (`src/lib/analytics/rxVersion.ts`, through `rowMovements` in `src/lib/analytics/buildDashboardData.ts`, so every view reads it the same way): a movement named only in an easier version was not prescribed.
- **Movements are read from the workout's text**, by the same classifier every other view uses. A movement named in a workout (an option, a warm-up) can be counted that was not done, and one written in an unusual way can be missed. The report shows the date of the first workout behind each check, and the check's data carries that workout's title.
- **No check is not "cannot do it".** It means no workout with the movement was logged RX. A SCALED workout, or one with no flag, never counts.

**The list.** A fixed, curated list of skills, defined once in the `SKILLS` table of the movement lexicon and carried on the lexicon's own entries (`MovementEntry.skill`; see `docs/movement-lexicon.md`, "Skills"), so adding a movement and deciding whether it is a skill are one edit. `src/lib/analytics/skills.ts` derives the report's list from them. Each skill has a plain level: **Beginner** (movements most athletes do early; the same word SugarWOD uses for the easiest version of a workout, so a coach reads it the same way), **Intermediate** (usually take months of practice and are a common point to scale) and **Advanced** (high skill, commonly scaled). Levels are a judgment, not computed: a level derived from how often a gym's athletes scale a movement would describe that gym's programming, not the movement. A skill names one or more movement ids (a "Pull-up" check counts strict, kipping and butterfly) and the modality they fall under, M, W or G, as the app already defines it (M is monostructural only). A coach-editable list is deferred.

**Requirements**

- **R-19** A fourth tab in the Reports section, "Skills report". It needs only the SugarWOD log, and uses the shared period control, coach note and print button.
- **R-20** The report groups skills under M, W and G, named as everywhere else ("M · Cardio", "W · Weightlifting", "G · Gymnastics"), in level order within each group, in tables with the same fixed column widths so they line up from one group to the next. Each row leads with its mark (a checklist's box first), then the skill, its movement level (R-52), and the first time it was done as prescribed (the date and the workout's title as logged).
- **R-21** *Done as prescribed* is as defined above, on or before the period's end. Movements come from `ParsedRow.movements` (`barbell_lift` first). For an RX workout whose description spells out several versions those are already its RX version's (the modality split and the Movements view read them the same way), so a movement named only in the Intermediate or Beginner version is not credited. Nor is a movement offered only as one of several choices ("row, bike, or ski", `MovementHit.choiceOf`), because the log does not say which was done. Its effect on the sample is pinned in `tests/skills.test.ts`.
- **R-29** The sheet opens with a headline band: the change first as a large number in the sheet's accent ("17 new skills since Jan 1, 2023"; with All time, the total done), then the total in words, one bar drawn from the same counts, filling left to right (done before, new, not yet) with each count written beside it, a row per modality, and a "Newest Intermediate movements:" line naming the new skills at the highest movement level any new skill has (at most three, then "and N more"). No new skills reads "No new skills in this period". Counts only; nothing in the band rests on color.
- **R-22** A period needs no second mark: the one mark is as of the period's end, and a skill first done inside the period carries a "New in this period" chip beside its name, so checked without the chip means done before the start. The data keeps the before state (the headline, the bar and the group counts read it), and a period's start and end are the shared control's, so a closed block can be reported after the fact.
- **R-23** A mark never rests on color: a checked box and the words "Done", an empty box and the words "Not yet", and a skill with variants (R-31) has no box of its own (R-50). The fixed amber (`--partial`, `tests/partialColor.test.ts`) once drew a dashed "Partly done" box there; it now marks only a "Not used" claim in the coach's Manually added list. "New in this period" is a small chip beside the skill name, in the sheet's accent (the coach's brand color when one is set): "New" shows, and "in this period" is there for a screen reader. A checked box takes the accent too; an empty one stays neutral and a "Not used" claim is amber.
- **R-24** Each group and the report open with counts only: "9 of 14 done as prescribed through Jun 30, 2025. 3 new in this period." There is no score, rank, percentage grade, badge or streak.
- **R-25** A switch, "Show skills not yet done" (on by default), lets a coach print only what has been done. With it off, a group with nothing done is left out.
- **R-26** One note says what a check means and what no check means, in the app's voice. It sits in the headline band, with the figures it qualifies (R-51); the footnote at the foot of the sheet holds only the variant default and the manually added line.
- **R-27** The footer, coach note, brand and light sheet are the other reports'. Analytics are `report_generated` with kind `skills` and the audience, nothing else.
- **R-28** The list is the lexicon's, pinned by tests: every alias of one movement carries the same skill, every movement of a skill has the skill's modality, a movement belongs to one skill, labels are unique, levels are the three named, and a movement in a family that has a skill must decide (a skill, or `null`) so a new variant is never missed silently. Changing the list is a change to this section.

- **R-30** **Overrides.** A coach (the control is shown for the coach audience only, like the coach note) can add a skill the athlete has that the log does not show yet. The choices are the skills with no RX workout through the period's end and no claim yet, so a skill the log shows is never offered; the list is grouped under the report's modality headings and in the report's own order. The control is one card titled "Manually added". A claim has an optional date: it defaults to the period's end, and follows the period if it moves; "Set a date" sets one when adding it, and a claim's row has its own date field; a date after the end is refused when adding, and a claim whose period moves to end before its date stays listed as "Not used" with its date still editable. Each row previews the report's mark and has a Remove; adding or removing is announced and focus moves to the new row. A claim counts as done, and as new in the period or before its start by its date, exactly as a workout would, and is included in every count with "Includes N added manually, not read from the log." under the bar's key. Its row says "Manually added, {date}" where a workout's date would be, and the one note adds "Skills marked Manually added were not read from the log." Real evidence wins: a claim for a skill a workout now backs, or dated after the end, stays in the coach's list marked "Not used" and does not count. Overrides are view state like the coach note (gone with the view, never stored, synced, backed up or sent), and add no analytics event. Persisting them would make them an athlete dataset (storage, Start over, sync and backup in the same change) and is deferred until asked for.

- **R-31** **Variants.** A skill can have variants shown as their own rows under it (`SkillRef.parent`, the `variant()` helper in `movementLexicon.ts`). Pull-ups has three: strict and kipping (Intermediate) and butterfly (Advanced). Chest-to-bar has three: kipping (Intermediate), strict and butterfly (Advanced). Toes-to-bar has two: kipping (Intermediate) and strict (Advanced). Knees-to-elbows has the same two. Bar muscle-ups and ring muscle-ups each have kipping and strict (all Advanced, there is no higher level), and a bare "muscle-up" is a ring one (the sport's default meaning), so it counts toward Ring muscle-ups and its kipping variant; a bare "bar muscle-up" counts toward Bar muscle-ups and its kipping variant. Handstand push-ups has kipping (Intermediate, the default), strict and freestanding (Advanced); freestanding is its own box, not strict, because it is a different skill and can be kipped. Deficit and chest-to-wall handstand push-ups, handstand walk and handstand hold are not variants, so they check nothing under Handstand push-ups. Within a skill the default variant is listed first. A variant is its own check with its own first-done date. The parent is done when its own movement (a bare "pull-up") or any variant is, on the earliest of them, and a bare "pull-up" (or "chest-to-bar") checks the parent and its **default variant**, the kipping one, because in CrossFit the unnamed version is kipping (`SkillRef.default`, at most one per parent). A bare mention is never a strict or butterfly one, and the note on the sheet says the default is assumed. No variant implies another (strict is a different skill rather than a lesser one). **The parent has no box** (R-50): it is a sub-header with "N of M variants", and the variants carry the boxes, dates and the "New" chip. **Every count counts boxes** (the headline, each group, the bar, "new" and "added"): a skill with variants counts as its variants, so a skill with three variants is three units and the parent row says "N of M variants". A coach claims a variant, never the parent, so a parent offers no claim of its own. With "Show skills not yet done" off only the variants done print. A new variant that is first done in a period is named in the "Newest" line in place of its parent. A claim on a variant moves the parent's count like a workout would. Every family with variants is nested.

**Non-goals.** Grading ability, crediting a scaled workout, progress against a load (Progress owns that), per-athlete custom lists, and any comparison between athletes.

**Risks.** A false check from a movement named but not done, mitigated by showing the date of the first workout behind it. The levels are opinion and a gym may disagree, mitigated by being plain about it and keeping the list a single reviewed file. A log with no RX flags (the flag is not guaranteed on every export) shows few checks, which the note explains.

**Decisions.** The levels (the `SKILLS` table in `src/lib/classify/movementLexicon.ts`) were reviewed with the owner: the four most contested were decided (Pull-ups and Double-unders Intermediate, Clean Advanced, Rope climbs Intermediate, with Legless rope climbs the Advanced step above it), and the rest stand as drafted. Decided: only RX counts, a scaled or unflagged workout never earns a check (every sample row carries a flag, so there is no unflagged case to design for), only the RX version of a workout is read, and a bare "muscle-up" counts as a ring muscle-up (the sport's default meaning). M has no Advanced skill, since the lexicon's monostructural movements have none.

## Requirements

**Flow**

- **R-1** A "Reports" entry in the dashboard header lists the reports, with those that need unavailable data shown disabled and a plain reason ("Needs an InBody file or weigh-ins").
- **R-2** Choosing a report opens a preview in the app. One period control serves every report, and it offers the app's own presets and nothing else: All time, Last month, Last 3 months, Last 6 months, Last 9 months, Last year, and Custom with a From and a To (the same list as the Training date range and the Progress filter; `tests/presets.test.ts` pins it). A preset ends today; a custom period may end earlier, so a closed block can be reported on after the fact. The period is the reports' own, shared by all four while the dashboard is open (R-32): it is not the Training range, and it is not stored. On Progress it frames what changed (R-14); verdicts always use history up to the end of the period.
- **R-3** Each section has an on/off switch. Body composition sections are **off by default** in every report that can include them, with one exception decided with the owner: on Body and training, lean and fat mass start **on** when the athlete has InBody scans (the data only exists then, and choosing the report is the opt-in) and **off** when they have none.
- **R-4** An optional coach note (plain text, up to 500 characters) appears at the **end** of the report, after the data, under a "Coach note" heading. It is never stored, synced or backed up, and never enters analytics. It always starts empty.

**Progress report: period and changes**

- **R-14** A period compares Progress at its end (today, or the chosen To) with Progress as of its start: each subject's verdict then and now ("Steady to Up"), PRs and sessions logged in the period, and subjects that moved up to RX. All time has no start, so it prints Progress as of today and no comparison. A state "as of then" uses only rows on or before its date, run through the same verdict engine with that date as its reference (the engine takes its reference date as an argument and never reads the clock). Checked against the sample export (see "As-of-date findings"). A subject without enough sessions then is shown as "not judged then".
- **R-15** Nothing is stored for the period. It is chosen in the preview each time: no marker, no storage key, nothing synced or backed up. Swift cannot tell whose file is loaded (an export carries no athlete id), so a stored date could attach to the wrong athlete when a coach changes files; this avoids that and works for any number of athletes.
- **R-16** The report prints "Compared since `<date>`" (or "Compared from `<date>` to `<date>`" for a closed period) under the headline, and its own report date in the footer with "Report covers through `<date>`" when the period ended earlier, so a coach can read the dates off the previous PDF and enter them next time.
- **R-17** The default period is All time: Progress as of today, with no comparison. There is no "since the last report" default.
- **R-18** "Changes made" appears when Timeline entries exist (R-35 on the wording; R-41 on how entries without a result are listed). For each entry the athlete changed, it shows the name, span and the before and after verdicts from the existing entry rules, or, when fewer than 3 subjects qualify, one line saying so (`entryShortfallBrief`; the full shortfall and its session counts stay on the Timeline, because on paper they outweighed the entries that had a result). Entries that happened show as context lines with no verdict. Body weight over an entry's span appears only when the body section is on, with no sentence relating it to a verdict. This section needs no InBody data.

**Output**

- **R-5** v1 output is the browser's print dialog with a print stylesheet (Letter and A4), always on a white page in light mode, one report per print. A report ignores the app's light or dark mode in the preview as well as in print. The person saves a PDF from the dialog. No PDF or canvas library is added.
- **R-6** Every chart has its table twin and text alternative in the preview, as elsewhere in the app. In print, each chart is followed by its summary sentence, so the report reads without the picture.
- **R-7** A verdict never rests on color: the existing glyph and word appear beside every verdict, which also survives black and white printing.
- **R-8** Every report footer carries the data basis ("Workout log through Nov 6. InBody scans through Oct 28") and the Swift mark. The report date is in the header ("Prepared Nov 6, 2026"), not repeated in the footer.

**Brand**

- **R-9** The header is one block for every report: a row with the gym's logo at the left (a coach's, through `useBrand()`; a gym with a name and no logo gets its name in the logo's place) and the Swift mark at the right, centered on the same line and never removable; the title; the period as one unbreakable phrase ("Jan 1, 2023 – Dec 31, 2023", or "All time, through Dec 31, 2023") with the report date opposite it; then a hairline. When an athlete name has been typed (R-32) it is one line under the title. There is no description line: anything a reader needs to know about what a report counts is in its body (the Progress report's note that verdicts use the full history is under its headline, the Skills report's note on what a check means is at its foot). The gym's name is not printed beside its logo. The athlete audience has the Swift mark only, at the right.
- **R-10** Brand color is used for rules and headings only. Chart series keep their existing fixed and derived colors.

**Quality**

- **R-11** The reports view is its own lazy chunk (`dashboard/lazyViews.ts`), so the upload screen and the dashboard do not load it until first use. `tests/lazySplit.test.ts` must stay green.
- **R-12** Every figure comes from the existing `Insights` output, with no second `parseRows()` call and no new classification. The parity fixture is untouched.
- **R-13** The preview and print layout pass axe in light, dark and forced colors, at 375px, with the print preview checked in Chromium.

**Shell: the page around the sheet** (added by the design critique of the Reports section; the findings and the measurements behind them are in the commit that added it)

- **R-32** **One period and one athlete name for the four reports** (`src/components/reports/reportSession.tsx`, a provider in `Dashboard`). Choosing a period once serves Progress, Training mix, Body and training and Skills, so a block pack is not four sets of dates. An optional "Athlete name" (plain text, up to 80 characters, printed under the title, on every report for both audiences) says whose report it is, because a filed PDF otherwise loses its owner. Both are view state like the coach note: never stored, synced, backed up or sent, and they start over whenever the workout log is replaced (the provider is keyed on the log's rows), for the reason R-15 gives. A report rendered on its own keeps its own state.
- **R-33** **Controls beside the sheet.** From `lg` the controls are a sticky panel to the left of the sheet (`ReportLayout`, `ReportControls` in `reportShared.tsx`), so a change shows where it is made, and Print is in the panel's footer, which stays in view when the panel scrolls inside itself (a coach's note and added skills can make it taller than the window). Below `lg` they stack, controls first. The panel is a named region ("Report settings"), a container, so its fields lay out by its own width (`@md:` in `SkillOverridesField`), and it does not print. The phone still shows the controls before the sheet.
- **R-34** **A headline band on every report** (`HeadlineBand`, with the Skills report's own band as the reference): one figure that answers the report's question, then what it counts. Progress leads with its headline word, Training mix with its workouts and training days, Body and training with the latest weight (and, when the Body weight section is off, with days trained, so switching the section off takes the weight out of the whole sheet), Skills with its count. The figure is followed by a space in the markup so it reads as "1,209 workouts", not "1,209workouts".
- **R-35** **Wording that does not assume who reads it.** A sheet is read by a coach, an athlete or a training partner, so it says "Verdicts use the full history", "Changes made" and "Entries from the Timeline", and an entry's kind reads "Changed" or "Happened" (`REPORT_INITIATION_LABEL`), not the Timeline's first-person labels. The controls panel, which addresses the person making the report, may say "your". The page sentence under the title says one period covers all four reports and the Training date range does not apply.
- **R-36** **A chart leads with its sentence.** `ChartBlock`'s `lead` is the one sentence worth reading before looking (the weight change, the period's M/W/G split, the highest and lowest domain), in body type above the chart; the summary under it stays the small print, and the chart's accessible name carries both. A lead says only what the report already computes.
- **R-37** **A heading stays with what follows it on paper.** A list section's heading and its lead-in are one unbreakable group kept with the next block (`SectionHead`); a Skills group's name and count are the first row of its table's header, so a group that runs onto a second page is named at the top of it. Both were measured in Letter PDFs of the sample in Chromium: a bare `break-after: avoid` did not hold. A page count depends on the data, so check a change to a sheet's height by printing, with and without an athlete name (Training mix prints on two pages with a name typed only because its two bar charts are 176px and 160px high; its first page is nearly full).
- **R-38** **A control never says one thing while the sheet does another.** A switch that cannot apply (no period, no entries) shows unticked as well as disabled, because a grayed tick reads as on. "Custom" with a date missing says "Choose both dates. Until then the report covers all time." Progress and Skills, whose period adds a comparison, say above the sheet (not printed) what All time leaves out. The default stays All time (R-17).

**Progress report** (the per-report pass of the design critique)

- **R-39** **One table for a period's lifts and benchmarks.** With a period chosen and both "Lifts and benchmarks" and "What changed in the period" on, the two are one table: lift, verdict then, verdict now, what changed (the est. 1RM or time change with its windows, or the move up to RX) and the sessions logged in the period. Lifts that changed come first, then Progress's own order. Before, a changed lift was printed twice (as then and now, then again as a verdict) and the comparison date was in four headings. The date now prints once, in the headline band. With the verdict list off, "What changed in the period" is the short then-and-now table it was.
- **R-40** **A move up to RX that has aged out says so.** A move up votes for `PV_MOVE_UP_VOTE_DAYS` (a year). After that the lift reads as thin ("Fewer than 6 sessions"), which beside a "Moved up to RX" in the then column looks like a regression. The row says when it moved up and that it no longer counts toward the headline. It is a sentence, not a new state, and no verdict or count moves.
- **R-41** **Entries without a result are one list.** On "Changes made", an entry with a before and after is a card. An entry that happened (context only) and a change without enough sessions on both sides (`entryShortfallLine`, the one-line form of `entryShortfallBrief`) go together under "No before and after", one line each, in start order, so lines with nothing to say do not sit between the results.
- **R-42** **The PR list says what it holds.** The section says how many PRs SugarWOD flagged in the period and how many it lists (the newest 20), and a sub-option under "PRs in the period", offered only when there are more, lists every one. A title SugarWOD holds in capitals is set in title case (`displayPrTitle`); a title with any lowercase is printed as logged. The flag is still listed as logged and feeds nothing.

**Training mix report** (the per-report pass of the design critique)

- **R-43** **A time axis names a calendar mark, not every month.** Every month is still drawn and is in the table twin, but the axis labels only enough of them to stay readable: all of them up to 14 months, then every other month, every quarter or every half year starting from January (`monthAxisTicks`), and only Januaries past seven years. `interval={0}` forced all of them, which at All time was about 60 rotated labels in a smear on both charts, on screen, on a phone and in the PDF. The Body and training report's days-trained chart is the same block and takes the same axis.
- **R-44** **A month is "Nov 2022".** It was "Nov 22", which reads as a day, on the axis, in the table and in the sentence ("Lowest 6 days (Oct 25)"), while the rest of the sheet writes "Nov 22, 2022". A cut month still says "(partial)".
- **R-45** **The whole period's split is one bar.** Above the monthly bars, one bar (W, G, M in the order the other bars use, the same fixed colors) with each figure beside its color in the key, so "this block was 62% weightlifting" is read, not found in a caption. The lead sentence repeats the three figures and the bar's figures are the same numbers. In the table twin it is the first row, "Whole period". The months below it show how the split moved.
- **R-46** **Entries are a strip under the weight chart, never a band over a line.** Ten shaded, numbered bands behind the weight line crowded each other's numbers (4 and 5, 7 and 8), repeated on the lean and fat charts without a key, and a band behind a line reads as a cause for what the line does, which the report never says. Each entry is now a numbered bar in a strip under the weight chart, on the chart's own dates and plot width, in one lane per overlap (`EntryStrip`, `tests/BodyTrainingTab.test.tsx`). Something the athlete changed has a solid outline and something that happened a dashed one, so the difference never rests on color. The strip is decorative (`aria-hidden`); the list is the text. The lean and fat charts carry nothing over them.
- **R-47** **The entry list is its own block.** It sat under the chart's gray summary in the same gray and read as the last lines of that caption. It is a card with the heading "Timeline entries in this period" and normal-weight text, so the summary ends where the card starts. With the table view, with the weight section off or with no readings there is no strip and the same card stands alone (the "Timeline entries" switch).
- **R-48** **Lean and fat mass carry their figures.** The chart's accessible name was "Lean mass and fat mass from InBody scans… Weigh-ins do not report them.", which names no value (WCAG 1.1.1). It is now a lead sentence with each mass's first-to-last change ("Lean mass, first scan to last in this period: 128.5 lb to 139.5 lb, up 11 lb.") and a `seriesSummary()` for each (lowest, highest, latest) before the source line. Lean and fat mass have no noise band (only weight is estimated), so the sentences state the arithmetic and neither calls a change normal variation nor says why it happened (`massChangeSentence`, `tests/bodyTraining.test.ts`).
- **R-49** **"Body readings never change a verdict."** replaces "Shown beside the body data. This report does not relate them.", which on paper could be read as the report declining to relate its own sections. The new line states the rule it keeps (CLAUDE.md, "Architecture: the progress verdict"). The weight chart is also shorter than the mass charts, so a long period's strip and entry list fit on the first page, and the report prints on three pages with or without an athlete name.
- **R-50** **A skill with variants is a sub-header, not a box.** The header read "25 of 31 done" over a table of 38 rows, because the seven parent rows drew a box (empty, dashed or checked) that no count included. A parent is now a shaded row with its name and "2 of 3 variants", no box, no date and no "New" chip; the boxes are the variants' and the skills without any, so the boxes on the page are the number in "of 31" (`tests/SkillsTab.test.tsx`, "reconciles the header's count with the boxes on the page"). The dashed amber "Partly done" box is removed with it.
- **R-51** **What a check means is said under the headline band.** "A check can be wrong either way" sat last, at the foot of the final page, after thirty rows had already been read as fact. The note now closes the headline band, with the counts it qualifies; the variant default and manually-added lines stay as a footnote.
- **R-52** **The column is "Movement level".** Beginner, Intermediate and Advanced describe the movement, and "Level" beside an athlete's name reads as the athlete's tier. The column says Movement level, the phone line says "Intermediate movement", the headline's line says "Newest Intermediate movements:", and the note says the level is the movement's, not the athlete's. Counts only, still: no score, grade or badge.
- **R-53** **A partial month is hatched, and the axis names it plainly.** A period that starts or ends inside a month, or the month still running, drew a short solid bar that read as a drop. It is now the diagonal hatch Overview uses for its current month (`InProgressMark.tsx`, shared by both), with a key ("Partial month") under the chart. The axis label is the month alone ("Dec 2025"): a "(partial)" suffix made the longest label on the axis and was clipped at the chart foot, and an asterisk would have needed a second key beside the hatch's. The words are not lost: the table twin's row, the chart's summary sentence and its accessible name still say "(partial)" (`tests/TrainingMixTab.test.tsx`), so the mark is never the only channel. The M/W/G split by month gets the same mark and key: a partial month's split rests on fewer workouts, and each segment is drawn as the days-trained bar is, hollow where a full month is solid: its own color as the hatch over a faint wash of that color, outlined (`PartMonthBar`), so the one mark means the same thing on both charts and each segment keeps its modality's color; its summary names the partial months and says they are drawn hatched.
- **R-54** **The month charts leave room for their key.** Both charts are 144 pixels tall, with the key and, on the split, a longer summary under them, so the Training mix report still prints on two pages with or without an athlete name. Every y-axis tick is kept (`interval={0}`), because Recharts dropped the 25% and 75% marks and half of the days-trained ticks on the shorter plot. The time axis keeps the shared -35 degree angle and height (`tests/timeAxis.test.ts`).
- **R-55** **Blocks in one section are a section gap apart, and a change is read in ink.** The weight chart and the entry list on the Body and training report sat tight under each other; they now have the same 24-pixel gap as the sheet's other sections. In Progress's table, the change ("+35 lb (223 to 258 lb est. 1RM), +15.4%") is the figure the row exists to show, so it is in the text color and wraps without leaving "+15.4%" alone on a line; the windows that compare it stay small and gray.


## Constraints

- **Data stays in the browser (hard constraint 1).** The report is built and printed locally. The only way it leaves is a file the person saves and sends themselves. There is no upload, hosted link or email-from-app. A saved report can hold health data (body weight), so the Body sections stay opt-in and the preview says the saved file is theirs to protect.
- **Analytics are closed-vocabulary (hard constraint 2).** Add one usage event for generating a report, `report_generated`, carrying only a fixed report kind (progress, training-mix, body-training or skills) and the audience. No period, section list, row count, note text, brand value or filename. `tests/analytics.test.ts` is extended to assert none of it appears.
- **No new classification.** Reports read `Insights`. Any change to keyword lists or matching moves the parity test and is out of scope here.
- **The Swift mark is never removable** and the coach brand is a local preference. A report does not store or sync the brand, and does not add a `SyncDataset`.
- **Voice.** State what the data shows; no cheering, no advice, no "you should". Sentences name their denominator and their basis.
- **TypeScript only, npm only, no new runtime dependency in v1.** If image cards are added later, canvas export is the preferred route over a library; the CSP (`img-src 'self' data: blob:`) already allows it.
- **Docs are checked against code** (`tests/docs.test.ts`): a document may only name paths and events that exist.

## Print prototype findings

A dev-only prototype (since replaced by the shell in `src/components/reports/`) printed a Progress-style page to Letter PDF in Chromium, in light and dark mode. What it showed:

- **Recharts in print works.** A `ResponsiveContainer` chart sizes to the page width and prints sharp, with animation off.
- **Page numbers work in Chromium** through `@page` margin boxes ("Page 1 of 2"). Other browsers will ignore them, so nothing depends on them.
- **A repeating footer needs a table footer group.** A `position: fixed` footer overlapped content on page 2. A `<tfoot>` repeats on every page, takes up room, and can hold the Swift mark.
- **Rows and cards stay whole** with `break-inside: avoid`, and a heading stays with what follows with `break-after: avoid`.
- **A dark app printed a black page margin** because `color-scheme: dark` is set inline on `html`. The print stylesheet resets it to light.
- **Reports are always light, by decision.** The sheet redefines its tokens (`.report-sheet` shares the `:root` token block in `src/index.css`), takes the light-mode accent roles from `accentCssVars(swatch, "light")`, and the `dark` variant is switched off inside it, so `SwiftMark` and any `dark:` class show their light form. Checked: a dark app prints and previews the same white report as a light one.
- **`break-after: avoid` alone did not keep a heading with its list** in a table cell: a page ended on "Changes made" and its intro. An unbreakable group (heading and lead-in, `break-inside: avoid`) that is itself `break-after: avoid` did hold (R-37). A repeated table header row repeats on every page, so a group name placed in it does too.
- **Not yet checked:** Safari and Firefox, multi-page flow with the Timeline and body sections, and a brand logo in the header.

## Build status

Built (Phase 1, first part):

- **One set of presets.** The report's period control, the Progress "last logged in" filter and the Training date range all use `PRESET_OPTIONS` in `src/lib/analytics/dateRange.ts`; the Progress filter had its own list that lacked Last 9 months and said "All" for "All time". The Timeline's zoom (All, 1 year, 6 months) is the one deliberate exception, because it is a zoom and "Last year" there read as the date range it is not.
- **Navigation and view.** A "Reports" section with one view, the Progress report (`src/components/reports/ReportsTab.tsx`), loaded as its own chunk. The app around the sheet is hidden in print, so only the sheet prints (R-1, R-11).
- **Sheet.** `src/components/reports/ReportSheet.tsx`: always the light page, a coach's logo and name beside the Swift mark, the coach note at the end, and a footer with the basis, the report date and the Swift mark that repeats on every printed page (R-4, R-5, R-8, R-9).
- **Progress report.** Headline, the period's comparison from `src/lib/analytics/insights/sinceDate.ts` (listing only subjects that carry a verdict or a vote on either date) with "Compared since" or "Compared from … to …" printed, every verdict with its change and windows (one table with the then and now when a period is chosen, R-39), and a "Not judged" list (R-2, R-3, R-14, R-15, R-16, R-17, R-39, R-40).
- **Analytics.** `report_generated` with the kind and the audience only (`tests/analytics.test.ts`).

- **Training mix report.** `src/components/reports/TrainingMixTab.tsx` over `src/lib/analytics/trainingMix.ts`: workouts and training days for the period, days trained per month, the M/W/G split per month, the ten domains on one shared axis, the most-used movements, and one line for the entries outside the M/W/G split. It reads `Insights.allRows` (the one parse), filters it to the period once, and runs the Training views' own builders over the result, so a number matches the matching Training view for that range (`tests/trainingMix.test.ts`). The domains stay separate bars that add to more than 100% and the modalities stay one split that adds to 100. Months run from the period's first workout to its end, with a cut first or last month hatched and keyed (R-53), and named "(partial)" in the table and the summary. Charts follow the app's chart-or-table preference, so a table twin is one switch away and prints when chosen, and each chart is followed by its summary sentence (R-6, met here). The controls every report shares (period, coach note, print button) are in `src/components/reports/reportShared.tsx`.
- **Body and training report.** `src/components/reports/BodyTrainingTab.tsx` over `src/lib/analytics/bodyTraining.ts`. Body weight from the pooled scans and weigh-ins on a real date axis (a gap in readings is a gap on the chart, every reading is a dot, nothing is smoothed), with its noise band in words and the first-to-last change by the same rule every other view uses; Timeline entries that touch the period as a numbered strip under the weight chart (R-46), with the numbered list in a block of its own (R-47); lean and fat mass as two charts on their own scales (scans only), each with its figures (R-48); days trained per month (the same block as the Training mix report); and the Progress headline as of the end of the period. It runs on weigh-ins alone, and with neither scans nor weigh-ins the tab says it needs an InBody file or weigh-ins and draws nothing (R-1). The footer names the basis of each source and where the period stops (R-8). The Progress headline's card says "Body readings never change a verdict." (R-49), which is also pinned (`tests/bodyTraining.test.ts`).
- **Skills report.** `src/components/reports/SkillsTab.tsx` over `src/lib/analytics/skills.ts`, specified in "Skills report" (R-19 to R-28, R-30 and R-31). A fixed list of skills grouped M, W and G (the first draft of the list and its levels is in code), each with a checked or empty box for "before the start" and "through the end", "New in this period" in words, and the date of the first workout behind each check, under a headline band (R-29). A check is the earliest workout flagged RX that includes one of the skill's movement ids on or before the end; SCALED and unflagged workouts never count. It reads `Insights.allRows` and `ParsedRow.movements`, never the text again. Counts only, no score or badge. `tests/skills.test.ts` pins the list against the lexicon and the checklist's rules; `tests/SkillsTab.test.tsx` the view. On a phone the level and first workout fold under the skill name instead of columns that would not fit. Chromium: axe clean at desktop, dark, 375px and forced colors; prints to Letter PDF. Coach overrides (R-30) live in `SkillOverridesField.tsx`; the layout of the checked list is unchanged by them.
- **PRs and Changes made.** "PRs" lists SugarWOD's PR flag as logged, within the period only, so not for All time (a report states no recent window of its own), newest first, with its count and the newest 20 listed unless "Every PR" is ticked (R-42). "Changes made" (R-18, R-41) lists the Timeline entries that touch the period: an entry the athlete changed gets the Timeline's own before and after (`insights/entryVerdict.ts`), something that happened gets a context line, and body weight over an entry's span is off by default and offered only with readings. An entry's note is not printed. Both are built from `src/lib/analytics/insights/progressReport.ts` (`tests/progressReport.test.ts`).

Checked in Chromium (R-13): axe over all three reports, in light, dark, charts and tables, with a coach brand and a coach note set, finds nothing. At 375px wide the reports and their controls do not scroll sideways, and the sheet header wraps (the title takes the row and the marks sit under it) rather than breaking a long title one word to a line. In emulated forced colors the controls read, the sheet stays its own light page (it is a paper preview), and the Print button reads as a button because the shared `Button` keeps a border on its filled variants there. Windows High Contrast and a screen reader have not been tried, as everywhere else in the app.

- **The shell (R-32 to R-38).** Shared period and athlete name, the sticky controls panel with Print in it, the headline band on each report, neutral wording, chart leads, heading-with-content on paper and the honest control states. `tests/reportShell.test.tsx` pins the behavior; the printed pages were measured in Chromium (Progress 4, Training mix 2, Body and training 3, Skills 4 on the sample), and axe found nothing at 1280px and 375px, athlete and coach, light and dark. **Decided not to change:** the tabs keep "report" in their labels, because `tests/sectionNav.test.tsx` pins that every tab label is unique except the Cardio pair and "Progress" alone would also be Insights' tab; the Chart / Table switch stays the app's one device-wide preference.

Not built yet:

- **The verdict rows' "logged set"** for a record ("from 225 × 5").
- **A chart in the Progress report** (it has none, so R-6 has nothing to apply to there yet).
- **Print in Safari and Firefox**, checked by hand. Chromium is the one browser measured.
- **The athlete-audience path through a real role split.**

## As-of-date findings

`tests/asOfDate.test.ts` runs Progress at past reference dates across the whole sample export and compares it with Progress over a log that stops on that date, which is what "Progress as of then" must equal (R-14).

- **A real leak, now fixed.** `classifySubjects` found move-ups over the whole history, so a move up to RX dated after the reference date counted as an Up vote at an earlier date (a back squat that moved up in Aug 2023 read as Up in Jan 2023). Move-ups are now found over the sessions up to the reference date. The test fails without that change.
- **Verdicts and votes match.** With the fix, every subject that carries a verdict or a vote, and the headline counts, are identical across the sweep.
- **Subjects with fewer than 6 sessions can differ and are never judged.** A lift named only by its title is folded in once the whole log shows the lift exists, so a past-dated run over the whole log can list a subject that a truncated log would not. Reports state nothing about these subjects, so the test compares only judged rows.
- **Not covered:** Timeline entries' before and after verdicts, which use their own windows (R-18), and a log with a different athlete's data.

## Success, phasing, risks and decisions

**Success.** Analytics can only count uses, so the measures are narrow: the share of sessions with data loaded that generate a report (by kind), whether reports are used by coaches and athletes in similar proportion, and repeat generation within 30 days. Quality is judged qualitatively in the planned usability study (issue #67): can a coach produce a Progress report and an athlete understand it without help?

**Phasing**

1. Report shell (menu, preview, print stylesheet, brand header, footer, coach note, analytics) with the Progress report, including the period, the chosen comparison date and Changes you made. Gate: axe clean and print checked in Chromium.
2. Training mix report, then Body and training report. Gate: body sections defaulted as R-3 says and covered by tests.
3. Image cards for a single stat (canvas export). Gate: v1 usage shows demand.

**Risks**

- **Verdicts carry more weight on paper.** The `PV_*` thresholds were validated on one athlete, and a coach may hand the page over as a judgment. Mitigation: print the basis and the "est." wording, never judge a subject with too few sessions, and check them on a second athlete's export before a wider release.
- **The coach supplies a custom period.** A forgotten or mistyped date gives the wrong comparison, and a past-dated verdict is a new code path for the engine. Mitigation: the app's presets, the dates printed on the report, and the engine tested at past dates against the sample export.
- **Body data on a handed-over page.** Weight and body fat can land badly. Mitigation: opt-in, no targets or comparisons, and no sentence tying body change to performance.
- **Print is uneven across browsers.** Chart sizing and page breaks differ. Mitigation: fixed print widths, `break-inside: avoid` on cards, and a Chromium check; Safari and Firefox checked by hand.
- **Saved PDFs are not tagged for screen readers by every browser.** The on-screen preview is the accessible form; this is stated in the report menu.

**Decided**

- v1 output is print-to-PDF. A one-click PDF download is deferred.
- The coach note is in v1, at the end of the report, and always starts empty. A remembered note could land on the next athlete's report.
- Progress supports a period, with a start and an end, and stores nothing. A saved last-report date was dropped: Start over would wipe it, Replace file would carry it to the wrong athlete, and an export has no athlete id.
- Change review is a section of Progress, not its own report.
- Body and training shows one Progress headline as of today beside days trained per month, not a headline per month. A per-month headline would need Progress computed at many past dates.
- v1 is a beta tested with gym members. Checking the Progress thresholds on a second athlete's export is deferred until a wider release.
- A coach-typed athlete label that remembers a date per athlete is deferred, not built.
- On the Skills report, a variant counts toward a skill only when it is listed under it. The 38 movements that share a family with a skill, harder variants included (`split-clean`, `l-pull-ups`, `toes-to-rings`, the grip deadlifts, the lunge variants and so on), were reviewed and all kept as not a skill; combined movements are several movements and stay not a skill. Counting a harder variant toward the easier skill is a deliberate later change.
- On Body and training, choosing the report is the opt-in to print body weight, so weight is on by default; lean and fat mass are a separate section that starts on when the athlete has InBody scans and off when they have none (decided with the owner). Both can be switched off before printing.

**Open questions**

None blocking v1.
