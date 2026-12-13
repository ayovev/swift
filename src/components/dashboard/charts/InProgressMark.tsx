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
 * The same mark for a stacked bar whose segments are three fixed colors: each segment's own color as the hatch over a faint wash of that
 * color, outlined, which is what the days-trained bar is (ink hatch over a wash of the ink). Used by the Training mix report's M/W/G split
 * for a month the period cuts, so a partial month reads as the same kind of bar on both charts: hollow where a full month is solid.
 */
export function PartHatchPattern({ id, color }: { id: string; color: string }) {
  return (
    <pattern id={id} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="6" height="6" fill={color} fillOpacity={0.08} />
      <path d="M0 0V6" stroke={color} strokeWidth="2" />
    </pattern>
  );
}

/** A Recharts bar shape: the segment solid, or hatched and outlined in its own color when the row is a partial month (`payload.partial`). */
export function PartMonthBar(props: { patternId: string; x?: number; y?: number; width?: number; height?: number; fill?: string; payload?: { partial?: boolean } }) {
  const { patternId, x = 0, y = 0, width = 0, height = 0, fill, payload } = props;
  if (height <= 0 || width <= 0) return null;
  const partial = payload?.partial === true;
  return (
    <rect
      x={partial ? x + 0.5 : x}
      y={partial ? y + 0.5 : y}
      width={partial ? Math.max(width - 1, 0) : width}
      height={partial ? Math.max(height - 1, 0) : height}
      fill={partial ? `url(#${patternId})` : fill}
      stroke={partial ? fill : "none"}
      strokeWidth={partial ? 1 : 0}
      data-partial={partial ? "true" : undefined}
    />
  );
}

/** The key for the split's hatch: the same swatch in a neutral gray, since the three colors cannot all be in it. */
export function PartOverlayKey({ label = "Partial month" }: { label?: string }) {
  const id = useSvgId("part-overlay-key");
  return (
    <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <svg width="12" height="12" aria-hidden className="shrink-0">
        <defs>
          <PartHatchPattern id={id} color="var(--muted-foreground)" />
        </defs>
        <rect x="0.5" y="0.5" width="11" height="11" rx="2" fill={`url(#${id})`} stroke="var(--muted-foreground)" strokeWidth="1" />
      </svg>
      {label}
    </span>
  );
}
