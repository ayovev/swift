import dayjs from "dayjs";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { headlineLabelClass } from "@/components/dashboard/progress/verdictMark";
import { DataTable, seriesSummary, type ChartView } from "@/components/dashboard/charts/ChartTable";
import { TIME_AXIS_PROPS, formatTimeTick, niceAxisTicks, niceTimeTicks } from "@/components/dashboard/charts/chartUtils";
import { bandSentence, massChangeSentence, massPoints, weightChangeSentence, type BodyTrainingData } from "@/lib/analytics/bodyTraining";
import { noHeadlineText } from "@/lib/analytics/insights/display";
import { headlineCounts } from "@/lib/analytics/insights/headline";
import { entryName, entrySpanText } from "@/lib/analytics/timeline";
import { AREA_LABEL, type TimelineEntry } from "@/types/timeline";
import { HeadlineBand, REPORT_INITIATION_LABEL } from "./reportShared";
import { ChartBlock, DaysTrainedBlock } from "./TrainingMixReport";

/** Which sections of the Body and training report are printed (docs/reports.md, R-3). */
export interface BodyTrainingSections {
  weight: boolean;
  /** Lean and fat mass: scans only; starts on when the athlete has scans. */
  leanFat: boolean;
  days: boolean;
  headline: boolean;
  entries: boolean;
}

const lb = (x: number): string => String(Number(x.toFixed(1)));
const day = (iso: string): string => dayjs(iso).format("MMM D, YYYY");
const ms = (iso: string): number => dayjs(iso).valueOf();

interface SeriesSpec {
  key: "weightLb" | "leanLb" | "fatLb";
  label: string;
  /** Solid or dashed, so two lines never rest on color. */
  dashed?: boolean;
  stroke: string;
}

/**
 * Body readings over time on a real date axis (a gap in the readings is a gap on the chart, never closed up). Every reading is a dot:
 * nothing is smoothed. Nothing is drawn over the line: Timeline entries are a strip under the weight chart (`EntryStrip`), because a band
 * behind a line reads as a cause for what the line does, and ten of them crowded each other's numbers.
 */
function BodyLines({ data, series, heightClass = "h-60" }: { data: BodyTrainingData; series: SeriesSpec[]; heightClass?: string }) {
  const rows = data.readings.map((r) => ({ t: ms(r.date), weightLb: r.weightLb, leanLb: r.leanLb ?? null, fatLb: r.fatLb ?? null }));
  const t0 = rows[0]!.t;
  const t1 = Math.max(rows.at(-1)!.t, t0 + 86_400_000);
  const values = rows.flatMap((r) => series.map((s) => r[s.key]).filter((v): v is number => typeof v === "number"));
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(1, (hi - lo) * 0.15);
  const y = niceAxisTicks(lo - pad, hi + pad);
  const x = niceTimeTicks(t0, t1);
  return (
    <div className={`${heightClass} w-full`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={rows} margin={{ top: 16, right: 12, bottom: 8, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            type="number"
            dataKey="t"
            domain={[t0, t1]}
            ticks={x.ticks}
            interval={0}
            tickFormatter={(t: number) => formatTimeTick(t, x.unit)}
            tick={{ fontSize: 10 }}
            {...TIME_AXIS_PROPS}
          />
          <YAxis domain={y.domain} ticks={y.ticks} tick={{ fontSize: 11 }} width={42} />
          {series.map((s) => (
            <Line
              key={s.key}
              type="linear"
              dataKey={s.key}
              name={s.label}
              stroke={s.stroke}
              strokeWidth={2}
              {...(s.dashed ? { strokeDasharray: "6 4" } : {})}
              dot={{ r: 3, fill: s.stroke }}
              connectNulls={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

const DAY_MS = 86_400_000;

/** The date axis both the weight chart and the entry strip under it are drawn on: first reading to last, never less than a day. */
function axisDomain(data: BodyTrainingData): [number, number] {
  const t0 = ms(data.readings[0]!.date);
  return [t0, Math.max(ms(data.readings.at(-1)!.date), t0 + DAY_MS)];
}

/** The plot area's insets inside `BodyLines`: the y axis (width 42, no left margin) and the right margin. The strip lines up with them. */
const PLOT_LEFT_PX = 42;
const PLOT_RIGHT_PX = 12;
const LANE_PX = 18;
/** A bar is packed as at least this share of the width, so a short entry's number never runs into its neighbor's. */
const MIN_BAR_SHARE = 0.05;

/**
 * Timeline entries as numbered bars on the same dates as the weight chart, one lane per overlap, under the chart and not over the line.
 * Something the athlete changed has a solid outline and something that happened a dashed one, so the two never rest on color. Decorative
 * (`aria-hidden`): the numbered list under it says the same in words.
 */
export function EntryStrip({ data }: { data: BodyTrainingData }) {
  const [t0, t1] = axisDomain(data);
  const share = (t: number): number => Math.min(1, Math.max(0, (t - t0) / (t1 - t0)));
  const bars = data.entries.map((e, i) => {
    const from = share(ms(e.startDate));
    const to = share(e.endDate ? ms(e.endDate) : ms(data.end));
    return { e, n: i + 1, from, to: Math.max(to, from), packedTo: Math.min(1, Math.max(to, from + MIN_BAR_SHARE)) };
  });
  const laneEnds: number[] = [];
  const placed = bars.map((b) => {
    let lane = laneEnds.findIndex((end) => end <= b.from);
    if (lane === -1) lane = laneEnds.length;
    laneEnds[lane] = b.packedTo;
    return { ...b, lane };
  });
  return (
    <div className="relative mt-1" style={{ height: laneEnds.length * LANE_PX + 2 }} aria-hidden="true" data-testid="body-entry-strip">
      <span className="absolute left-0 top-0 text-[10px] leading-[18px] text-muted-foreground">Entries</span>
      <div className="absolute inset-y-0" style={{ left: PLOT_LEFT_PX, right: PLOT_RIGHT_PX }}>
        {placed.map((b) => (
          <span
            key={b.e.id}
            className={`absolute box-border min-w-4 rounded-sm border border-foreground/60 bg-muted text-center text-[10px] font-medium leading-4 text-foreground ${b.e.initiation === "happened" ? "border-dashed" : ""}`}
            style={{ left: `${b.from * 100}%`, width: `${(b.to - b.from) * 100}%`, top: b.lane * LANE_PX + 1, height: LANE_PX - 2 }}
          >
            {b.n}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The numbered list the strip's numbers refer to, as a block of its own: under the chart's gray summary it read as part of that caption.
 * Notes are not printed.
 */
function EntryKey({ entries }: { entries: readonly TimelineEntry[] }) {
  return (
    <section className="report-card" data-testid="body-entries">
      <h3 className="report-heading text-lg font-semibold">Timeline entries in this period</h3>
      <ol className="mt-2 flex flex-col gap-0.5 text-[13px] leading-4" data-testid="body-entry-key">
        {entries.map((e, i) => (
          <li key={e.id}>
            <span className="font-medium">{i + 1}. {entryName(e)}</span> <span className="text-muted-foreground">· {REPORT_INITIATION_LABEL[e.initiation]} · {AREA_LABEL[e.area]} · {entrySpanText(e)}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

/**
 * The Body and training report's body: body weight (with its noise band), lean and fat mass from scans, days trained per month, and the
 * Progress headline as of the end, side by side. Nothing relates one to the other: body composition feeds no verdict, and the report says
 * no sentence about one changing the other.
 */
export function BodyTrainingReport({ data, sections, view }: { data: BodyTrainingData; sections: BodyTrainingSections; view: ChartView }) {
  const span = data.start ? `${day(data.start)} to ${day(data.end)}` : `through ${day(data.end)}`;
  const weightPoints = data.readings.map((r) => ({ label: day(r.date), value: r.weightLb }));
  const changeText = weightChangeSentence(data);
  const marked = data.entries.length > 0;
  /** The strip sits under the weight chart, so it needs the chart; the list follows it, or stands alone when there is no chart to number. */
  const showStrip = sections.weight && data.readings.length > 0 && view === "chart" && marked;
  const first = data.readings[0];
  const last = data.readings.at(-1);
  // Each mass reads as its own series, with its figures: the sentence is also the chart's accessible name, and "from InBody scans" alone gave
  // a screen reader no values.
  const massSummary = (key: "leanLb" | "fatLb", name: string): string => {
    const points = massPoints(data, key).map((p) => ({ label: day(p.date), value: p.value }));
    if (points.length === 0) return "";
    return seriesSummary(`${name}, ${points.length} ${points.length === 1 ? "scan" : "scans"}`, points, (v) => `${lb(v)} lb`);
  };
  const leanFatLead = [massChangeSentence(data, "leanLb", "Lean mass"), massChangeSentence(data, "fatLb", "Fat mass")].filter(Boolean).join(" ") || null;
  const leanFatSummary = [massSummary("leanLb", "Lean mass"), massSummary("fatLb", "Fat mass"), `From InBody scans, ${span}. Weigh-ins do not report them.`].filter(Boolean).join(" ");

  return (
    <>
      {/* The band follows the switches: body weight is printed in it only while the Body weight section is on. */}
      {sections.weight && first && last ? (
        <HeadlineBand testId="body-band" figure={`${lb(last.weightLb)} lb`} label="latest body weight">
          <p className="text-muted-foreground">
            {day(last.date)}. {data.readings.length} {data.readings.length === 1 ? "reading" : "readings"} in this period.
          </p>
        </HeadlineBand>
      ) : (
        <HeadlineBand testId="body-band" figure={data.mix.days.toLocaleString()} label={data.mix.days === 1 ? "day trained" : "days trained"} />
      )}

      {sections.weight ? (
        <div data-testid="body-weight" className="flex flex-col gap-6">
          {data.readings.length === 0 ? (
            <section className="report-card">
              <h3 className="report-heading text-lg font-semibold">Body weight</h3>
              <p className="mt-1 text-sm">No body readings fall in this period.</p>
            </section>
          ) : (
            <>
              <ChartBlock
                title="Body weight"
                lead={changeText}
                summary={`${seriesSummary(`Body weight, ${data.readings.length} ${data.readings.length === 1 ? "reading" : "readings"} (${data.scanReadings} from scans, ${data.weighInReadings} from weigh-ins)`, weightPoints, (v) => `${lb(v)} lb`)} ${bandSentence(data.bandLb)}`}
                view={view}
                table={
                  <DataTable
                    caption="Body weight readings"
                    columns={[{ label: "Date" }, { label: "Weight (lb)", numeric: true }]}
                    rows={[...data.readings].reverse().map((r) => [day(r.date), lb(r.weightLb)])}
                  />
                }
              >
                {/* Shorter than the mass charts: with the strip and the entry list under it, the first page of a long period would otherwise push the list to a page of its own. */}
                <BodyLines data={data} heightClass="h-48" series={[{ key: "weightLb", label: "Body weight (lb)", stroke: "var(--primary)" }]} />
                {showStrip ? <EntryStrip data={data} /> : null}
              </ChartBlock>
              {showStrip ? <EntryKey entries={data.entries} /> : null}
            </>
          )}
        </div>
      ) : null}

      {sections.leanFat && data.hasLeanFat ? (
        <div data-testid="body-leanfat">
          <ChartBlock
            title="Lean and fat mass"
            lead={leanFatLead}
            summary={leanFatSummary}
            view={view}
            table={
              <DataTable
                caption="Lean and fat mass from scans"
                columns={[{ label: "Date" }, { label: "Lean mass (lb)", numeric: true }, { label: "Fat mass (lb)", numeric: true }]}
                rows={[...data.readings].filter((r) => r.leanLb !== undefined || r.fatLb !== undefined).reverse().map((r) => [day(r.date), r.leanLb !== undefined ? lb(r.leanLb) : "none", r.fatLb !== undefined ? lb(r.fatLb) : "none"])}
              />
            }
          >
            {/* Two charts, each on its own scale: lean and fat mass differ several times over, so one shared axis would flatten the smaller line. */}
            {(
              [
                { key: "leanLb", title: "Lean mass (lb)", dashed: false },
                { key: "fatLb", title: "Fat mass (lb)", dashed: true },
              ] as const
            ).map(({ key, title, dashed }) => {
              const readings = data.readings.filter((r) => r[key] !== undefined);
              return readings.length > 0 ? (
                <div key={key} className="mb-2">
                  <h4 className="text-xs font-medium text-muted-foreground">{title}</h4>
                  <BodyLines data={{ ...data, readings }} series={[{ key, label: title, stroke: dashed ? "var(--foreground)" : "var(--primary)", dashed }]} />
                </div>
              ) : null;
            })}
          </ChartBlock>
        </div>
      ) : null}

      {sections.days && data.mix.months.length > 0 ? <DaysTrainedBlock months={data.mix.months} view={view} /> : null}

      {sections.headline ? (
        <section className="report-card" data-testid="body-headline">
          <h3 className="report-heading text-lg font-semibold">
            Progress as of {day(data.end)}: <span className={data.headline.label ? headlineLabelClass(data.headline.label) : ""}>{data.headline.label ?? "No headline yet"}</span>
          </h3>
          <p className="mt-1 text-sm">
            {data.headline.label ? headlineCounts(data.headline.label, data.headline.up, data.headline.down, data.headline.noClearChange) : noHeadlineText(data.headline)}
          </p>
          <p className="mt-1 text-xs text-muted-foreground">Body readings never change a verdict.</p>
        </section>
      ) : null}

      {sections.entries && marked && !showStrip ? <EntryKey entries={data.entries} /> : null}
    </>
  );
}
