import { Fragment, useMemo, useState } from "react";
import { ChevronRight } from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { readingsFromInBody, weightBandLb } from "@/lib/analytics/insights/bodyReadings";
import {
  buildRelativeStrength,
  indexedSeries,
  loggedSetLabel,
  partText,
  ratioDeltaText,
  ratioText,
  shownParts,
  weightSourceText,
  weightWithinBand,
  whatMovedShare,
  type RatioPoint,
  type RelativeStrengthLift,
} from "@/lib/analytics/insights/relativeStrength";
import { buildProgressSubjects } from "@/lib/analytics/insights/sessions";
import { pooledReadings, pooledScanRows } from "@/lib/analytics/weighIns";
import { cn } from "@/lib/utils";
import type { InBodyRow } from "@/types/inbody";
import type { SugarWodRow } from "@/types/sugarwod";
import type { WeighIn } from "@/types/weighIn";
import { AXIS_PROPS, NUM_AXIS_WIDTH, TIME_AXIS_PROPS, formatDate, niceAxisTicks } from "./charts/chartUtils";
import { ChartViewToggle, DataTable, seriesSummary, useChartView } from "./charts/ChartTable";
import { SegmentedControl } from "./SegmentedControl";
import { NeedsBodyWeight } from "./EmptyState";

interface RelativeStrengthTabProps {
  workouts: readonly SugarWodRow[];
  /** InBody scans, when loaded. */
  scans: readonly InBodyRow[];
  /** Manual weigh-ins, pooled with the scans for body weight at a date. */
  weighIns?: readonly WeighIn[];
  /** Adds an InBody file, offered when there is no body weight. */
  onBodyCompFile?: ((file: File) => void) | undefined;
  /** Opens the Body composition page, where weigh-ins are logged. */
  onOpenBody?: (() => void) | undefined;
}

/**
 * Insights → Relative strength: each RX lift's heaviest logged load over body weight on the day it was lifted, and what moved the ratio
 * (load or body weight). The rules, and why the load is a logged fact and not an estimate, are in
 * `lib/analytics/insights/relativeStrength.ts`. Nothing here changes a verdict, a count or a label, and no sentence says why a number moved.
 */
export function RelativeStrengthTab({ workouts, scans, weighIns = [], onBodyCompFile, onOpenBody }: RelativeStrengthTabProps) {
  const subjects = useMemo(() => buildProgressSubjects(workouts).subjects, [workouts]);
  const readings = useMemo(() => pooledReadings(readingsFromInBody(scans), weighIns), [scans, weighIns]);
  const band = useMemo(() => weightBandLb(pooledScanRows(scans, weighIns)), [scans, weighIns]);
  const result = useMemo(() => buildRelativeStrength(subjects, readings), [subjects, readings]);

  if (result.status === "no-readings") {
    return (
      <NeedsBodyWeight title="Relative strength needs a body weight" onBodyCompFile={onBodyCompFile} onOpenBody={onOpenBody}>
        It divides each lift by your body weight on the day you lifted it. Add an InBody file or log a weigh-in.
      </NeedsBodyWeight>
    );
  }
  if (result.lifts.length === 0) {
    return <p className="rounded-lg border border-border p-4 text-sm text-muted-foreground">No RX lift has a logged load yet.</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <section aria-label="Best logged load over body weight" className="flex flex-col gap-3">
        <RatiosTable lifts={result.lifts} bandLb={band} />
        <p className="max-w-3xl text-xs leading-relaxed text-muted-foreground">
          Open a lift to see what moved its ratio. Each ratio is the heaviest load you logged for the lift, at any rep count, over your body weight on the day. It uses the logged load, not an estimated 1RM.
          Body weight comes from a reading that day, a line between the readings either side, or the nearest reading, and a ratio built on a reading far away is marked approximate. A lower body weight raises the ratio.
        </p>
      </section>
    </div>
  );
}

/**
 * One row per lift, and a row opens that lift's card in place, as a Progress row opens its chart. The cards used to follow the table as a
 * grid of their own, every lift at once: about 11,000px on the sample, with a lift that had one quarter of sets drawn as a card holding one
 * sentence and stretched to its neighbor's height. A lift with nothing to compare yet says so in its row and opens nothing.
 */
function RatiosTable({ lifts, bandLb }: { lifts: readonly RelativeStrengthLift[]; bandLb: number }) {
  const [open, setOpen] = useState<ReadonlySet<string>>(() => new Set());
  const toggle = (key: string) =>
    setOpen((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  return (
    <div role="region" aria-label="Best logged load over body weight, by lift" tabIndex={0} className="overflow-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring">
      <table className="w-full text-sm">
        <caption className="sr-only">Heaviest logged load, body weight that day and the ratio, for each RX lift</caption>
        <thead className="bg-muted text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="px-3 py-2 text-left font-medium">Lift</th>
            <th scope="col" className="px-3 py-2 text-left font-medium">Heaviest logged set</th>
            <th scope="col" className="px-3 py-2 text-left font-medium">Date</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Body weight</th>
            <th scope="col" className="px-3 py-2 text-right font-medium">Ratio</th>
          </tr>
        </thead>
        <tbody>
          {lifts.map((l) => {
            const isOpen = open.has(l.key);
            return (
              <Fragment key={l.key}>
                <tr className="border-t border-border align-top">
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {l.change ? (
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() => toggle(l.key)}
                        className="flex items-start gap-1.5 text-left hover:underline focus-visible:outline-2 focus-visible:outline-ring"
                      >
                        <ChevronRight className={cn("mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform", isOpen && "rotate-90")} aria-hidden="true" />
                        {l.name}
                      </button>
                    ) : (
                      <span className="flex flex-col pl-5">
                        {l.name}
                        <span className="text-xs font-normal text-muted-foreground">One quarter so far, nothing to compare</span>
                      </span>
                    )}
                  </th>
                  <td className="px-3 py-2 tabular">{loggedSetLabel(l.best)}</td>
                  <td className="px-3 py-2 tabular">{formatDate(l.best.date)}</td>
                  <td className="px-3 py-2 text-right">
                    <span className="tabular">{Number(l.best.weightLb.toFixed(1))} lb</span>
                    <span className="block text-xs text-muted-foreground">{weightSourceText(l.best)}</span>
                  </td>
                  <td className="px-3 py-2 text-right font-semibold tabular">
                    {ratioText(l.best.ratio)}
                    {l.best.weightSource === "distant" ? <span className="block text-xs font-normal text-muted-foreground">approximate</span> : null}
                  </td>
                </tr>
                {isOpen ? (
                  <tr className="border-t border-border bg-muted/30">
                    <td colSpan={5} className="p-3">
                      <LiftCard lift={l} bandLb={bandLb} />
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

type Mode = "ratio" | "parts";

function LiftCard({ lift, bandLb }: { lift: RelativeStrengthLift; bandLb: number }) {
  const [mode, setMode] = useState<Mode>("ratio");
  const [view] = useChartView();
  const first = lift.points[0];
  const last = lift.points[lift.points.length - 1];

  return (
    <section aria-label={lift.name} className="flex min-w-0 flex-col gap-3 rounded-lg border border-border bg-card p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">{lift.name}</h2>
        <span className="text-sm tabular text-muted-foreground">
          {ratioText(lift.best.ratio)} best, {loggedSetLabel(lift.best)}
        </span>
      </div>

      {lift.change ? (
        <WhatMoved change={lift.change} bandLb={bandLb} />
      ) : (
        <p className="text-sm text-muted-foreground">One quarter with a logged set so far, so there is no change to show yet.</p>
      )}

      {lift.points.length >= 2 ? (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <SegmentedControl
              value={mode}
              onChange={setMode}
              ariaLabel={`${lift.name} chart shows`}
              options={[
                { id: "ratio", label: "Ratio" },
                { id: "parts", label: "Load and body weight" },
              ]}
            />
            <ChartViewToggle />
          </div>
          {view === "table" ? <PointsTable lift={lift} /> : <RatioChart lift={lift} mode={mode} />}
          {first && last ? <p className="text-xs text-muted-foreground">Heaviest logged set of each quarter, {formatDate(first.date)} to {formatDate(last.date)}.</p> : null}
        </>
      ) : null}
    </section>
  );
}

/** "+46.9", "−8.2", and "0" for no change, so a flat side never reads as a signed zero. */
const signed = (x: number, digits = 1): string => (Math.abs(x) < 0.5 * 10 ** -digits ? "0" : `${x > 0 ? "+" : "−"}${Math.abs(x).toFixed(digits)}`);

/**
 * Color says which way a part pushed the ratio (green raised it, red lowered it: the same two fixed tokens as a verdict, used for
 * "raised" and "lowered", not as a judgment that a lighter body weight is good), and the fill says which side it is (solid load, hatched
 * body weight), so neither rests on color. The tick at the net and the zero line are neutral on purpose: an accent tick turned red with the
 * red accent and vanished on a same-colored segment.
 */
type Tone = "pos" | "neg";
const TONE = {
  pos: { bg: "bg-positive", text: "text-positive", outline: "border-positive", css: "var(--positive)" },
  neg: { bg: "bg-negative", text: "text-negative", outline: "border-negative", css: "var(--negative)" },
} as const;
const hatch = (css: string): string => `repeating-linear-gradient(135deg, ${css} 0 4px, transparent 4px 7px)`;
/** The two halves of the bar's track: what lowers the ratio on the left, what raises it on the right. */
const TRACK = "linear-gradient(90deg, var(--negative-subtle) 50%, var(--positive-subtle) 50%)";

/** A part's sentence with its figure in bold and the color of its direction: "Heavier load raised the ratio **0.31×**", "**No change** from load". */
function Part({ text, tone }: { text: string; tone: Tone | null }) {
  if (text.startsWith("No change")) return <><b>No change</b>{text.slice("No change".length)}</>;
  const i = text.lastIndexOf(" ");
  return (
    <>
      {text.slice(0, i + 1)}
      <b className={cn("tabular", tone && TONE[tone].text)}>{text.slice(i + 1)}</b>
    </>
  );
}

/**
 * What moved the ratio, from the first quarter's best to the latest: the ratio's start and end, one bar for its rise split into the part
 * that came from load and the part that came from body weight (in the ratio's own × unit, so they add up to the visible difference, tick
 * included), and the two plain from-to facts.
 * The two segments differ by fill (solid, hatched) as well as position, and every number is also text, so nothing rests on color. It says
 * what each side did and never why (`relativeStrength.ts`).
 */
function WhatMoved({ change, bandLb }: { change: NonNullable<RelativeStrengthLift["change"]>; bandLb: number }) {
  const { from, to, parts } = change;
  const { loadX, weightX, ratioDelta, ratioPct } = parts;
  // A diverging bar with its zero fixed at the center of every card: what raised the ratio stacks to the right of it, what lowered it to the
  // left (load first, then body weight), and the net tick marks the sum. A part never draws over another, so a side that takes change back
  // sits on the other side of zero. The scale is fitted to the card, so a bar's length means something only beside its own figures.
  let right = 0;
  let left = 0;
  const stacks: { key: "load" | "weight"; from: number; to: number }[] = [];
  for (const [key, x] of [["load", loadX], ["weight", weightX]] as const) {
    if (Math.abs(x) < 1e-9) continue;
    if (x > 0) {
      stacks.push({ key, from: right, to: right + x });
      right += x;
    } else {
      stacks.push({ key, from: left + x, to: left });
      left += x;
    }
  }
  const half = (Math.max(right, -left, Math.abs(ratioDelta)) || 1) * 1.08;
  const pos = (v: number): number => 50 + (v / half) * 50;

  const shown = shownParts(parts);
  const loadTone: Tone | null = Math.abs(parts.loadLog) < 1e-12 ? null : loadX > 0 ? "pos" : "neg";
  const weightTone: Tone = weightX > 0 ? "pos" : "neg";
  const loadLine = partText("load", parts);
  const weightLine = partText("weight", parts);
  const share = whatMovedShare(change);
  const up = ratioDelta > 0.005;
  const down = ratioDelta < -0.005;
  const netEdge = pos(ratioDelta) > 78 ? "right" : pos(ratioDelta) < 22 ? "left" : "middle";

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-sm font-medium">
        What moved, {formatDate(from.date)} to {formatDate(to.date)}
        {change.approximate ? <span className="font-normal text-muted-foreground"> (approximate: a body weight here is from a reading far away)</span> : null}
      </p>
      <p className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
        <span className="text-2xl font-semibold tabular">{ratioText(from.ratio)}</span>
        <span className="text-xl text-muted-foreground" aria-label="to">
          →
        </span>
        <span className="text-2xl font-semibold tabular">{ratioText(to.ratio)}</span>
        <span className={cn("font-semibold tabular", up && "text-positive", down && "text-negative")}>
          <span aria-hidden>{up ? "↑ " : down ? "↓ " : "– "}</span>
          {ratioDeltaText(shown.net)}
        </span>
        <span className="text-sm whitespace-nowrap text-muted-foreground tabular">({signed(ratioPct)}%)</span>
      </p>
      <div className="pt-6" role="img" aria-label={`The ratio ${up ? "rose" : down ? "fell" : "did not change"} ${ratioDeltaText(shown.net).replace(/^[+−]/, "")}: ${loadLine}, ${weightLine}.`}>
        <div className="relative h-[18px] rounded-sm forced-colors:border forced-colors:border-[CanvasText]" style={{ backgroundImage: TRACK }}>
          {stacks.map((st, i) => {
            const tone: Tone = st.to > 0 ? "pos" : "neg";
            // Only the end farthest from zero is rounded, to the track's own radius: the end at zero stays square against the zero line, and where
            // two parts stack, the one underneath keeps square ends so they meet flush.
            const outermost = !stacks.some((o, j) => j > i && (o.to > 0) === (st.to > 0));
            const cap = outermost ? (st.to > 0 ? "rounded-r-sm" : "rounded-l-sm") : "";
            const box = { left: `${pos(st.from)}%`, width: `${((st.to - st.from) / half) * 50}%` };
            return st.key === "load" ? (
              <span key={st.key} data-part="load" data-tone={tone} className={cn("absolute inset-y-0 forced-colors:bg-[CanvasText]", TONE[tone].bg, cap)} style={box} />
            ) : (
              <span key={st.key} data-part="weight" data-tone={tone} className={cn("absolute inset-y-0 border-[1.5px] bg-clip-padding forced-colors:bg-[Highlight] forced-colors:border-[CanvasText]", TONE[tone].outline, cap)} style={{ ...box, backgroundImage: hatch(TONE[tone].css) }} />
            );
          })}
          <span data-part="zero" className="absolute -top-[5px] -bottom-[5px] left-1/2 z-10 -ml-[0.75px] w-[1.5px] bg-foreground forced-colors:bg-[CanvasText]" />
          <span className="absolute -top-2 -bottom-2 z-20 -ml-[1.5px] w-[3px] rounded-sm bg-foreground ring-[1.5px] ring-card forced-colors:bg-[CanvasText] forced-colors:ring-[Canvas]" style={{ left: `${pos(ratioDelta)}%` }}>
            <span
              className={cn(
                "absolute bottom-full pb-0.5 text-xs font-semibold whitespace-nowrap text-foreground",
                netEdge === "right" ? "right-[-1.5px]" : netEdge === "left" ? "left-[-1.5px]" : "left-1/2 -translate-x-1/2"
              )}
            >
              net {ratioDeltaText(shown.net)}
            </span>
          </span>
        </div>
        <div className="mt-2 grid grid-cols-[1fr_auto_1fr] text-[11.5px]" aria-hidden>
          <span className="text-negative">Ratio falls</span>
          <span className="font-semibold text-foreground">0</span>
          <span className="text-right text-positive">Ratio rises</span>
        </div>
      </div>
      <ul className="flex flex-wrap gap-x-[18px] gap-y-1 text-sm" aria-label="What moved the ratio">
        <li className="flex items-center gap-1.5">
          <span className={cn("inline-block h-2.5 w-3.5 rounded-[2px] forced-colors:bg-[CanvasText]", loadTone ? TONE[loadTone].bg : "bg-muted-foreground")} aria-hidden />
          <span>
            <Part text={loadLine} tone={loadTone} />
          </span>
        </li>
        <li className="flex items-center gap-1.5">
          <span className={cn("inline-block h-2.5 w-3.5 rounded-[2px] border-[1.5px] bg-clip-padding forced-colors:bg-[Highlight] forced-colors:border-[CanvasText]", TONE[weightTone].outline)} style={{ backgroundImage: hatch(TONE[weightTone].css) }} aria-hidden />
          <span>
            <Part text={weightLine} tone={weightTone} />
          </span>
        </li>
      </ul>
      <dl className="grid gap-1 border-t border-border pt-2 text-sm">
        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2">
          <dt className="text-muted-foreground">Load</dt>
          <dd className="tabular">
            {lbText(from.loadLb)} → {lbText(to.loadLb)} lb
          </dd>
          <dd className="tabular text-muted-foreground">{signed(to.loadLb - from.loadLb, 0)} lb</dd>
        </div>
        <div className="grid grid-cols-[6.5rem_minmax(0,1fr)_auto] items-baseline gap-2">
          <dt className="text-muted-foreground">Body weight</dt>
          <dd className="tabular">
            {lbText(from.weightLb)} → {lbText(to.weightLb)} lb
            {weightWithinBand(from, to, bandLb) ? <span className="block text-xs text-muted-foreground">within normal variation</span> : null}
          </dd>
          <dd className="tabular text-muted-foreground">{signed(to.weightLb - from.weightLb)} lb</dd>
        </div>
      </dl>
      {share ? <p className="text-sm text-muted-foreground">{share}</p> : null}
    </div>
  );
}

const lbText = (x: number): string => String(Number(x.toFixed(1)));

function PointsTable({ lift }: { lift: RelativeStrengthLift }) {
  const rows = [...lift.points].reverse().map((p) => [
    formatDate(p.date),
    loggedSetLabel(p),
    `${lbText(p.weightLb)} lb`,
    weightSourceText(p),
    ratioText(p.ratio),
  ]);
  return (
    <DataTable
      caption={`${lift.name}: heaviest logged set of each quarter, body weight and ratio, newest first`}
      columns={[{ label: "Date" }, { label: "Logged set" }, { label: "Body weight", numeric: true }, { label: "Body weight from" }, { label: "Ratio", numeric: true }]}
      rows={rows}
    />
  );
}

const CONFIG: ChartConfig = {
  ratio: { label: "Ratio", color: "var(--primary)" },
  load: { label: "Load", color: "var(--chart-1)" },
  weight: { label: "Body weight", color: "var(--chart-6)" },
};

function RatioChart({ lift, mode }: { lift: RelativeStrengthLift; mode: Mode }) {
  const data = useMemo(() => {
    const idx = indexedSeries(lift.points);
    return lift.points.map((p, i) => ({ label: formatDate(p.date), point: p, ratio: p.ratio, load: idx[i]!.load, weight: idx[i]!.weight, ratioIdx: idx[i]!.ratio }));
  }, [lift.points]);

  const keys = mode === "ratio" ? (["ratio"] as const) : (["load", "weight", "ratioIdx"] as const);
  const values = data.flatMap((d) => keys.map((k) => d[k]));
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const pad = Math.max(mode === "ratio" ? 0.05 : 2, (hi - lo) * 0.15);
  const { domain, ticks } = niceAxisTicks(lo - pad, hi + pad);
  const fmt = mode === "ratio" ? (v: number) => `${v.toFixed(2)}×` : (v: number) => String(Math.round(v));

  const what = mode === "ratio" ? `${lift.name}, heaviest logged load over body weight by quarter` : `${lift.name}, load, body weight and ratio by quarter, each indexed to 100 at the first`;
  const summary = seriesSummary(
    what,
    data.map((d) => ({ label: d.label, value: mode === "ratio" ? d.ratio : d.ratioIdx })),
    fmt
  );

  // A point built on a reading far from its day is hollow: it is drawn, and drawn as approximate.
  const dot = (stroke: string) => (props: { cx?: number; cy?: number; index?: number }) => {
    const { cx, cy, index } = props;
    if (cx === undefined || cy === undefined || index === undefined) return <g key={`d${index}`} />;
    const hollow = data[index]?.point.weightSource === "distant";
    return <circle key={`d${index}`} cx={cx} cy={cy} r={3.5} fill={hollow ? "var(--card)" : stroke} stroke={stroke} strokeWidth={2} />;
  };

  return (
    <div className="flex flex-col gap-2">
      <ChartContainer config={CONFIG} className="h-[220px] w-full min-w-0" role="img" aria-label={summary}>
        <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="label" interval="preserveStartEnd" padding={{ left: 24, right: 12 }} {...TIME_AXIS_PROPS} {...AXIS_PROPS} />
          <YAxis width={NUM_AXIS_WIDTH} domain={domain} ticks={ticks} interval={0} tickFormatter={fmt} {...AXIS_PROPS} />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name, item) => {
                  const p = (item?.payload as { point?: RatioPoint } | undefined)?.point;
                  const label = name === "ratioIdx" ? "Ratio" : name === "load" ? "Load" : name === "weight" ? "Body weight" : "Ratio";
                  return (
                    <span className="flex flex-col">
                      <span className="font-medium tabular">
                        {label} {fmt(Number(value))}
                      </span>
                      {p && name !== "weight" && name !== "load" ? (
                        <span className="text-xs text-muted-foreground">
                          {loggedSetLabel(p)} at {lbText(p.weightLb)} lb, {weightSourceText(p)}
                        </span>
                      ) : null}
                    </span>
                  );
                }}
              />
            }
          />
          {mode === "ratio" ? (
            <Line dataKey="ratio" type="linear" stroke="var(--primary)" strokeWidth={2} dot={dot("var(--primary)")} isAnimationActive={false} />
          ) : (
            <>
              <Line dataKey="load" type="linear" stroke="var(--chart-1)" strokeWidth={1.5} dot={false} isAnimationActive={false} />
              <Line dataKey="weight" type="linear" stroke="var(--chart-6)" strokeWidth={1.5} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
              <Line dataKey="ratioIdx" type="linear" stroke="var(--primary)" strokeWidth={2.5} dot={dot("var(--primary)")} isAnimationActive={false} />
            </>
          )}
        </LineChart>
      </ChartContainer>
      {mode === "parts" ? <PartsKey /> : <HollowKey data={data.some((d) => d.point.weightSource === "distant")} />}
    </div>
  );
}

/** The key for the "Load and body weight" chart: each line has its own dash and weight, so color is not the only thing telling them apart. */
function PartsKey() {
  const items = [
    { label: "Load", dash: undefined, width: 1.5, stroke: "var(--chart-1)" },
    { label: "Body weight", dash: "5 4", width: 1.5, stroke: "var(--chart-6)" },
    { label: "Ratio (load ÷ body weight)", dash: undefined, width: 3, stroke: "var(--primary)" },
  ];
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Key">
      {items.map((i) => (
        <li key={i.label} className="flex items-center gap-1.5">
          <svg width="22" height="8" aria-hidden>
            <line x1="0" y1="4" x2="22" y2="4" stroke={i.stroke} strokeWidth={i.width} {...(i.dash ? { strokeDasharray: i.dash } : {})} />
          </svg>
          {i.label}
        </li>
      ))}
      <li>Each indexed to 100 at the first quarter. The ratio rises when the load line climbs or the body weight line falls.</li>
    </ul>
  );
}

function HollowKey({ data }: { data: boolean }) {
  if (!data) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <svg width="12" height="12" aria-hidden>
        <circle cx="6" cy="6" r="4" fill="var(--card)" stroke="var(--primary)" strokeWidth="2" />
      </svg>
      Hollow: body weight is from the nearest reading, which is far from that day. Approximate.
    </p>
  );
}
