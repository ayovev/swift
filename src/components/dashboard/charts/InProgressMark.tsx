import { useId } from "react";

/**
 * The mark for a month still under way, shared by Overview's days-trained chart and the reports' (a partial month's bar is a different kind
 * of bar, not a smaller amount: a period that cuts a month, or the month still running, would otherwise read as a drop).
 */
export const DAYS_INK = "var(--primary)";
/** How strongly a full month's bar is filled. Full strength: the accent is held to 3:1 against the page in both modes (themeContrast.test.ts), and fading it would take it under. */
export const DAYS_FILL_OPACITY = 1;

/**
 * The fill that marks a month still under way: a single-direction 45° hatch in the
 * same ink as the full months, over a faint wash of it. A pattern rather than a lighter shade, so
 * "in progress" reads as a different kind of bar, not a smaller amount, and
 * survives without color. One direction of lines rather than a cross-hatch: it is
 * the usual chart mark for "not final", it leaves the bar's top edge easy to
 * read, and its stripes stay distinct at phone width and in a 12px key, where
 * finer pinstripes blurred into a flat tint (compared side by side). One definition serves the bar and its key; `id`
 * comes from useId with the colons React puts in it stripped, since they are
 * awkward inside `url(#...)`.
 */
export function InProgressPattern({ id }: { id: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill={DAYS_INK} fillOpacity={0.08} />
      <path d="M0 0V6" stroke={DAYS_INK} strokeOpacity={DAYS_FILL_OPACITY} strokeWidth="2" />
    </pattern>
  );
}

export function useSvgId(prefix: string): string {
  return `${prefix}-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

/** The key under the chart: a swatch of the in-progress fill and what it means. */
export function InProgressKey({ label = "This month so far" }: { label?: string }) {
  const id = useSvgId("in-progress-key");
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <svg width="12" height="12" aria-hidden className="shrink-0">
        <defs>
          <InProgressPattern id={id} />
        </defs>
        <rect x="0.5" y="0.5" width="11" height="11" rx="2" fill={`url(#${id})`} stroke={DAYS_INK} strokeOpacity={DAYS_FILL_OPACITY} strokeWidth="1" />
      </svg>
      {label}
    </span>
  );
}

/**
 * The same mark for a stacked bar whose segments are three fixed colors: a hatch of white lines drawn over each segment, since a tinted
 * ink fill would hide the colors it is there to keep. Used by the Training mix report's M/W/G split for a month the period cuts.
 */
export function PartOverlayPattern({ id }: { id: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <path d="M0 0V6" stroke="#fff" strokeOpacity={0.75} strokeWidth="2" />
    </pattern>
  );
}

/** A Recharts bar shape: the segment as drawn, and over it the hatch when the row is a part month (`payload.partial`). */
export function PartMonthBar(props: { patternId: string; x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: { partial?: boolean } }) {
  const { patternId, x = 0, y = 0, width = 0, height = 0, fill, payload } = props;
  if (height <= 0 || width <= 0) return null;
  return (
    <g data-partial={payload?.partial ? "true" : undefined}>
      <rect x={x} y={y} width={width} height={height} fill={fill} />
      {payload?.partial ? <rect x={x} y={y} width={width} height={height} fill={`url(#${patternId})`} /> : null}
    </g>
  );
}

/** The key for `PartOverlayPattern`: a gray swatch with the hatch over it. */
export function PartOverlayKey({ label = "Part of a month" }: { label?: string }) {
  const id = useSvgId("part-overlay-key");
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <svg width="12" height="12" aria-hidden className="shrink-0">
        <defs>
          <PartOverlayPattern id={id} />
        </defs>
        <rect width="12" height="12" rx="2" fill="var(--muted-foreground)" />
        <rect width="12" height="12" rx="2" fill={`url(#${id})`} />
      </svg>
      {label}
    </span>
  );
}
