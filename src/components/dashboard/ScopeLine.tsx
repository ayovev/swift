import { CalendarRange, ChevronDown } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { DateRangePicker } from "./DateRangePicker";
import type { DateRange, DateRangePreset } from "@/lib/analytics/dateRange";
import { GRANULARITY_OPTIONS, MAX_DAILY_SPAN_DAYS, type Granularity } from "@/lib/analytics/granularity";
import { capture } from "@/lib/posthog";

/** An inline chip trigger — a bordered control that still reads as part of the sentence around it. */
export const INLINE_TRIGGER =
  "mx-0.5 inline-flex items-center gap-1 rounded-md border border-border bg-card px-2 py-0.5 align-baseline text-[15px] font-medium text-foreground shadow-xs transition-colors hover:border-foreground/30 hover:bg-muted";

const GRANULARITY_PHRASE: Record<Granularity, string> = {
  daily: "by day",
  weekly: "by week",
  monthly: "by month",
  quarterly: "by quarter",
  yearly: "by year",
};

const MAX_DAILY_SPAN_YEARS = Math.round(MAX_DAILY_SPAN_DAYS / 365);
const DAILY_DISABLED_REASON = `Ranges under ${MAX_DAILY_SPAN_YEARS} year${MAX_DAILY_SPAN_YEARS === 1 ? "" : "s"}`;

/**
 * Over a span longer than this, weekly grouping is mostly thin weeks of two or three workouts, so its share charts are mostly hollow
 * dots (see ShareAreaChart): the menu still offers it, and says so.
 */
const WEEKLY_NOISY_AFTER_DAYS = 365;

interface ScopeLineProps {
  /** The uploaded log's own full span — bounds and disables the calendar. */
  dateBounds: DateRange;
  range: DateRange | null;
  rangePreset: DateRangePreset;
  onRangeSelect: (range: DateRange | null, preset: DateRangePreset) => void;
  granularity: Granularity;
  onGranularityChange: (granularity: Granularity) => void;
  /** True once the selected range (or the full log, at "all time") outgrows daily's legibility. */
  dailyDisabled: boolean;
  /** The days the selected range actually covers ("Nov 21, 2022 – Dec 5, 2026"), shown under the sentence; null when there is nothing to cover. */
  covers?: string | null;
}

/**
 * The two view-scope controls — date range and grouping — written as one
 * sentence under the page title: "Showing all time, grouped by month."
 *
 * They used to sit in the global header beside theme, sync and file
 * controls, which made them look like app settings. They're not: they
 * change what the charts directly below show, on nearly every visit, so
 * they live next to that content and read as a description of it. Views
 * the range doesn't apply to (Insights) render a plain sentence saying so
 * instead of this — see Dashboard.tsx.
 */
export function ScopeLine(props: ScopeLineProps) {
  const selectGranularity = (id: Granularity) => {
    if (id === props.granularity) return;
    props.onGranularityChange(id);
    capture({ name: "granularity_changed", props: { granularity: id } });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <p className="text-base text-muted-foreground">
        Showing{" "}
        <DateRangePicker
          inline
          dateBounds={props.dateBounds}
          value={props.range}
          preset={props.rangePreset}
          onSelect={props.onRangeSelect}
        />
        , grouped{" "}
        {/* The closing period stays with the grouping chip: on a phone it wrapped onto a line of its own. */}
        <span className="whitespace-nowrap">
          <DropdownMenu>
            <DropdownMenuTrigger className={INLINE_TRIGGER} aria-label={`Grouped ${GRANULARITY_PHRASE[props.granularity]}`}>
              {GRANULARITY_PHRASE[props.granularity]}
              <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden="true" />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start">
              <DropdownMenuRadioGroup
                value={props.granularity}
                onValueChange={(v) => selectGranularity(v as Granularity)}
              >
                {GRANULARITY_OPTIONS.map((o) => {
                  const disabled = o.id === "daily" && props.dailyDisabled;
                  const span = props.range ?? props.dateBounds;
                  const noisy = o.id === "weekly" && span.end.diff(span.start, "day") > WEEKLY_NOISY_AFTER_DAYS;
                  return (
                    <DropdownMenuRadioItem key={o.id} value={o.id} disabled={disabled}>
                      {o.label}
                      {disabled ? (
                        <span className="ml-3 text-xs text-muted-foreground">{DAILY_DISABLED_REASON}</span>
                      ) : null}
                      {noisy ? <span className="ml-3 text-xs text-muted-foreground">Noisy over this range</span> : null}
                    </DropdownMenuRadioItem>
                  );
                })}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          .
        </span>
      </p>
      {props.covers ? (
        <div className="flex items-center gap-1.5 font-mono text-xs tracking-[0.06em] text-muted-foreground tabular-nums">
            <CalendarRange className="size-3.5" aria-hidden="true" />
            {props.covers}
          </div>
      ) : null}
    </div>
  );
}
