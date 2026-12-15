import dayjs from "dayjs";
import { useCallback, useEffect, useMemo, useState, type ComponentProps } from "react";
import { FlaskConical } from "lucide-react";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { SwiftMark } from "@/components/SwiftMark";
import { BrandMark } from "@/components/BrandMark";
import { ScopeLine } from "./ScopeLine";
import { SectionLinks, SubNav, pageSubtitleOf, pageTitleOf, sectionOf } from "./SectionNav";
import { SettingsButton, SettingsPage, type RemovableDataset } from "./SettingsPage";
import type { BodyCompState } from "./BodyCompTab";
import { OverviewTab } from "./OverviewTab";
import { ReportSessionProvider } from "@/components/reports/reportSession";
import { BodyCompTab, BodyTrainingTab, DomainTab, LiftHistoryTab, LiftsTab, ModalityTab, MovementsTab, NutritionTab, ProteinTab, IntakeWeightTab, RelativeStrengthTab, ReportsTab, SkillsTab, TimelineTab, TrainingMixTab, WorkoutsTab, preloadViews } from "./lazyViews";
import { LazyView } from "@/components/ui/LazyView";
import { capturePick } from "./charts/ChartPick";
import { StaleBodyCompNudge, StaleLogNudge } from "./StaleLogNudge";
import { readAudience } from "@/lib/audience";
import type { OutgoingDataset } from "@/lib/sync/syncSession";
import {
  ALL_TABS,
  BODY_COMP_TAB,
  MOVEMENTS_TAB,
  NUTRITION_TAB,
  OVERVIEW_TAB,
  REPORTS_TAB,
  TRAINING_MIX_REPORT_TAB,
  BODY_TRAINING_REPORT_TAB,
  SKILLS_REPORT_TAB,
  LIFT_HISTORY_TAB,
  LIFTS_TAB,
  TIMELINE_TAB,
  RELATIVE_STRENGTH_TAB,
  PROTEIN_TAB,
  INTAKE_WEIGHT_TAB,
  SETTINGS_TAB,
  WORKOUTS_TAB,
} from "./tabs";
import { formatDate } from "./charts/chartUtils";
import type { DateRange, DateRangePreset } from "@/lib/analytics/dateRange";
import { dailyGranularityFits, type Granularity } from "@/lib/analytics/granularity";
import { capture } from "@/lib/posthog";
import { cn } from "@/lib/utils";
import { lastLoggedDate, overviewScopeSentence } from "@/lib/analytics/overview";
import { bodyCompStaleness, logStaleness } from "@/lib/analytics/staleness";
import type { WorkoutMeta } from "@/lib/storage/workoutStorage";
import type { BodyCompMeta } from "@/lib/storage/bodyCompStorage";
import { DOMAIN_LIST, type Domain } from "@/types/dashboard";
import { MODALITY_LIST, type Modality } from "@/types/modality";
import type { Insights } from "@/lib/analytics/buildInsights";
import type { TimelineEntry } from "@/types/timeline";
import type { WeighIn } from "@/types/weighIn";
import type { NutritionDay, NutritionState } from "@/types/nutrition";
import type { NutritionMeta } from "@/lib/storage/nutritionStorage";
import type { InBodyRow } from "@/types/inbody";
import type { SugarWodRow } from "@/types/sugarwod";
import type { DataSource } from "@/App";

/** The id of the page's `h1`, which names every view panel (see `ViewPanel`). */
const VIEW_TITLE_ID = "view-title";

/**
 * A view's panel. Radix points a panel's `aria-labelledby` at its tab trigger, but this navigation is `SectionNav`, not `TabsTrigger`,
 * so that id never existed and the panel had no name (axe: `aria-valid-attr-value`, incomplete on every view). The panel is named by the
 * page heading instead, which is what it is the content of. Only one panel is rendered at a time, so the one heading names it.
 */
function ViewPanel(props: ComponentProps<typeof TabsContent>) {
  return <TabsContent aria-labelledby={VIEW_TITLE_ID} {...props} />;
}

// A stable empty, so a missing InBody file does not rebuild the Body and training report on every render.
const NO_SCANS: InBodyRow[] = [];

interface DashboardProps {
  insights: Insights;
  source: DataSource;
  range: DateRange | null;
  rangePreset: DateRangePreset;
  onRangeSelect: (range: DateRange | null, preset: DateRangePreset) => void;
  granularity: Granularity;
  onGranularityChange: (granularity: Granularity) => void;
  onReset: () => void;
  workoutRows: SugarWodRow[];
  workoutMeta: WorkoutMeta | null;
  bodyCompMeta: BodyCompMeta | null;
  onSnoozeStaleNudge: () => void;
  onSnoozeStaleBodyCompNudge: () => void;
  onRemoveDataset: (dataset: RemovableDataset) => void;
  onWorkoutFile: (file: File) => void;
  bodyComp: BodyCompState;
  onBodyCompFile: (file: File) => void;
  onSyncedWorkoutData: (rows: SugarWodRow[]) => void;
  onSyncedBodyCompData: (rows: InBodyRow[]) => void;
  onSyncedTimeline: (entries: TimelineEntry[]) => void;
  onSyncedWeighIns: (weighIns: WeighIn[]) => void;
  onSyncedNutrition: (days: NutritionDay[]) => void;
  /** The MyFitnessPal file's daily totals (docs/nutrition.md): the Nutrition view, the Protein and Intake and weight views, and its row in Settings. */
  nutrition: NutritionState;
  nutritionMeta: NutritionMeta | null;
  onNutritionFile: (file: File) => void;
  weighIns: WeighIn[];
  onSaveWeighIn: (weighIn: WeighIn) => void;
  onDeleteWeighIn: (date: string) => void;
  timeline: TimelineEntry[];
  onAddEntry: (entry: Omit<TimelineEntry, "id">) => string;
  onUpdateEntry: (entry: TimelineEntry) => void;
  onDeleteEntry: (id: string) => void;
}

export function Dashboard({
  insights,
  source,
  range,
  rangePreset,
  onRangeSelect,
  granularity,
  onGranularityChange,
  onReset,
  workoutRows,
  workoutMeta,
  bodyCompMeta,
  onSnoozeStaleNudge,
  onSnoozeStaleBodyCompNudge,
  onRemoveDataset,
  onWorkoutFile,
  bodyComp,
  onBodyCompFile,
  onSyncedWorkoutData,
  onSyncedBodyCompData,
  onSyncedTimeline,
  onSyncedWeighIns,
  onSyncedNutrition,
  nutrition,
  nutritionMeta,
  onNutritionFile,
  weighIns,
  onSaveWeighIn,
  onDeleteWeighIn,
  timeline,
  onAddEntry,
  onUpdateEntry,
  onDeleteEntry,
}: DashboardProps) {
  const [tab, setTab] = useState<string>(OVERVIEW_TAB);
  // A subject to open on the Timeline when it is reached from a row's "See on timeline" link. `nonce` re-keys the view so a second link replaces the first.
  const [timelineSubject, setTimelineSubject] = useState<{ key: string; nonce: number } | null>(null);
  // A subject to open on Progress when it is reached from a row in Overview's "What moved"; `nonce` re-keys the view the same way.
  const [progressSubject, setProgressSubject] = useState<{ key: string; nonce: number } | null>(null);
  // The view Settings was opened from, so its Back returns there. Nothing else reads it.
  const [settingsFrom, setSettingsFrom] = useState<string>(OVERVIEW_TAB);
  const { summary } = insights.dashboard;
  const settingsPage = tab === SETTINGS_TAB;
  // Overview and the Insights views read the whole history as of today, never
  // the selected range (see App.tsx and docs/overview.md).
  const usesRange = !settingsPage && sectionOf(tab) !== "Insights" && sectionOf(tab) !== "Overview" && sectionOf(tab) !== "Reports";
  // On the Reports view only the report sheet prints: the app around it is `print:hidden`.
  const reportPage = sectionOf(tab) === "Reports";
  // The classification note explains the views built from classified workouts: Training's, and
  // Overview's M/W/G chart. Elsewhere (Body, Insights, Reports, Settings) it was noise on every page.
  const showsClassificationNote = !settingsPage && (sectionOf(tab) === "Training" || sectionOf(tab) === "Overview");
  const today = dayjs().format("YYYY-MM-DD");
  // Only where the whole history is read as of today (Overview, Insights), and only for an
  // athlete's own upload: sample data is generated up to today and is never stored.
  // Both stale-file nudges are for an athlete: it is the athlete who re-exports, and a coach works from whatever file an athlete
  // sent. The role is the same per-device preference Settings sets, an athlete until chosen otherwise.
  const athlete = (readAudience() ?? "athlete") === "athlete";
  const staleness =
    source === "upload" && athlete && !usesRange && !settingsPage
      ? logStaleness({
          uploadedAt: workoutMeta?.uploadedAt ?? null,
          snoozedUntil: workoutMeta?.staleSnoozedUntil ?? null,
          lastWorkoutOn: lastLoggedDate(insights.allRows, today),
          today,
          now: dayjs().toISOString(),
        })
      : null;

  // The InBody file's line is on the Body composition view, where that file is read and its own "Replace file" already is.
  const bodyCompStale =
    source === "upload" && athlete && tab === BODY_COMP_TAB && bodyComp.status === "ready"
      ? bodyCompStaleness({
          uploadedAt: bodyCompMeta?.uploadedAt ?? null,
          snoozedUntil: bodyCompMeta?.staleSnoozedUntil ?? null,
          today,
          now: dayjs().toISOString(),
        })
      : null;

  // "All time" (range === null) has no explicit span of its own, so it falls
  // back to the log's own full bounds — the same span DateRangePicker uses
  // to size its calendar.
  const effectiveRange = range ?? insights.dateBounds;
  const dailyDisabled = effectiveRange ? !dailyGranularityFits(effectiveRange) : false;
  // The days the Training charts' data covers, so a share chart can mark a first or last bucket only partly inside it.
  const coverage = effectiveRange ? { start: effectiveRange.start.format("YYYY-MM-DD"), end: effectiveRange.end.format("YYYY-MM-DD") } : undefined;

  // Built once per data change, not on every render — JSON.stringify-ing the
  // full unfiltered workout log (and body composition, if present) is real work at
  // ~1,200 rows. Only used if "Send to a device" (Settings) actually starts a
  // host session (see SyncDialog). Data only: nothing about how the app looks
  // or is configured is ever offered.
  const syncOutgoing = useMemo<OutgoingDataset[]>(() => {
    const outgoing: OutgoingDataset[] = [{ dataset: "workout", json: JSON.stringify(workoutRows) }];
    if (bodyComp.status === "ready") {
      outgoing.push({ dataset: "bodyComp", json: JSON.stringify(bodyComp.rows) });
    }
    if (weighIns.length > 0) {
      outgoing.push({ dataset: "weighIns", json: JSON.stringify(weighIns) });
    }
    if (timeline.length > 0) {
      outgoing.push({ dataset: "timeline", json: JSON.stringify(timeline) });
    }
    if (nutrition.status === "ready") {
      outgoing.push({ dataset: "nutrition", json: JSON.stringify(nutrition.days) });
    }
    return outgoing;
  }, [workoutRows, bodyComp, weighIns, timeline, nutrition]);

  // The other views are separate chunks. Once Overview has rendered they are fetched in idle time, so by the time one is
  // opened it is already here and opens as fast as it did before they were split (see lazyViews.ts).
  useEffect(() => {
    preloadViews();
  }, []);

  // Widening the range out from under an active daily view (via the date
  // picker, not this control) would otherwise leave a chart stuck rendering
  // a granularity its own picker no longer offers.
  useEffect(() => {
    if (granularity === "daily" && dailyDisabled) onGranularityChange("weekly");
  }, [granularity, dailyDisabled, onGranularityChange]);

  const onSeeOnTimeline = useCallback(
    (key: string) => {
      setTimelineSubject((p) => ({ key, nonce: (p?.nonce ?? 0) + 1 }));
      setTab(TIMELINE_TAB);
      capture({ name: "tab_viewed", props: { tab: "Timeline", source } });
    },
    [source]
  );

  const onOpenProgressSubject = useCallback(
    (key: string) => {
      setProgressSubject((p) => ({ key, nonce: (p?.nonce ?? 0) + 1 }));
      setTab(LIFTS_TAB);
      capture({ name: "tab_viewed", props: { tab: "Progress", source } });
    },
    [source]
  );

  const onTabChange = useCallback(
    (value: string) => {
      setTab(value);
      setTimelineSubject(null);
      setProgressSubject(null);
      const label = value === SETTINGS_TAB ? "Settings" : (ALL_TABS.find((t) => t.value === value)?.label ?? value);
      capture({ name: "tab_viewed", props: { tab: label, source } });
    },
    [source]
  );

  // Settings is a tab like any other; this only remembers where it was opened from, for its Back.
  const openSettings = useCallback(() => {
    if (tab !== SETTINGS_TAB) setSettingsFrom(tab);
    onTabChange(SETTINGS_TAB);
  }, [tab, onTabChange]);

  // A workout's description by its day and title, for the domain, modality and Movements lists' opened rows. All three key their rows
  // by the same YY-MM-DD date and raw title as all_workouts, so one lookup serves them; the first of a same-day, same-title pair wins.
  const describe = useMemo(() => {
    const byKey = new Map<string, string>();
    for (const w of insights.modality.all_workouts) {
      const k = `${w.date}|${w.title}`;
      if (!byKey.has(k) && w.description) byKey.set(k, w.description);
    }
    return (date: string, title: string) => byKey.get(`${date}|${title}`);
  }, [insights.modality.all_workouts]);

  // A picked chart point followed to its workouts (ChartPick.tsx): a month on Overview or a lift's day on Lifts. It sets the same custom
  // date range the date picker would, through the same handler, so the scope line says what is showing and the picker undoes it.
  const openWorkouts = useCallback(
    (start: string, end: string) => {
      onRangeSelect({ start: dayjs(start).startOf("day"), end: dayjs(end).endOf("day") }, "custom");
      onTabChange(WORKOUTS_TAB);
      capturePick("opened");
    },
    [onRangeSelect, onTabChange]
  );

  // A stretch of a Training chart dragged to set the range (RangeDrag.tsx): the same custom range the date picker sets, and no change of view.
  const selectRange = useCallback(
    (start: string, end: string) => {
      onRangeSelect({ start: dayjs(start).startOf("day"), end: dayjs(end).endOf("day") }, "custom");
      capture({ name: "interaction_used", props: { interaction: "chart_range_dragged" } });
    },
    [onRangeSelect]
  );

  return (
    <div className="min-h-svh bg-background">
      {/* The first stop for a keyboard: past the strip, the four sections and Settings, straight to the page (WCAG 2.4.1). */}
      <a
        href="#content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2.5 focus:text-sm focus:font-medium focus:text-foreground focus:shadow-lg focus:outline-none focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      {/* The one sample-mode indicator: a full-width strip above the header,
          rather than a chip in it or notes scattered through the page. */}
      {source === "sample" ? (
        <div
          role="status"
          className={cn("flex items-center justify-center gap-2 border-b border-accent-border bg-accent-subtle px-5 py-2 text-center text-sm", reportPage && "print:hidden")}
        >
          <FlaskConical className="size-3.5 shrink-0 text-accent-link" aria-hidden="true" />
          {/* One line at phone width: what this is, and the way out. "Use your
              own" is the same reset as Settings' Start over, which sample mode
              runs without a confirmation since nothing here is stored. */}
          <span className="whitespace-nowrap">
            <strong className="font-medium">Sample data</strong>
            <span className="text-muted-foreground" aria-hidden="true">
              {" · "}
            </span>
            <button
              type="button"
              onClick={onReset}
              className="text-accent-link underline underline-offset-2 hover:no-underline"
            >
              Use your own
            </button>
          </span>
        </div>
      ) : null}

      {/* Two things only: where you are (the wordmark and the four sections)
          and one door to everything else (the Settings button). View scope lives
          with the content below; see ScopeLine. */}
      <header className={cn("border-b border-border", reportPage && "print:hidden")}>
        {/* From lg up, a three-column grid with equal outer tracks, so the
            sections sit at the true center of the page whatever the wordmark
            and Settings widths are. Narrower than that there isn't room for
            all three on one line, so the sections wrap onto their own row. */}
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center gap-x-10 px-5 sm:px-8 lg:grid lg:grid-cols-[1fr_auto_1fr]">
          <div className="flex h-16 shrink-0 items-center gap-3">
            <SwiftMark className="[&_img]:h-7" />
            <BrandMark />
          </div>
          <div className="order-last -mx-5 w-[calc(100%+2.5rem)] border-t border-border px-5 sm:-mx-8 sm:w-[calc(100%+4rem)] sm:px-8 lg:order-none lg:mx-0 lg:w-auto lg:border-t-0 lg:px-0">
            <SectionLinks value={tab} onValueChange={onTabChange} />
          </div>
          <div className="ml-auto lg:ml-0 lg:justify-self-end">
            <SettingsButton active={settingsPage} onOpen={openSettings} />
          </div>
        </div>
      </header>

      <main id="content" tabIndex={-1} className={cn("mx-auto w-full max-w-7xl px-5 py-8 outline-none sm:px-8 sm:py-12", reportPage && "sm:py-8 print:max-w-none print:p-0")}>
        {/* A report's controls and sheet are the page, so its heading block is tighter than a view's (R-61): the sheet starts higher. */}
        <div className={cn("mb-8 flex flex-col gap-6", reportPage && "mb-5 gap-4 print:hidden")}>
          <div className="flex flex-col gap-3">
            <h1 id={VIEW_TITLE_ID} className="text-3xl font-semibold tracking-[-0.03em] break-words sm:text-[44px] sm:leading-[1.05]">
              {pageTitleOf(tab)}
            </h1>
            {pageSubtitleOf(tab) ? (
              <p className="-mt-1 max-w-2xl text-sm text-muted-foreground">{pageSubtitleOf(tab)}</p>
            ) : null}
          </div>
          {/* A ruled row of its own: what the page is (heading, definition)
              ends above the line; how you're viewing it starts below. */}
          {/* A report page has no scope row: its period is in the controls, labeled "for all four reports", so a sentence here only repeated it (R-63). */}
          {settingsPage || (reportPage && source !== "upload") ? null : (
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3 border-t border-border pt-5">
            {usesRange && insights.dateBounds ? (
              <ScopeLine
                dateBounds={insights.dateBounds}
                range={range}
                rangePreset={rangePreset}
                onRangeSelect={onRangeSelect}
                granularity={granularity}
                onGranularityChange={onGranularityChange}
                dailyDisabled={dailyDisabled}
                covers={summary.total_logged > 0 ? `${formatDate(summary.date_start)} – ${formatDate(summary.date_end)}` : null}
              />
            ) : reportPage ? null : sectionOf(tab) === "Overview" ? (
              // Overview is where things stand now. The last logged date explains
              // low recent numbers on an old export without a stat of its own.
              <p className="text-base text-muted-foreground">{overviewScopeSentence(insights.allRows, today)}</p>
            ) : (
              // Progress and Timeline are computed in App.tsx
              // from the full, unfiltered history as of today — saying so
              // beats showing a date control that silently does nothing here.
              <p className="text-base text-muted-foreground">
                {tab === RELATIVE_STRENGTH_TAB
                  ? "Uses your full history."
                  : tab === PROTEIN_TAB || tab === INTAKE_WEIGHT_TAB
                    ? "Choose a period below."
                    : "Verdicts use your full history, as of today."}{" "}
                The Training date range doesn't apply here.
              </p>
            )}
            {/* Sample mode already says so in the strip above the header. */}
            {source === "upload" ? (
              <div className="ml-auto flex items-center gap-2 font-mono text-xs text-muted-foreground">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden="true" />
                Stored in this browser only
              </div>
            ) : null}
          </div>
          )}
          {staleness ? (
            <StaleLogNudge
              staleness={staleness}
              today={today}
              includeLastWorkout={sectionOf(tab) !== "Overview"}
              onWorkoutFile={onWorkoutFile}
              onSnooze={onSnoozeStaleNudge}
            />
          ) : null}
          {bodyCompStale ? (
            <StaleBodyCompNudge
              staleness={bodyCompStale}
              today={today}
              onBodyCompFile={onBodyCompFile}
              onSnooze={onSnoozeStaleBodyCompNudge}
            />
          ) : null}
          {settingsPage ? null : <SubNav value={tab} onValueChange={onTabChange} />}
        </div>

        <Tabs value={tab} onValueChange={onTabChange} className="gap-6">
          <ViewPanel value={OVERVIEW_TAB}>
            <OverviewTab
              insights={insights}
              workouts={workoutRows}
              scans={bodyComp.status === "ready" ? bodyComp.rows : []}
              weighIns={weighIns}
              timeline={timeline}
              onNavigate={onTabChange}
              onOpenProgressSubject={onOpenProgressSubject}
              onOpenWorkouts={openWorkouts}
            />
          </ViewPanel>

          <ViewPanel value={WORKOUTS_TAB}>
            <LazyView>
              <WorkoutsTab data={insights.modality} summary={insights.dashboard.summary} ranged={range !== null} />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={LIFT_HISTORY_TAB}>
            <LazyView>
              <LiftHistoryTab dashboard={insights.dashboard} onOpenWorkouts={openWorkouts} onSelectRange={selectRange} />
            </LazyView>
          </ViewPanel>

          {DOMAIN_LIST.map((domain: Domain) => (
            <ViewPanel key={domain} value={`domain:${domain}`}>
              <LazyView>
                <DomainTab domain={domain} data={insights.dashboard} granularity={granularity} coverage={coverage} onSelectRange={selectRange} onOpen={onTabChange} describe={describe} />
              </LazyView>
            </ViewPanel>
          ))}

          {MODALITY_LIST.map((modality: Modality) => (
            <ViewPanel key={modality} value={`modality:${modality}`}>
              <LazyView>
                <ModalityTab modality={modality} data={insights.modality} granularity={granularity} coverage={coverage} onSelectRange={selectRange} onOpen={onTabChange} describe={describe} />
              </LazyView>
            </ViewPanel>
          ))}

          <ViewPanel value={MOVEMENTS_TAB}>
            <LazyView>
              <MovementsTab data={insights.movements} granularity={granularity} coverage={coverage} onSelectRange={selectRange} describe={describe} />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={NUTRITION_TAB}>
            <LazyView>
              <NutritionTab
                state={nutrition}
                granularity={granularity}
                range={range}
                coverage={coverage}
                onSelectRange={selectRange}
                onFile={onNutritionFile}
              />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={BODY_COMP_TAB}>
            <LazyView>
              <BodyCompTab
                state={bodyComp}
                granularity={granularity}
                range={range}
                coverage={coverage}
                onSelectRange={selectRange}
                onFile={onBodyCompFile}
                dashboard={insights.dashboard}
                weighIns={weighIns}
                onSaveWeighIn={onSaveWeighIn}
                onDeleteWeighIn={onDeleteWeighIn}
              />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={LIFTS_TAB}>
            <LazyView>
              <LiftsTab key={progressSubject?.nonce ?? 0} workouts={workoutRows} scans={bodyComp.status === "ready" ? bodyComp.rows : []} weighIns={weighIns} onSeeOnTimeline={onSeeOnTimeline} focusSubjectKey={progressSubject?.key ?? null} />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={SETTINGS_TAB}>
            <SettingsPage
              source={source}
              workoutRows={workoutRows}
              onWorkoutFile={onWorkoutFile}
              bodyComp={bodyComp}
              onBodyCompFile={onBodyCompFile}
              timeline={timeline}
              weighIns={weighIns}
              syncOutgoing={syncOutgoing}
              onSyncedWorkoutData={onSyncedWorkoutData}
              onSyncedBodyCompData={onSyncedBodyCompData}
              onSyncedTimeline={onSyncedTimeline}
              onSyncedWeighIns={onSyncedWeighIns}
              nutrition={nutrition}
              onNutritionFile={onNutritionFile}
              onSyncedNutrition={onSyncedNutrition}
              nutritionUploadedAt={nutritionMeta?.uploadedAt ?? null}
              nutritionSource={nutritionMeta?.source ?? null}
              onReset={onReset}
              onRemoveDataset={onRemoveDataset}
              uploadedAt={workoutMeta?.uploadedAt ?? null}
              bodyCompUploadedAt={bodyCompMeta?.uploadedAt ?? null}
              onBack={() => onTabChange(settingsFrom)}
              backLabel={sectionOf(settingsFrom)}
            />
          </ViewPanel>

          {/* The four reports share a period and an athlete name for as long as this log is loaded (reportSession.tsx); a replaced log starts them over. */}
          <ReportSessionProvider resetKey={workoutRows}>
            <ViewPanel value={REPORTS_TAB}>
              <LazyView>
                <ReportsTab workouts={workoutRows} timeline={timeline} scans={bodyComp.status === "ready" ? bodyComp.rows : []} weighIns={weighIns} />
              </LazyView>
            </ViewPanel>

            <ViewPanel value={TRAINING_MIX_REPORT_TAB}>
              <LazyView>
                <TrainingMixTab parsedRows={insights.allRows} />
              </LazyView>
            </ViewPanel>

            <ViewPanel value={BODY_TRAINING_REPORT_TAB}>
              <LazyView>
                <BodyTrainingTab parsedRows={insights.allRows} scans={bodyComp.status === "ready" ? bodyComp.rows : NO_SCANS} weighIns={weighIns} timeline={timeline} onBodyCompFile={onBodyCompFile} onOpenBody={() => onTabChange(BODY_COMP_TAB)} />
              </LazyView>
            </ViewPanel>

            <ViewPanel value={SKILLS_REPORT_TAB}>
              <LazyView>
                <SkillsTab parsedRows={insights.allRows} />
              </LazyView>
            </ViewPanel>
          </ReportSessionProvider>

          <ViewPanel value={RELATIVE_STRENGTH_TAB}>
            <LazyView>
              <RelativeStrengthTab workouts={workoutRows} scans={bodyComp.status === "ready" ? bodyComp.rows : []} weighIns={weighIns} onBodyCompFile={onBodyCompFile} onOpenBody={() => onTabChange(BODY_COMP_TAB)} />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={PROTEIN_TAB}>
            <LazyView>
              <ProteinTab nutrition={nutrition} onNutritionFile={onNutritionFile} scans={bodyComp.status === "ready" ? bodyComp.rows : NO_SCANS} weighIns={weighIns} onBodyCompFile={onBodyCompFile} onOpenBody={() => onTabChange(BODY_COMP_TAB)} />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={INTAKE_WEIGHT_TAB}>
            <LazyView>
              <IntakeWeightTab nutrition={nutrition} onNutritionFile={onNutritionFile} scans={bodyComp.status === "ready" ? bodyComp.rows : NO_SCANS} weighIns={weighIns} />
            </LazyView>
          </ViewPanel>

          <ViewPanel value={TIMELINE_TAB}>
            <LazyView>
              <TimelineTab
                key={timelineSubject?.nonce ?? 0}
                workouts={workoutRows}
                scans={bodyComp.status === "ready" ? bodyComp.rows : []}
                weighIns={weighIns}
                timeline={timeline}
                onAddEntry={onAddEntry}
                onUpdateEntry={onUpdateEntry}
                onDeleteEntry={onDeleteEntry}
                initialSubjectKey={timelineSubject?.key ?? null}
              />
            </LazyView>
          </ViewPanel>
        </Tabs>

        {/* Only the classification note lives here. A privacy line used to close every page; the scope row's "Stored in this
            browser only" already says it on every view (and Settings in its own words), and in sample mode it was not true. */}
        {showsClassificationNote ? (
        <footer className={cn("mt-12 border-t border-border pt-6 text-xs leading-relaxed text-muted-foreground", reportPage && "print:hidden")}>
            <p className="max-w-3xl">
              Workouts are classified automatically from their names and descriptions, so a workout
              can land somewhere surprising if your gym names things unusually — every tab shows its
              reasoning so you can check. Flexibility sits low for almost everyone, because mobility
              work rarely gets logged as its own entry rather than because nobody stretches.
              {insights.modality.unclassified_count > 0 ? (
                <>
                  {" "}
                  {insights.modality.unclassified_count.toLocaleString()} of{" "}
                  {summary.total_logged.toLocaleString()} entries had no recognizable movement in them
                  and sit outside the M/W/G split.
                </>
              ) : null}
            </p>
        </footer>
        ) : null}
      </main>
    </div>
  );
}
