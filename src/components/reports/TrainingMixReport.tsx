import dayjs from "dayjs";
import { useEffect, useState } from "react";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, XAxis, YAxis } from "recharts";
import { DataTable, seriesSummary, type ChartView } from "@/components/dashboard/charts/ChartTable";
import { FIXED_MODALITY_COLORS, MODALITY_DRAW_ORDER, TIME_AXIS_PROPS, modalityKeyLabel } from "@/components/dashboard/charts/chartUtils";
import { DAYS_INK, InProgressKey, InProgressPattern, PartHatchPattern, PartMonthBar, PartOverlayKey, useSvgId } from "@/components/dashboard/charts/InProgressMark";
import { wholeShares } from "@/lib/classify/classifyModality";
import type { TrainingMixData } from "@/lib/analytics/trainingMix";
import { DOMAIN_SHORT_LABELS } from "@/types/dashboard";
import { MODALITY_NAMES, type Modality } from "@/types/modality";
import { HeadlineBand } from "./reportShared";

/** Which sections of the Training mix report are printed (docs/reports.md, R-3). The summary line is always there. */
export interface TrainingMixSections {
  days: boolean;
  mix: boolean;
  domains: boolean;
  movements: boolean;
}

// A month is "Nov 2022", never "Nov 22", which reads as a day (and the rest of the sheet writes dates as "Nov 22, 2022").
const monthLabel = (month: string): string => dayjs(`${month}-01`).format("MMM YYYY");
const monthName = (month: string, partial: boolean): string => `${monthLabel(month)}${partial ? " (partial)" : ""}`;
const pct = (v: number): string => `${v.toFixed(0)}%`;

/** About this many month labels along an axis before they crowd; past it the axis names fewer months (`monthAxisTicks`). */
const MAX_MONTH_LABELS = 14;

/**
 * Both month charts share one plot: the same y-axis width and the same margins, so a month's bar sits in the same column in each and the
 * eye can run down from the days trained to that month's split.
 */
export const MONTH_Y_AXIS_WIDTH = 42;
/** The month axes' height: the shared 50 was made for the longest label, "Dec 2025 (partial)", and a plain month needs less, which goes back to the plot. */
export const MONTH_X_AXIS_HEIGHT = 42;
export const MONTH_CHART_MARGIN = { top: 16, right: 8, bottom: 8, left: 0 } as const;

/**
 * The figures on the bars. Each is drawn only where it fits, so a long period or a phone shows the bars alone and the table twin has every
 * figure (the same rule as the axis labels: name what fits, never a smear). A days figure needs about 16px of bar, and the three split
 * figures ("48") about 22px.
 */
export const showBarFigure = (width: number): boolean => width >= 16;
export const showSplitFigures = (width: number): boolean => width >= 22;

/** The split chart's top margin: three lines of figures stand above its bars, one per modality, 12px apart. */
export const SPLIT_CHART_MARGIN = { ...MONTH_CHART_MARGIN, top: 44 } as const;
/**
 * Whether the split's figures fit at this chart width, from what the chart is given: the plot is the width less the y axis and the side
 * margins, a month's slot is the plot over the months, and the bar is about four fifths of its slot (measured at 1280px, 13 months). A width
 * not measured yet (first render, jsdom) says they fit, which is what the chart assumed before it was measured.
 */
export function splitFiguresFit(width: number | null, months: number): boolean {
  if (width === null || months === 0) return true;
  const plot = width - MONTH_Y_AXIS_WIDTH - MONTH_CHART_MARGIN.right - MONTH_CHART_MARGIN.left;
  return showSplitFigures((plot / months) * 0.8);
}

/** An element's width, kept current as it resizes (null until measured, and where ResizeObserver is missing). Attach the returned callback ref. */
function useElementWidth<T extends HTMLElement>(): [(el: T | null) => void, number | null] {
  const [el, setEl] = useState<T | null>(null);
  const [width, setWidth] = useState<number | null>(null);
  useEffect(() => {
    if (!el || typeof ResizeObserver === "undefined") return;
    const read = () => setWidth(el.getBoundingClientRect().width);
    read();
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [el]);
  return [setEl, width];
}
const SPLIT_FIGURE_STEP = 12;

/**
 * The text of each modality's figure: its own hue, darkened where the fixed color is too light to read as small text on the white page
 * (the green is 3.7:1 as a fill color, so its text is a darker green). The order is not left to color: the figures stack M, G, W from the top
 * down, as the bar's segments do, and `tests/monthFigures.test.ts` holds every one to 4.5:1.
 */
export const SPLIT_FIGURE_COLOR: Record<Modality, string> = { M: "var(--repmax-1)", W: "oklch(0.52 0.15 145)", G: "var(--repmax-5)" };
/** Top to bottom above a bar, the way the bar's segments stack. */
const SPLIT_FIGURE_ORDER: readonly Modality[] = ["M", "G", "W"];

type BarBox = { x?: number | string; y?: number | string; width?: number | string; height?: number | string; value?: number | string | null };

/** A days figure above its bar. */
function DaysFigure({ x = 0, y = 0, width = 0, value }: BarBox) {
  if (!showBarFigure(Number(width)) || value == null) return null;
  return (
    <text x={Number(x) + Number(width) / 2} y={Number(y) - 4} textAnchor="middle" fontSize={11} className="tabular-nums" fill="var(--foreground)" data-figure="days">
      {value}
    </text>
  );
}

/** A month's three shares above its bar, each in its modality's color, in whole numbers that add to 100 (the table twin has the tenths). */
function SplitFigures({ x = 0, y = 0, width = 0, split }: BarBox & { split: Record<Modality, number> | null }) {
  if (!split || !showSplitFigures(Number(width))) return null;
  const cx = Number(x) + Number(width) / 2;
  const whole = wholeShares(split);
  return (
    <g data-figure="split">
      {SPLIT_FIGURE_ORDER.map((m, i) => (
        <text key={m} x={cx} y={Number(y) - 4 - (SPLIT_FIGURE_ORDER.length - 1 - i) * SPLIT_FIGURE_STEP} textAnchor="middle" fontSize={11} className="tabular-nums" fill={SPLIT_FIGURE_COLOR[m]}>
          {whole[m]}
        </text>
      ))}
    </g>
  );
}

/**
 * The months an axis names. Every month is still drawn and still in the table; this only decides which bars are labeled, so a log of
 * five years reads as a handful of calendar marks and not as a smear of 60 rotated labels (it was `interval={0}`, which forces them all).
 * The step is the smallest of 1, 2, 3 or 6 months that keeps the count down, and a label sits on a calendar month that step divides
 * (every other month from January, every quarter from January, every half year), so the marks fall on dates a reader expects. Beyond
 * seven years the marks are Januaries.
 */
export function monthAxisTicks(points: readonly { month: string; label: string }[]): string[] {
  if (points.length <= MAX_MONTH_LABELS) return points.map((p) => p.label);
  const step = [2, 3, 6].find((s) => Math.ceil(points.length / s) <= MAX_MONTH_LABELS);
  // Past that (more than seven years) the marks are Januaries, every year or every few.
  const years = Math.ceil(points.length / 12 / MAX_MONTH_LABELS);
  const ticks = points
    .filter((p) => {
      const month = Number(p.month.slice(5, 7)) - 1;
      return step ? month % step === 0 : month === 0 && Number(p.month.slice(0, 4)) % years === 0;
    })
    .map((p) => p.label);
  // A period too short of a marked month (it cannot happen at these steps past 14 months) would leave the axis bare.
  return ticks.length > 0 ? ticks : [points[0]!.label];
}

/**
 * A chart as the report prints it: the chart with its summary as its name, or its table twin, and the summary sentence after either (R-6).
 * `lead` is the one sentence worth reading before looking (R-36): plain body text above the chart, where the summary under it is the
 * small print. The chart's accessible name carries both.
 */
export function ChartBlock({ title, lead, summary, view, table, children }: { title: string; lead?: string | null; summary: string; view: ChartView; table: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="report-card">
      <h3 className="report-heading text-lg font-semibold">{title}</h3>
      {lead ? <p className="report-keep-next mt-1 text-sm" data-testid="chart-lead">{lead}</p> : null}
      <div className="mt-2">{view === "table" ? table : <div role="img" aria-label={lead ? `${lead} ${summary}` : summary}>{children}</div>}</div>
      <p className="mt-1 text-xs text-muted-foreground">{summary}</p>
    </section>
  );
}

/** "W 58 · G 23 · M 19" in the bar's order, as whole numbers that add to 100 like each month's (the shared `wholeShares`). */
const splitTextWhole = (split: Record<Modality, number>): string => {
  const whole = wholeShares(split);
  return MODALITY_DRAW_ORDER.map((m) => `${m} ${whole[m]}`).join(" · ");
};

/**
 * The whole period's split as one bar (the average a classified workout in the period had), with its figures and the colors' key beside
 * it. "This block was 60% gymnastics" is the question a block review asks, and it used to need a 12px caption: the months below it show how
 * the split moved, this shows what it came to. The segments are the same fixed M/W/G colors, drawn in the order the other bars use.
 */
function PeriodSplitBar({ split }: { split: Record<Modality, number> }) {
  const whole = wholeShares(split);
  return (
    <div data-testid="mix-period-split">
      <p className="text-xs font-medium text-muted-foreground">Whole period</p>
      <div className="mt-1 flex h-6 w-full overflow-hidden rounded-sm" aria-hidden="true">
        {MODALITY_DRAW_ORDER.map((m) => (
          <span key={m} style={{ width: `${split[m]}%`, backgroundColor: FIXED_MODALITY_COLORS[m] }} />
        ))}
      </div>
      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {MODALITY_DRAW_ORDER.map((m) => (
          <li key={m} className="flex items-center gap-1.5">
            <span aria-hidden="true" className="size-2.5 rounded-sm" style={{ backgroundColor: FIXED_MODALITY_COLORS[m] }} />
            {modalityKeyLabel(m)} <span className="sr-only">({MODALITY_NAMES[m]})</span>
            <span className="font-medium tabular-nums">{whole[m]}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Days trained per month as a chart, or its table twin, with its summary sentence. Shared by the Training mix and Body and training reports. */
export function DaysTrainedBlock({ months, view }: { months: TrainingMixData["months"]; view: ChartView }) {
  const patternId = useSvgId("days-part");
  const points = months.map((m) => ({ month: m.month, label: monthName(m.month, m.partial), axis: monthLabel(m.month), value: m.days, partial: m.partial }));
  const summary = seriesSummary("Days trained per month", points, (v) => `${v} ${v === 1 ? "day" : "days"}`);
  return (
    <div data-testid="mix-days">
      <ChartBlock
        title="Days trained per month"
        summary={summary}
        view={view}
        table={
          <DataTable
            caption="Days trained per month"
            columns={[{ label: "Month" }, { label: "Days trained", numeric: true }]}
            rows={[...months].reverse().map((m) => [monthName(m.month, m.partial), m.days])}
          />
        }
      >
        <div className="h-[8.5rem] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={points} margin={MONTH_CHART_MARGIN}>
              <defs>
                <InProgressPattern id={patternId} />
              </defs>
              <CartesianGrid vertical={false} stroke="var(--border)" />
              <XAxis dataKey="axis" {...TIME_AXIS_PROPS} height={MONTH_X_AXIS_HEIGHT} interval={0} ticks={monthAxisTicks(points.map((p) => ({ month: p.month, label: p.axis })))} tick={{ fontSize: 11 }} />
              <YAxis allowDecimals={false} interval={0} tick={{ fontSize: 11 }} width={MONTH_Y_AXIS_WIDTH} />
              <Bar dataKey="value" name="Days trained" fill={DAYS_INK} isAnimationActive={false}>
                {points.map((p) => (
                  <Cell key={p.month} fill={p.partial ? `url(#${patternId})` : DAYS_INK} stroke={p.partial ? DAYS_INK : "none"} strokeWidth={p.partial ? 1 : 0} data-partial={p.partial ? "true" : undefined} />
                ))}
                <LabelList dataKey="value" content={(p) => <DaysFigure {...(p as BarBox)} />} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        {/* A period that cuts a month, or the month still running, is not a full month: drawn as a hatch, as on Overview, so it does not read as a drop. */}
        {points.some((p) => p.partial) ? <div className="mt-1" data-testid="mix-days-key"><InProgressKey label="Partial month" /></div> : null}
      </ChartBlock>
    </div>
  );
}

/**
 * The Training mix report's body: how much was trained, and what it was made of. Every figure is the Training views' own for the period
 * (`trainingMix.ts`). The domains and the modalities keep their two forms, because they mean different things: the ten domains are tags
 * a workout can carry many of (shares overlap and add to well over 100%), the three modalities are one workout's split (they add to 100).
 */
export function TrainingMixReport({ data, sections, view }: { data: TrainingMixData; sections: TrainingMixSections; view: ChartView }) {
  const [splitRef, splitWidth] = useElementWidth<HTMLDivElement>();
  const mixPatternId = useSvgId("mix-part");
  const span = data.start ? `${dayjs(data.start).format("MMM D, YYYY")} to ${dayjs(data.end).format("MMM D, YYYY")}` : `through ${dayjs(data.end).format("MMM D, YYYY")}`;

  if (data.workouts === 0) {
    return (
      <section className="report-card" data-testid="mix-empty">
        <p className="text-sm">No workouts were logged in this period.</p>
      </section>
    );
  }

  const mixRows = data.mix.map((m) => ({ month: m.month, label: monthName(m.month, m.partial), axis: monthLabel(m.month), partial: m.partial, split: m.split, workouts: m.workouts }));
  // With no room for the figures the split chart takes the shared margin and gives back the 28px their three lines would have taken (10.5rem to 8.75rem).
  const figuresFit = splitFiguresFit(splitWidth, mixRows.length);
  // The axis names a month plainly and the hatch marks a partial one, so the words are in the chart's text and its table (not only a mark).
  const partNames = mixRows.filter((r) => r.partial).map((r) => monthLabel(r.month));
  const mixLead = data.split ? `Period average: ${splitTextWhole(data.split)}.` : null;
  const mixSummary = data.split
    ? `Average split of a classified workout in each month, ${span}. Each month adds to 100. ${figuresFit ? "Figures above each bar, M, G, W from the top, are whole numbers adding to 100; the table has tenths." : "The bars are too narrow to print figures here; the table has each month's split."}${partNames.length > 0 ? ` ${partNames.join(" and ")} ${partNames.length === 1 ? "is a partial month" : "are partial months"}.` : ""}`
    : "No workout in this period had a recognized movement, so there is no M/W/G split.";

  const top = data.domains[0]!;
  const bottom = data.domains[data.domains.length - 1]!;
  const domainLead = `${DOMAIN_SHORT_LABELS[top.domain]} is in ${pct(top.pct)} of workouts, ${DOMAIN_SHORT_LABELS[bottom.domain]} in ${pct(bottom.pct)}.`;
  const domainSummary = `Share of workouts touching each domain, ${span}. A workout counts in every domain it touches, so the shares add up to more than 100%.`;

  return (
    <>
      <HeadlineBand
        testId="mix-summary"
        figure={data.workouts.toLocaleString()}
        label={`${data.workouts === 1 ? "workout" : "workouts"} on ${data.days.toLocaleString()} training ${data.days === 1 ? "day" : "days"}`}
      />

      {sections.days ? <DaysTrainedBlock months={data.months} view={view} /> : null}

      {sections.mix ? (
        <div data-testid="mix-modalities">
          <ChartBlock
            title="M/W/G split per month"
            lead={mixLead}
            summary={mixSummary}
            view={view}
            table={
              <DataTable
                caption="M/W/G split per month"
                columns={[{ label: "Month" }, ...MODALITY_DRAW_ORDER.map((m) => ({ label: modalityKeyLabel(m), numeric: true })), { label: "Workouts", numeric: true }]}
                rows={[
                  ...(data.split ? [["Whole period", ...MODALITY_DRAW_ORDER.map((m) => data.split![m].toFixed(1)), data.workouts]] : []),
                  ...[...mixRows].reverse().map((r) => [r.label, ...MODALITY_DRAW_ORDER.map((m) => (r.split ? r.split[m].toFixed(1) : "none")), r.workouts]),
                ]}
              />
            }
          >
            {data.split ? <PeriodSplitBar split={data.split} /> : null}
            <div className="mt-3 flex items-baseline justify-between gap-3">
              <p className="text-xs font-medium text-muted-foreground">By month</p>
              {/* The same mark as on days trained: a partial month's split rests on fewer workouts, so it is drawn as a different kind of bar. Beside the label, where it costs no line. */}
              {mixRows.some((r) => r.partial) ? <div data-testid="mix-split-key"><PartOverlayKey label="Partial month" /></div> : null}
            </div>
            <div ref={splitRef} className={`${figuresFit ? "h-[10.5rem]" : "h-[8.75rem]"} w-full`}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={mixRows.map((r) => ({ axis: r.axis, partial: r.partial, W: r.split?.W ?? 0, G: r.split?.G ?? 0, M: r.split?.M ?? 0 }))}
                  margin={figuresFit ? SPLIT_CHART_MARGIN : MONTH_CHART_MARGIN}
                >
                  <defs>
                    {MODALITY_DRAW_ORDER.map((m) => (
                      <PartHatchPattern key={m} id={`${mixPatternId}-${m}`} color={FIXED_MODALITY_COLORS[m]} />
                    ))}
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--border)" />
                  <XAxis dataKey="axis" {...TIME_AXIS_PROPS} height={MONTH_X_AXIS_HEIGHT} interval={0} ticks={monthAxisTicks(mixRows.map((r) => ({ month: r.month, label: r.axis })))} tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} ticks={[0, 25, 50, 75, 100]} interval={0} tickFormatter={(v: number) => `${v}%`} tick={{ fontSize: 11 }} width={MONTH_Y_AXIS_WIDTH} />
                  {MODALITY_DRAW_ORDER.map((m, i) => (
                    <Bar key={m} dataKey={m} name={modalityKeyLabel(m)} stackId="mix" fill={FIXED_MODALITY_COLORS[m]} isAnimationActive={false} shape={<PartMonthBar patternId={`${mixPatternId}-${m}`} />}>
                      {/* The top segment carries all three figures, above the stack, so a thin segment never has to hold its own. */}
                      {i === MODALITY_DRAW_ORDER.length - 1 ? <LabelList dataKey={m} content={(p) => <SplitFigures {...(p as BarBox)} split={figuresFit ? (mixRows[(p as { index?: number }).index ?? -1]?.split ?? null) : null} />} /> : null}
                    </Bar>
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
            {/* The same mark as on days trained: a partial month's split rests on fewer workouts, so it is drawn as a different kind of bar. */}
          </ChartBlock>
        </div>
      ) : null}

      {sections.domains ? (
        <div data-testid="mix-domains">
          <ChartBlock
            title="The ten domains"
            lead={domainLead}
            summary={domainSummary}
            view={view}
            table={
              <DataTable
                caption="Share of workouts touching each domain"
                columns={[{ label: "Domain" }, { label: "Workouts", numeric: true }, { label: "Share", numeric: true }]}
                rows={data.domains.map((d) => [DOMAIN_SHORT_LABELS[d.domain], d.count, pct(d.pct)])}
              />
            }
          >
            <ul className="flex flex-col gap-1 text-sm">
              {data.domains.map((d) => (
                <li key={d.domain} className="report-row grid grid-cols-[7.5rem_1fr_3rem] items-center gap-x-3">
                  <span>{DOMAIN_SHORT_LABELS[d.domain]}</span>
                  <span className="relative h-2 rounded-full bg-muted" aria-hidden="true">
                    <span className="absolute inset-y-0 left-0 rounded-full bg-primary" style={{ width: `${d.pct}%` }} />
                  </span>
                  <span className="text-right tabular-nums">{pct(d.pct)}</span>
                </li>
              ))}
            </ul>
          </ChartBlock>
        </div>
      ) : null}

      {sections.movements && data.movements.length > 0 ? (
        <section data-testid="mix-movements" className="report-card">
          <h3 className="report-heading text-lg font-semibold">Most-used movements</h3>
          <ul className="mt-2 divide-y divide-border text-sm">
            {data.movements.map((m) => (
              // Two fixed figure columns, right-aligned, so the counts and the shares line up down the list and can be compared by eye (R-62).
              <li key={m.id} className="report-row grid grid-cols-[minmax(0,1fr)_6.5rem_3rem] items-baseline gap-x-3 py-1.5">
                <span className="font-medium">{m.label}</span>
                <span className="text-right text-muted-foreground tabular-nums">
                  {m.count} {m.count === 1 ? "workout" : "workouts"}
                </span>
                <span className="text-right text-muted-foreground tabular-nums">{m.pct.toFixed(0)}%</span>
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-muted-foreground">Workouts that include the movement, out of all workouts in the period. A workout can include several.</p>
        </section>
      ) : null}

      {data.unclassified > 0 ? (
        <p className="text-xs text-muted-foreground" data-testid="mix-unclassified">
          {data.unclassified.toLocaleString()} of {data.workouts.toLocaleString()} entries had no recognized movement and sit outside the M/W/G split.
        </p>
      ) : null}
    </>
  );
}
