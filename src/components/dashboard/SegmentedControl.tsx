import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

export interface SegmentedControlOption<T extends string> {
  id: T;
  label: string;
  /** A leading icon (decorative: the label still names the option). */
  icon?: ReactNode;
  /** Below `sm` only the icon shows; the label stays as the accessible name. Only meaningful with an icon. */
  collapseLabel?: boolean;
  disabled?: boolean;
  /** Shown in a popover on hover/focus of a disabled option — explains *why* it's unavailable. */
  title?: string;
}

/**
 * The active-item accent classes, shared with ThemeControls' mode buttons
 * (which hand-render for icon support but are otherwise the same control
 * family).
 * The ghost Button variant's own hover is two separate rules — plain
 * hover:bg-accent and a differently-opacity'd dark:hover:bg-accent/50 — so
 * both have to be pinned here or the active item only keeps its accent tint
 * on hover in whichever mode this doesn't override.
 */
export const ACTIVE_SEGMENT_CLASSES =
  "bg-accent-subtle text-accent-link hover:bg-accent-subtle hover:text-accent-link dark:hover:bg-accent-subtle dark:hover:text-accent-link";

/**
 * A bordered row of ghost buttons, active option in the accent — extracted
 * so every segmented control in the app (rep-max filter, color mode) reads
 * as one control family instead of each picking its own look.
 */
export function SegmentedControl<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  wrap = false,
  evenOnPhone = false,
}: {
  value: T;
  onChange: (value: T) => void;
  options: readonly SegmentedControlOption<T>[];
  ariaLabel: string;
  /** Let the options wrap onto a second row when they don't fit, rather than run past the edge. */
  wrap?: boolean;
  /**
   * Below `sm`, lay the options out as a grid of equal cells instead of a wrapping row of unequal ones, so seven options of different widths read as
   * columns and not as 3, 3 and 1 with a ragged right edge (the report period control). From `sm` it is the usual single row.
   */
  evenOnPhone?: boolean;
}) {
  return (
    <TooltipProvider>
      <div
        role="group"
        aria-label={ariaLabel}
        className={cn("flex items-center gap-0.5 rounded-md border border-border p-0.5", wrap && "flex-wrap", evenOnPhone && "max-sm:grid max-sm:w-full max-sm:grid-cols-3")}
      >
        {options.map((option) => {
          const button = (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={option.disabled}
              onClick={() => onChange(option.id)}
              aria-pressed={value === option.id}
              className={cn("h-7 px-2.5 text-xs", evenOnPhone && "max-sm:w-full max-sm:px-1", value === option.id && ACTIVE_SEGMENT_CLASSES)}
            >
              {option.icon}
              <span className={cn(option.collapseLabel && option.icon && "max-sm:sr-only")}>{option.label}</span>
            </Button>
          );

          if (!option.disabled || !option.title) {
            return <span key={option.id} className={evenOnPhone ? "max-sm:block" : undefined}>{button}</span>;
          }

          return (
            <Tooltip key={option.id}>
              {/* A disabled <button> is pointer-events-none and never focusable, so it
                  can't be the tooltip trigger itself — the tabIndex'd wrapper span is. */}
              <TooltipTrigger asChild>
                <span tabIndex={0} className={cn("inline-flex rounded-md", evenOnPhone && "max-sm:flex")}>
                  {button}
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom">{option.title}</TooltipContent>
            </Tooltip>
          );
        })}
      </div>
    </TooltipProvider>
  );
}
