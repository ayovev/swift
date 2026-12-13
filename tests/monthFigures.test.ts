import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_MODALITY_COLORS } from "@/components/dashboard/charts/chartUtils";
import { MONTH_CHART_MARGIN, MONTH_Y_AXIS_WIDTH, SPLIT_CHART_MARGIN, SPLIT_FIGURE_COLOR, showBarFigure, showSplitFigures } from "@/components/reports/TrainingMixReport";
import { WHITE, contrastRatio, type Oklch } from "@/lib/theme/contrast";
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

  it("draws the three split figures only above a bar wide enough to hold them", () => {
    expect(showSplitFigures(40)).toBe(true);
    expect(showSplitFigures(28)).toBe(true);
    expect(showSplitFigures(20)).toBe(false);
  });

  it("reads each split figure at 4.5:1 or better on the white page, in its modality's hue", () => {
    for (const m of MODALITY_LIST) {
      const color = SPLIT_FIGURE_COLOR[m];
      const token = color.match(/^var\(--(.+)\)$/);
      const literal = color.match(/^oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)$/);
      const text: Oklch = token ? lightToken(token[1]!) : { l: Number(literal![1]), c: Number(literal![2]), h: Number(literal![3]) };
      // The same hue as the fixed color it stands for, so the figure and its segment read as one.
      const fill = lightToken(FIXED_MODALITY_COLORS[m].replace(/^var\(--(.+)\)$/, "$1"));
      expect(Math.abs(text.h - fill.h), `${m} hue`).toBeLessThan(1);
      expect(contrastRatio(text, WHITE), `${m} figure`).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("gives both month charts the same y-axis width and side margins, so their columns line up", () => {
    expect(MONTH_Y_AXIS_WIDTH).toBeGreaterThan(0);
    expect(MONTH_CHART_MARGIN).toEqual({ top: 16, right: 8, bottom: 8, left: 0 });
    // Only the top differs: the split has three lines of figures above its bars.
    expect({ ...SPLIT_CHART_MARGIN, top: MONTH_CHART_MARGIN.top }).toEqual(MONTH_CHART_MARGIN);
    const source = readFileSync(join(process.cwd(), "src/components/reports/TrainingMixReport.tsx"), "utf8");
    expect(source.match(/margin=\{MONTH_CHART_MARGIN\}/g)).toHaveLength(1);
    expect(source.match(/margin=\{SPLIT_CHART_MARGIN\}/g)).toHaveLength(1);
    expect(source.match(/width=\{MONTH_Y_AXIS_WIDTH\}/g)).toHaveLength(2);
  });
});
