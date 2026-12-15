import { useRef } from "react";
import { CartesianGrid, Line, LineChart, XAxis, YAxis, type TooltipContentProps } from "recharts";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { AXIS_PROPS, NUM_AXIS_WIDTH, niceAxisTicks, TIME_AXIS_PROPS } from "./chartUtils";
import { RangeBand, useRangeDrag } from "./RangeDrag";
import { cn } from "@/lib/utils";
import {
  bucketTickInterval,
  formatBucketLabel,
  granularityLabel,
  type Granularity,
} from "@/lib/analytics/granularity";

interface BodyCompLineChartProps {
  data: LinePoint[];
  seriesLabel: string;
  /** e.g. "lb" or "%" — appended to axis ticks and the tooltip value. */
  unit: string;
  granularity: Granularity;
  /** The days the chart covers, YYYY-MM-DD, so a drag is held inside them. */
  coverage?: { start: string; end: string } | undefined;
  /** Sets the date range from a drag across the chart (a mouse or pen; see RangeDrag.tsx). Omit for a chart without dragging. */
  onRangeSelect?: ((start: string, end: string) => void) | undefined;
  /** How a value reads in the header and tooltip, before its unit. One decimal unless given (Nutrition passes whole numbers). */
  formatValue?: ((value: number) => string) | undefined;
  /** Whether the y axis ticks carry the unit (they do unless told not to). A long unit such as "kcal" wrapped under four-digit ticks and was clipped at the top, so Nutrition's calories leave it to the header and tooltip. */
  unitOnAxis?: boolean | undefined;
  /** The least the y axis extends past the data on each side, in the series' unit. 1 suits pounds and percent; a ratio near 1 g/lb needs a
   * fraction of that, or its line sits flat in the middle of an axis five times its range. */
  minPad?: number | undefined;
  /** What the key under the chart says a hollow dot is, shown when any point is `thin` ("Fewer than 3 counted days, not joined to the line"). */
  thinLabel?: string | undefined;
}

/** One bucket of a line chart. */
export interface LinePoint {
  bucket: string;
  /** Null where nothing was measured: the bucket is not drawn (a gap, never a zero). */
  value: number | null;
  /** Resting on too little to join the line: a hollow dot of its own, as a share chart draws a thin bucket. */
  thin?: boolean | undefined;
  /** A line under the value in the tooltip, saying what it rests on ("2 counted days"). */
  detail?: string | undefined;
}

const oneDecimal = (v: number) => v.toFixed(1);
/** A tick without float noise: a 0.05 step can land on 1.1500000000000001. */
const tickText = (v: number) => String(Number(v.toPrecision(6)));

/** The x axis's padding on each side: points start this far in from the plot's edges (RangeDrag.tsx maps a drag with it). */
const X_PADDING = 12;

/** "181.0 lb", "15.1%", "26.0": a space before a word unit, none before a percent sign. */
export function withUnit(value: string, unit: string): string {
  if (!unit) return value;
  return unit === "%" ? `${value}%` : `${value} ${unit}`;
}

/**
 * One metric's trend over time (a body-composition metric, or a Nutrition average per counted day) — small multiples, one chart
 * per metric, same reasoning as LiftGrid: weight, body fat %, and skeletal
 * muscle mass live on incomparable scales, so one shared axis would flatten
 * whichever metric has the smaller range. Each chart auto-scales to its own
 * data instead.
 *
 * A bucket a scan didn't measure is `null`, not zero (buildBodyCompData
 * already excludes it from the average); `connectNulls={false}` draws a gap
 * there instead of a false zero dip.
 */
export function BodyCompLineChart({ data, seriesLabel, unit, granularity, coverage, onRangeSelect, formatValue = oneDecimal, unitOnAxis = true, minPad = 1, thinLabel }: BodyCompLineChartProps) {
  const plotRef = useRef<HTMLDivElement>(null);
  // `solid` is the line (null at a thin point, so the line breaks there rather than dipping to it); `thinValue` is a thin
  // point's hollow dot. A whole point between two thin ones keeps its filled dot, so it is never lost.
  const rows = data
    .filter((d): d is LinePoint & { value: number } => d.value !== null)
    .map((d) => ({
      ...d,
      label: formatBucketLabel(d.bucket, granularity),
      solid: d.thin ? null : d.value,
      thinValue: d.thin ? d.value : null,
    }));
  const anyThin = rows.some((r) => r.thin);

  // Only the buckets a scan measured are drawn, so a drag maps over these rows, not every bucket.
  const range = useRangeDrag({ containerRef: plotRef, buckets: rows.map((r) => r.bucket), granularity, coverage, layout: { kind: "points", inset: X_PADDING }, onSelect: onRangeSelect });

  if (rows.length < 2) return null;

  const best = Math.max(...rows.map((r) => r.value));
  const worst = Math.min(...rows.map((r) => r.value));
  const pad = Math.max(minPad, (best - worst) * 0.15);
  const { domain: yDomain, ticks: yTicks } = niceAxisTicks(worst - pad, best + pad);
  const last = rows[rows.length - 1]!;
  const latest = last.value;
  // Each point is the average of the scans in its bucket (buildBodyCompData), so the header says so: "latest 181.0" beside
  // Overview's "180.9 lb" (the latest single reading) read as two answers to one question.
  const headline = `${last.label} average ${withUnit(formatValue(latest), unit)}`;
  const config: ChartConfig = { solid: { label: seriesLabel, color: "var(--primary)" } };
  const thinCount = rows.filter((r) => r.thin).length;
  const thinNote = thinCount > 0 && thinLabel ? `, ${thinCount} of ${rows.length} points drawn apart: ${thinLabel.charAt(0).toLowerCase()}${thinLabel.slice(1)}` : "";

  return (
    <div>
      <div className="mb-1 flex items-baseline justify-between gap-2">
        <h2 className="text-sm font-medium">{seriesLabel}</h2>
        <span className="text-xs text-muted-foreground tabular">{headline}</span>
      </div>
      <div
        ref={plotRef}
        onPointerDown={range.chart.onPointerDown}
        onPointerMove={range.chart.onPointerMove}
        onPointerCancel={range.chart.onPointerCancel}
        onPointerUp={(e) => void range.chart.end(e)}
        className={cn("relative", range.drag && "select-none")}
      >
      <ChartContainer
        config={config}
        className="h-[200px] w-full min-w-0"
        role="img"
        aria-label={`${seriesLabel} over time, ${granularityLabel(granularity).toLowerCase()} by ${granularityLabel(granularity).toLowerCase()}, ${headline}${thinNote}`}
      >
        <LineChart data={rows} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis
            dataKey="label"
            interval={bucketTickInterval(rows.length)}
            padding={{ left: X_PADDING, right: X_PADDING }}
            {...TIME_AXIS_PROPS}
            {...AXIS_PROPS}
          />
          <YAxis
            width={NUM_AXIS_WIDTH}
            domain={yDomain}
            ticks={yTicks}
            interval={0} // see niceAxisTicks() in chartUtils.ts for why
            tickFormatter={(v: number) => (unitOnAxis ? withUnit(tickText(v), unit) : tickText(v))}
            {...AXIS_PROPS}
          />
          <ChartTooltip
            content={(props: TooltipContentProps) => {
              const p = props.payload?.[0]?.payload as (typeof rows)[number] | undefined;
              if (!props.active || !p) return null;
              return (
                <div className="grid min-w-[8rem] gap-0.5 rounded-lg border border-border/50 bg-background px-2.5 py-1.5 text-xs shadow-xl">
                  <span className="font-medium">{p.label}</span>
                  <span className="font-medium tabular">{withUnit(formatValue(p.value), unit)}</span>
                  {p.detail ? <span className="text-muted-foreground tabular">{p.detail}</span> : null}
                  {p.thin ? <span className="text-muted-foreground">Too few to join the line</span> : null}
                </div>
              );
            }}
          />
          <Line
            dataKey="solid"
            type="monotone"
            stroke="var(--primary)"
            strokeWidth={2}
            dot={{ r: 3, fill: "var(--primary)" }}
            connectNulls={false}
            isAnimationActive={false}
          />
          {anyThin ? (
            <Line
              dataKey="thinValue"
              stroke="none"
              dot={{ r: 3.5, fill: "var(--card)", stroke: "var(--primary)", strokeWidth: 1.5 }}
              activeDot={false}
              legendType="none"
              isAnimationActive={false}
            />
          ) : null}
        </LineChart>
      </ChartContainer>
      <RangeBand drag={range.drag} />
      </div>
      {anyThin && thinLabel ? (
        <p className="mt-1 inline-flex items-center gap-1.5 text-xs text-muted-foreground" data-thin-key>
          <svg width="10" height="10" aria-hidden>
            <circle cx="5" cy="5" r="3.5" fill="none" stroke="var(--primary)" strokeWidth="1.5" />
          </svg>
          {thinLabel}
        </p>
      ) : null}
      </div>
  );
}
