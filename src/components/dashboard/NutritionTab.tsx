import { Utensils } from "lucide-react";
import { useMemo, useRef } from "react";
import dayjs from "dayjs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { FileEmptyState } from "./EmptyState";
import { BodyCompLineChart } from "./charts/BodyCompLineChart";
import { ConsistencyChart } from "./charts/ConsistencyChart";
import { RangeStrip, useRangeDrag } from "./charts/RangeDrag";
import { ChartViewToggle, DataTable, useChartView } from "./charts/ChartTable";
import { FilePickerButton } from "./FilePickerButton";
import { buildNutritionData, thinNutritionBucket, type NutritionAverages, type NutritionDayStatus } from "@/lib/analytics/nutrition";
import { NUTRITION_THIN_BUCKET_DAYS } from "@/lib/analytics/insightConfig";
import type { DateRange } from "@/lib/analytics/dateRange";
import { bucketBounds, bucketKey, formatBucketLabel, GRANULARITY_NOUN, type Granularity } from "@/lib/analytics/granularity";
import { longDate } from "@/lib/analytics/insights/display";
import { NUTRITION_FILE_ACCEPT, type NutritionState } from "@/types/nutrition";

interface NutritionTabProps {
  state: NutritionState;
  granularity: Granularity;
  /** The dashboard's selected date range; days outside it are left out. `null` is all time. */
  range: DateRange | null;
  /** The days the charts cover, YYYY-MM-DD, so a drag is held inside them. */
  coverage?: { start: string; end: string } | undefined;
  /** Sets the date range from a drag across a chart (see RangeDrag.tsx). */
  onSelectRange?: ((start: string, end: string) => void) | undefined;
  onFile: (file: File) => void;
}

const whole = (v: number) => Math.round(v).toLocaleString();

const METRICS: { key: keyof NutritionAverages; label: string; unit: string }[] = [
  { key: "kcal", label: "Calories", unit: "kcal" },
  { key: "proteinG", label: "Protein", unit: "g" },
  { key: "carbsG", label: "Carbohydrate", unit: "g" },
  { key: "fatG", label: "Fat", unit: "g" },
];

const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

/** Why a day was left out, as its row in the list says it. */
const REASON: Record<Exclude<NutritionDayStatus, "counted">, string> = {
  partial: "Under half your median day",
  implausible: "Over twice your median day",
};

/**
 * The Nutrition section's one view: the MyFitnessPal file's daily totals, as a record (docs/nutrition.md, N10 to N12).
 *
 * It relates intake to nothing. There is no workout, scan or weight on this page, and no sentence about cause; putting intake
 * beside body weight is the Insights views' job. Every number says how many days it rests on: an unlogged day is not a day,
 * and a partly logged or implausible one (`judgeNutritionDays`, against the athlete's whole history) is left out of every
 * average and listed at the bottom with its reason. The date range and grouping apply, as on Training and Body.
 */
export function NutritionTab({ state, granularity, range, coverage, onSelectRange, onFile }: NutritionTabProps) {
  const gridRef = useRef<HTMLDivElement>(null);
  const stripRef = useRef<HTMLDivElement>(null);
  const [view] = useChartView();
  const data = useMemo(
    () =>
      state.status === "ready"
        ? buildNutritionData(
            state.days,
            range ? { start: range.start.format("YYYY-MM-DD"), end: range.end.format("YYYY-MM-DD") } : null,
            (day) => bucketKey(dayjs(day), granularity)
          )
        : null,
    [state, range, granularity]
  );

  // One strip on a touch screen, standing for the bar chart (every bucket with a logged day), as on Body composition.
  const strip = useRangeDrag({
    containerRef: gridRef,
    hostRef: stripRef,
    buckets: data?.buckets.map((b) => b.bucket) ?? [],
    granularity,
    coverage,
    layout: { kind: "bands" },
    onSelect: onSelectRange,
  });

  if (!data) {
    return (
      <FileEmptyState
        state={state.status === "ready" ? { status: "idle" } : state}
        onFile={onFile}
        eyebrow={
          <>
            <Utensils className="size-4" aria-hidden="true" />
            MyFitnessPal or Cal AI
          </>
        }
        title="What you ate, day by day"
        points={[
          "Calories, protein, carbohydrate and fat for your average counted day",
          "Trends by week or month, and which days you logged",
          "Partly logged days left out of averages and listed, never hidden",
        ]}
        buttonLabel="Add your food diary"
        loadingLabel="Reading your food diary…"
        which="From MyFitnessPal, the file whose name starts with Nutrition-Summary. From Cal AI, the report PDF."
        preview="nutrition"
        accept={NUTRITION_FILE_ACCEPT}
      >
        Swift keeps each day's calories, protein, carbohydrate and fat, and nothing else from the file: no foods, meal names, times or notes.
      </FileEmptyState>
    );
  }

  const noun = GRANULARITY_NOUN[granularity];
  const leftOut = data.partial + data.implausible;
  const leftOutDays = data.days.filter((d) => d.status !== "counted").reverse();
  const hasTrend = data.buckets.length >= 2;
  // A point resting on too few counted days is drawn apart from the line (NUTRITION_THIN_BUCKET_DAYS), as a share chart draws a
  // bucket of few workouts; daily grouping never is, since a day holds one day. Held to the date range the athlete chose, not
  // `coverage`: at all time that is the workout log's span, which says nothing about the diary's first or last week.
  const chosen = range ? { start: range.start.format("YYYY-MM-DD"), end: range.end.format("YYYY-MM-DD") } : null;
  const thin = new Set(
    data.buckets
      .filter((b) => b.averages && thinNutritionBucket(b.countedDays, bucketBounds(b.bucket, granularity), chosen))
      .map((b) => b.bucket)
  );

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-3 pb-2">
          <CardTitle className="text-sm font-medium">Food diary</CardTitle>
          <FilePickerButton onFile={onFile} ariaLabel="Replace file, food diary" accept={NUTRITION_FILE_ACCEPT}>
            Replace file
          </FilePickerButton>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
            Each day's calories, protein, carbohydrate and fat from your food diary. Foods, meal names, times and notes are not kept.
          </p>
          <p className="text-sm tabular">
            {data.logged === 0
              ? "No days logged in this date range."
              : `${plural(data.logged, "day")} logged, ${data.counted.toLocaleString()} counted${data.lastLogged ? `, most recent ${longDate(data.lastLogged)}` : ""}.`}
            {leftOut > 0 ? ` ${plural(leftOut, "day")} left out, listed below.` : ""}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Average counted day</CardTitle>
        </CardHeader>
        <CardContent>
          {data.averages ? (
            <>
              <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-4">
                {METRICS.map((m) => (
                  <div key={m.key} className="flex flex-col gap-0.5">
                    <dt className="text-xs text-muted-foreground">{m.label}</dt>
                    <dd className="text-2xl font-semibold tracking-tight tabular">
                      {whole(data.averages![m.key])}
                      <span className="ml-1 text-sm font-normal text-muted-foreground">{m.unit}</span>
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="mt-3 text-xs text-muted-foreground">Per counted day, over {plural(data.counted, "day")}.</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {data.logged === 0 ? "Nothing to average in this date range." : "No day in this date range counts, so there is nothing to average."}
            </p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-baseline justify-between gap-3 pb-2">
          <CardTitle className="text-sm font-medium">Trends</CardTitle>
          {hasTrend ? <ChartViewToggle /> : null}
        </CardHeader>
        <CardContent>
          {hasTrend && view === "table" ? (
            <DataTable
              caption={`Days logged and the average counted day, ${noun} by ${noun}`}
              columns={[
                { label: noun[0]!.toUpperCase() + noun.slice(1) },
                { label: "Days logged", numeric: true },
                { label: "Days counted", numeric: true },
                ...METRICS.map((m) => ({ label: `${m.label} (${m.unit})`, numeric: true })),
              ]}
              rows={[...data.buckets].reverse().map((b) => [
                formatBucketLabel(b.bucket, granularity),
                b.loggedDays,
                b.countedDays,
                ...METRICS.map((m) => (b.averages ? whole(b.averages[m.key]) : "—")),
              ])}
            />
          ) : hasTrend ? (
            <>
              {strip.enabled ? (
                <div className="mb-4">
                  <RangeStrip handlers={strip.strip} stripRef={stripRef} drag={strip.drag} />
                  <p className="hidden text-xs text-muted-foreground pointer-fine:block">Drag across a chart to set the date range.</p>
                </div>
              ) : null}
              <div ref={gridRef} className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
                <div>
                  {/* First, so the touch strip maps a drag from this chart's grid lines (RangeDrag.tsx), as on Body composition. */}
                  <div className="mb-1 flex items-baseline justify-between gap-2">
                    <h2 className="text-sm font-medium">Days logged</h2>
                    <span className="text-xs text-muted-foreground tabular">
                      {data.counted.toLocaleString()} of {data.logged.toLocaleString()} counted
                    </span>
                  </div>
                  <ConsistencyChart
                    buckets={data.buckets.map((b) => ({ bucket: b.bucket, count: b.loggedDays }))}
                    secondaryBuckets={data.buckets.map((b) => ({ bucket: b.bucket, count: b.countedDays }))}
                    seriesLabel="Days logged"
                    secondaryLabel="Days counted"
                    granularity={granularity}
                    className="h-[200px] w-full min-w-0"
                    coverage={coverage}
                    onRangeSelect={onSelectRange}
                  />
                </div>
                {METRICS.map((m) => (
                  <BodyCompLineChart
                    key={m.key}
                    seriesLabel={m.label}
                    unit={m.unit}
                    unitOnAxis={m.unit !== "kcal"}
                    granularity={granularity}
                    coverage={coverage}
                    onRangeSelect={onSelectRange}
                    formatValue={whole}
                    thinLabel={`Fewer than ${NUTRITION_THIN_BUCKET_DAYS} counted days, not joined to the line`}
                    data={data.buckets.map((b) => ({
                      bucket: b.bucket,
                      value: b.averages ? b.averages[m.key] : null,
                      thin: thin.has(b.bucket),
                      detail: plural(b.countedDays, "counted day"),
                    }))}
                  />
                ))}
              </div>
              <p className="mt-4 text-xs text-muted-foreground">Each point is the average counted day in its {noun}.</p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              {range
                ? `Fewer than two ${noun}s in this date range have a logged day. Widen the range or choose a finer grouping to chart a trend.`
                : `Fewer than two ${noun}s have a logged day. Choose a finer grouping to chart a trend.`}
            </p>
          )}
        </CardContent>
      </Card>

      {leftOutDays.length > 0 && data.medianKcal !== null ? (
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Days left out</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
              Your median logged day is {whole(data.medianKcal)} kcal. A day under half of it is probably only partly logged, and
              one over twice it is unlikely to be right, so neither counts toward an average.
            </p>
            <DataTable
              caption="Days left out of the averages"
              columns={[{ label: "Day" }, { label: "Calories (kcal)", numeric: true }, { label: "Why" }]}
              rows={leftOutDays.map((d) => [longDate(d.date), whole(d.kcal), REASON[d.status as Exclude<NutritionDayStatus, "counted">]])}
            />
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
