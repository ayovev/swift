import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_MODALITY_COLORS } from "@/components/dashboard/charts/chartUtils";
import { MONTH_CHART_MARGIN, MONTH_Y_AXIS_WIDTH, SEGMENT_FIGURE_FILL, showBarFigure, showSegmentFigure } from "@/components/reports/TrainingMixReport";
import { BLACK, WHITE, contrastRatio, type Oklch } from "@/lib/theme/contrast";
import { MODALITY_LIST } from "@/types/modality";

/**
 * The figures on the Training mix report's month charts: where one is drawn, what color it is, and that the two charts share one plot so a
 * month sits in the same column in each. jsdom has no layout, so the drawn result is checked in Chromium; these pin the rules.
 */

const CSS = readFileSync(join(process.cwd(), "src/index.css"), "utf8");

/** `--repmax-N` in `:root` (the light page, which a report always is). */
function lightToken(name: string): Oklch {
  const m = CSS.match(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\)`));
  expect(m).not.toBeNull();
  return { l: Number(m![1]), c: Number(m![2]), h: Number(m![3]) };
}

describe("the figures on the month charts", () => {
  it("draws a days figure only on a bar wide enough to hold it", () => {
    expect(showBarFigure(40)).toBe(true);
    expect(showBarFigure(16)).toBe(true);
    expect(showBarFigure(10)).toBe(false);
  });

  it("draws a split figure only in a segment wide and tall enough to hold it", () => {
    expect(showSegmentFigure(40, 30)).toBe(true);
    expect(showSegmentFigure(40, 13)).toBe(false);
    expect(showSegmentFigure(25, 30)).toBe(false);
  });

  it("reads at 4.5:1 or better on each fixed modality color", () => {
    for (const m of MODALITY_LIST) {
      const fill = lightToken(FIXED_MODALITY_COLORS[m].replace(/^var\(--(.+)\)$/, "$1"));
      const text = SEGMENT_FIGURE_FILL[m] === "#fff" ? WHITE : BLACK;
      expect(contrastRatio(fill, text), `${m} figure`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives both month charts the same y-axis width and margins, so their columns line up", () => {
    expect(MONTH_Y_AXIS_WIDTH).toBeGreaterThan(0);
    expect(MONTH_CHART_MARGIN).toEqual({ top: 16, right: 8, bottom: 8, left: 0 });
    const source = readFileSync(join(process.cwd(), "src/components/reports/TrainingMixReport.tsx"), "utf8");
    expect(source.match(/margin=\{MONTH_CHART_MARGIN\}/g)).toHaveLength(2);
    expect(source.match(/width=\{MONTH_Y_AXIS_WIDTH\}/g)).toHaveLength(2);
  });
});
