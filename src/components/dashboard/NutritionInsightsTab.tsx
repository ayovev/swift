import { useMemo } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { PeriodControl, useReportPeriod } from "@/components/reports/reportShared";
import { bucketTickInterval, formatBucketLabel, GRANULARITY_NOUN } from "@/lib/analytics/granularity";
import { PV_BODY_NEAREST_READING_DAYS } from "@/lib/analytics/insightConfig";
import { readingsFromInBody, weightBandLb } from "@/lib/analytics/insights/bodyReadings";
import { longDate } from "@/lib/analytics/insights/display";
import {
  buildIntakeWeight,
  buildProtein,
  gPerLbText,
  nutritionPeriod,
  type IntakeWeightBucket,
  type NutritionPeriod,
} from "@/lib/analytics/insights/nutritionInsights";
import type { NutritionAverages } from "@/lib/analytics/nutrition";
import type { WeightChange } from "@/lib/analytics/overview";
import { pooledReadings, pooledScanRows } from "@/lib/analytics/weighIns";
import type { InBodyRow } from "@/types/inbody";
import { NUTRITION_FILE_ACCEPT, type NutritionState } from "@/types/nutrition";
import type { WeighIn } from "@/types/weighIn";
import { BodyCompLineChart } from "./charts/BodyCompLineChart";
import { AXIS_PROPS, NUM_AXIS_WIDTH, niceAxisTicks, TIME_AXIS_PROPS } from "./charts/chartUtils";
import { ChartViewToggle, DataTable, seriesSummary, useChartView } from "./charts/ChartTable";
import { AlertCircle, Utensils } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CompactEmptyState, FileButton, NeedsBodyWeight } from "./EmptyState";
import dayjs from "dayjs";

/**
 * Insights → Protein and Insights → Intake and weight (docs/nutrition.md, N13 to N15). The rules are in
 * `lib/analytics/insights/nutritionInsights.ts`: days are judged as on the Nutrition page, body weight for a day is Relative strength's
 * ladder, a weight change is the noise band's rule, and no sentence relates intake to weight. Both views take their own period from the
 * app's one set of presets (not the Training date range, and not full history: intake over years is not a useful window), defaulting to
 * the last six months. The period is state in the view and is never stored.
 */
interface NutritionInsightsProps {
  nutrition: NutritionState;
  onNutritionFile: (file: File) => void;
  /** InBody scans, when loaded. */
  scans: readonly InBodyRow[];
  weighIns: readonly WeighIn[];
  /** Adds an InBody file, offered when there is no body weight. */
  onBodyCompFile?: (file: File) => void;
  /** Opens the Body composition page, where weigh-ins are logged. */
  onOpenBody?: () => void;
  /** YYYY-MM-DD; today unless a test says otherwise. */
  asOf?: string;
}

const whole = (v: number) => Math.round(v).toLocaleString();
const lb = (v: number) => String(Number(v.toFixed(1)));
const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
const capitalized = (s: string) => s[0]!.toUpperCase() + s.slice(1);

const PERIOD_HINT = "Your own period for this view. The Training date range doesn't apply here.";

/** What either view shows before there is a food diary (MyFitnessPal or Cal AI): what it needs, and the button that adds it here. */
function NeedsNutrition({ view, nutrition, onNutritionFile }: { view: string } & Pick<NutritionInsightsProps, "nutrition" | "onNutritionFile">) {
  return (
    <CompactEmptyState
      icon={<Utensils />}
      title={`${view} needs your food diary`}
      actions={
        <FileButton
          onFile={onNutritionFile}
          loading={nutrition.status === "loading"}
          label="Add your food diary"
          loadingLabel="Reading your food diary…"
          accept={NUTRITION_FILE_ACCEPT}
        />
      }
    >
      <p>Add the Nutrition-Summary file from your MyFitnessPal export, or your Cal AI report. The same file fills the Nutrition page.</p>
      {nutrition.status === "error" ? (
        <Alert variant="destructive" className="mt-3">
          <AlertCircle className="size-4" aria-hidden="true" />
          <AlertTitle>That file didn't work</AlertTitle>
          <AlertDescription>{nutrition.message}</AlertDescription>
        </Alert>
      ) : null}
    </CompactEmptyState>
  );
}

function usePeriod(asOf: string | undefined, nutrition: NutritionState) {
  const today = useMemo(() => asOf ?? dayjs().format("YYYY-MM-DD"), [asOf]);
  const state = useReportPeriod(today, "last_6_months");
  const days = nutrition.status === "ready" ? nutrition.days : null;
  const period = useMemo(() => (days ? nutritionPeriod(days, state.start, state.end) : null), [days, state.start, state.end]);
  const span = useMemo(() => {
    if (!days || days.length === 0) return null;
    const dates = days.map((d) => d.date).sort();
    return { first: dates[0]!, last: dates.at(-1)! };
  }, [days]);
  return { today, state, period, span };
}

function PeriodCard({ today, state }: { today: string; state: ReturnType<typeof useReportPeriod> }) {
  return (
    <section aria-label="Period" className="rounded-lg border border-border p-4">
      <PeriodControl state={state} today={today} hint={PERIOD_HINT} />
    </section>
  );
}

/** A period the log does not reach, said with the log's own span so the reason is visible. */
function nothingInPeriod(span: { first: string; last: string } | null): string {
  return span
    ? `No counted day in this period. Your nutrition log runs from ${longDate(span.first)} to ${longDate(span.last)}.`
    : "No counted day in this period.";
}

function useReadings(scans: readonly InBodyRow[], weighIns: readonly WeighIn[]) {
  const readings = useMemo(() => pooledReadings(readingsFromInBody(scans), weighIns), [scans, weighIns]);
  const bandLb = useMemo(() => weightBandLb(pooledScanRows(scans, weighIns)), [scans, weighIns]);
  return { readings, bandLb };
}

// ── Protein ──────────────────────────────────────────────────────────────

export function ProteinTab({ nutrition, onNutritionFile, scans, weighIns, asOf, onBodyCompFile, onOpenBody }: NutritionInsightsProps) {
  const { today, state, period, span } = usePeriod(asOf, nutrition);
  const { readings } = useReadings(scans, weighIns);
  const [view] = useChartView();
  const data = useMemo(
    () => (nutrition.status === "ready" && period ? buildProtein(nutrition.days, readings, period) : null),
    [nutrition, readings, period]
  );

  if (nutrition.status !== "ready") return <NeedsNutrition view="Protein" nutrition={nutrition} onNutritionFile={onNutritionFile} />;
  if (!data || data.status === "no-readings") {
    return (
      <NeedsBodyWeight title="Protein per pound needs a body weight" onBodyCompFile={onBodyCompFile} onOpenBody={onOpenBody}>
        It divides each day's protein by your body weight that day. Add an InBody file or log a weigh-in.
      </NeedsBodyWeight>
    );
  }

  const noun = GRANULARITY_NOUN[data.period.grouping];
  const charted = data.buckets.filter((b) => b.gPerLb !== null).length >= 2;

  return (
    <div className="flex flex-col gap-6">
      <PeriodCard today={today} state={state} />

      {data.days.length === 0 ? (
        <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground">{nothingInPeriod(span)}</p>
      ) : (
        <>
          <Card>
            <CardHeader className="pb-2">
              <CardTitle className="text-sm font-medium">Average counted day</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <dl className="grid grid-cols-2 gap-x-8 gap-y-4 sm:grid-cols-3">
                <Stat label="Protein per pound of body weight" value={gPerLbText(data.gPerLb!)} />
                <Stat label="Protein" value={whole(data.proteinG!)} unit="g" />
                <Stat label="Body weight" value={lb(data.weightLb!)} unit="lb" />
              </dl>
              <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
                Per counted day, over {plural(data.days.length, "day")}.
                {data.leftOutDays > 0 ? ` ${plural(data.leftOutDays, "logged day")} left out as partly logged or implausible, listed on Nutrition.` : ""}
                {data.approximateDays > 0
                  ? ` ${plural(data.approximateDays, "day")} used a body weight from a reading more than ${PV_BODY_NEAREST_READING_DAYS} days away, so ${data.approximateDays === 1 ? "its figure is" : "their figures are"} approximate.`
                  : ""}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-baseline justify-between gap-3 pb-2">
              <CardTitle className="text-sm font-medium">Over time</CardTitle>
              {charted ? <ChartViewToggle /> : null}
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              {charted && view === "chart" ? (
                <BodyCompLineChart
                  seriesLabel="Protein per pound (g/lb)"
                  unit="g/lb"
                  unitOnAxis={false}
                  granularity={data.period.grouping}
                  formatValue={(v) => v.toFixed(2)}
                  minPad={0.05}
                  data={data.buckets.map((b) => ({ bucket: b.bucket, value: b.gPerLb }))}
                />
              ) : (
                <DataTable
                  caption={`Protein per counted day, ${noun} by ${noun}`}
                  columns={[
                    { label: capitalized(noun) },
                    { label: "Days counted", numeric: true },
                    { label: "Protein (g)", numeric: true },
                    { label: "Protein (g/lb)", numeric: true },
                    { label: "Approximate weight", numeric: true },
                  ]}
                  rows={[...data.buckets].reverse().map((b) => [
                    formatBucketLabel(b.bucket, data.period.grouping),
                    b.countedDays,
                    b.proteinG === null ? "—" : whole(b.proteinG),
                    b.gPerLb === null ? "—" : b.gPerLb.toFixed(2),
                    b.approximateDays,
                  ])}
                />
              )}
              <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
                Each {charted && view === "chart" ? "point" : "row"} is the average counted day in its {noun}: grams of protein logged, over your body weight that day.
                Body weight comes from a reading that day, a line between the readings either side, or the nearest reading.
              </p>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function Stat({ label, value, unit }: { label: string; value: string; unit?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="text-2xl font-semibold tracking-tight tabular">
        {value}
        {unit ? <span className="ml-1 text-sm font-normal text-muted-foreground">{unit}</span> : null}
      </dd>
    </div>
  );
}

// ── Intake and weight ────────────────────────────────────────────────────

const MACROS: { key: keyof NutritionAverages; label: string; unit: string }[] = [
  { key: "kcal", label: "Calories", unit: "kcal" },
  { key: "proteinG", label: "Protein", unit: "g" },
  { key: "carbsG", label: "Carbohydrate", unit: "g" },
  { key: "fatG", label: "Fat", unit: "g" },
];

/** "188 lb to 184 lb, down 4 lb" or "188 lb to 186 lb, within normal variation". What the scale said; never why. */
export function changeText(firstLb: number, lastLb: number, change: WeightChange): string {
  const span = `${lb(firstLb)} lb to ${lb(lastLb)} lb`;
  if (change.kind === "within") return `${span}, within normal variation`;
  return `${span}, ${change.lb > 0 ? "up" : "down"} ${lb(Math.abs(change.lb))} lb`;
}

function bucketWeightText(b: IntakeWeightBucket): string {
  if (b.change && b.firstLb !== null && b.lastLb !== null) return changeText(b.firstLb, b.lastLb, b.change);
  if (b.readings === 1 && b.meanWeightLb !== null) return `${lb(b.meanWeightLb)} lb, one reading`;
  return "—";
}

export function IntakeWeightTab({ nutrition, onNutritionFile, scans, weighIns, asOf }: NutritionInsightsProps) {
  const { today, state, period, span } = usePeriod(asOf, nutrition);
  const { readings, bandLb } = useReadings(scans, weighIns);
  const [view] = useChartView();
  const data = useMemo(
    () => (nutrition.status === "ready" && period ? buildIntakeWeight(nutrition.days, readings, bandLb, period) : null),
    [nutrition, readings, bandLb, period]
  );

  if (nutrition.status !== "ready") return <NeedsNutrition view="Intake and weight" nutrition={nutrition} onNutritionFile={onNutritionFile} />;
  if (!data) return null;

  const noun = GRANULARITY_NOUN[data.period.grouping];
  const first = data.readings[0];
  const last = data.readings.at(-1);
  const enough = data.buckets.length >= 2 && (data.buckets.some((b) => b.intake) || data.buckets.some((b) => b.meanWeightLb !== null));

  return (
    <div className="flex flex-col gap-6">
      <PeriodCard today={today} state={state} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Intake</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {data.intake ? (
              <>
                <dl className="grid grid-cols-2 gap-x-8 gap-y-4">
                  {MACROS.map((m) => (
                    <Stat key={m.key} label={m.label} value={whole(data.intake![m.key])} unit={m.unit} />
                  ))}
                </dl>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  Per counted day, over {plural(data.countedDays, "day")}.
                  {data.leftOutDays > 0 ? ` ${plural(data.leftOutDays, "logged day")} left out as partly logged or implausible, listed on Nutrition.` : ""}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">{nothingInPeriod(span)}</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-medium">Body weight</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            {readings.length === 0 ? (
              <p className="text-sm text-muted-foreground">No body weight yet. Add an InBody file or a weigh-in under Body.</p>
            ) : data.change && first && last ? (
              <>
                <p className="text-2xl font-semibold tracking-tight tabular">{changeText(first.weightLb, last.weightLb, data.change)}</p>
                <p className="text-xs leading-relaxed text-muted-foreground">
                  First reading in this period ({longDate(first.date)}) to the last ({longDate(last.date)}), over {plural(data.readings.length, "reading")}. A change of{" "}
                  {lb(data.bandLb)} lb or less is within normal variation.
                </p>
              </>
            ) : first ? (
              <p className="text-sm text-muted-foreground">One reading in this period ({lb(first.weightLb)} lb on {longDate(first.date)}), so there is no change to show.</p>
            ) : (
              <p className="text-sm text-muted-foreground">No body-weight reading in this period.</p>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-baseline justify-between gap-3 pb-2">
          <CardTitle className="text-sm font-medium">{capitalized(noun)} by {noun}</CardTitle>
          {enough ? <ChartViewToggle /> : null}
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {enough && view === "chart" ? (
            <SharedAxisCharts period={data.period} buckets={data.buckets} />
          ) : (
            <DataTable
              caption={`Intake per counted day and body weight, ${noun} by ${noun}`}
              columns={[
                { label: capitalized(noun) },
                { label: "Days counted", numeric: true },
                ...MACROS.map((m) => ({ label: `${m.label} (${m.unit})`, numeric: true })),
                { label: "Body weight" },
              ]}
              rows={[...data.buckets].reverse().map((b) => [
                formatBucketLabel(b.bucket, data.period.grouping),
                b.countedDays,
                ...MACROS.map((m) => (b.intake ? whole(b.intake[m.key]) : "—")),
                bucketWeightText(b),
              ])}
            />
          )}
          <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
            Intake and body weight are shown side by side on the same {noun}s. Swift doesn't estimate what you burned, and a food diary misses days, so it draws no conclusion from the two.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * Calories over counted days above, body weight below, on one x axis: the same buckets, the same axis width and the same padding, so a
 * month sits at the same place in both and a tooltip moves through both together (`syncId`). Two charts, not one chart with two y axes,
 * because a second axis invites reading one line as tracking the other.
 */
function SharedAxisCharts({ period, buckets }: { period: NutritionPeriod; buckets: readonly IntakeWeightBucket[] }) {
  const rows = buckets.map((b) => ({
    bucket: b.bucket,
    label: formatBucketLabel(b.bucket, period.grouping),
    kcal: b.intake ? Math.round(b.intake.kcal) : null,
    weight: b.meanWeightLb === null ? null : Number(b.meanWeightLb.toFixed(1)),
  }));
  return (
    <div className="flex flex-col gap-6">
      <SyncedLine rows={rows} dataKey="kcal" title="Calories per counted day" unit="kcal" unitOnAxis={false} />
      <SyncedLine rows={rows} dataKey="weight" title="Body weight, average of readings" unit="lb" unitOnAxis connect />
    </div>
  );
}

type SyncedRow = { bucket: string; label: string; kcal: number | null; weight: number | null };

function SyncedLine({
  rows,
  dataKey,
  title,
  unit,
  unitOnAxis,
  connect = false,
}: {
  rows: readonly SyncedRow[];
  dataKey: "kcal" | "weight";
  title: string;
  unit: string;
  unitOnAxis: boolean;
  /** Readings are sparse, so body weight joins its points across empty buckets; calories leave a gap where nothing counted. */
  connect?: boolean;
}) {
  const points = rows.filter((r) => r[dataKey] !== null).map((r) => ({ label: r.label, value: r[dataKey] as number }));
  const fmt = (v: number) => `${dataKey === "kcal" ? whole(v) : lb(v)} ${unit}`;
  const config: ChartConfig = { [dataKey]: { label: title, color: "var(--primary)" } };
  if (points.length === 0) {
    return (
      <div>
        <h2 className="mb-1 text-sm font-medium">{title}</h2>
        <p className="text-sm text-muted-foreground">Nothing in this period.</p>
      </div>
    );
  }
  const values = points.map((p) => p.value);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(1, (hi - lo) * 0.15);
  const { domain, ticks } = niceAxisTicks(lo - pad, hi + pad);
  return (
    <div>
      <h2 className="mb-1 text-sm font-medium">{title}</h2>
      <ChartContainer config={config} className="h-[180px] w-full min-w-0" role="img" aria-label={seriesSummary(title, points, fmt)}>
        <LineChart data={[...rows]} syncId="intake-weight" margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" interval={bucketTickInterval(rows.length)} padding={{ left: 12, right: 12 }} {...TIME_AXIS_PROPS} {...AXIS_PROPS} />
          <YAxis
            width={NUM_AXIS_WIDTH}
            domain={domain}
            ticks={ticks}
            interval={0}
            tickFormatter={(v: number) => (unitOnAxis ? `${v} ${unit}` : String(v))}
            {...AXIS_PROPS}
          />
          <ChartTooltip content={<ChartTooltipContent formatter={(value) => <span className="font-medium tabular">{fmt(Number(value))}</span>} />} />
          <Line
            dataKey={dataKey}
            type="linear"
            stroke="var(--primary)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--primary)" }}
            connectNulls={connect}
            isAnimationActive={false}
          />
        </LineChart>
      </ChartContainer>
    </div>
  );
}
