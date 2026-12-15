import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { FIXED_MODALITY_COLORS } from "@/components/dashboard/charts/chartUtils";
import { MONTH_CHART_MARGIN, MONTH_Y_AXIS_WIDTH, SPLIT_CHART_MARGIN, SPLIT_FIGURE_COLOR, showBarFigure, showSplitFigures, splitFiguresFit } from "@/components/reports/TrainingMixReport";
import { wholeShares } from "@/lib/classify/classifyModality";
import { WHITE, contrastRatio, type Oklch } from "@/lib/theme/contrast";
import { buildInsights } from "@/lib/analytics/buildInsights";
import { buildTrainingMix } from "@/lib/analytics/trainingMix";
import { MODALITY_LIST } from "@/types/modality";
import { loadSampleRows } from "./fixtures/sampleRows";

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

const insights = buildInsights(await loadSampleRows());

describe("the figures on the month charts", () => {
  it("draws a days figure only on a bar wide enough to hold it", () => {
    expect(showBarFigure(40)).toBe(true);
    expect(showBarFigure(16)).toBe(true);
    expect(showBarFigure(10)).toBe(false);
  });

  it("draws the three split figures only above a bar wide enough to hold them", () => {
    expect(showSplitFigures(40)).toBe(true);
    expect(showSplitFigures(22)).toBe(true);
    expect(showSplitFigures(18)).toBe(false);
  });

  it("keeps the split's figure lines only where the chart is wide enough for them, and gives the room back where it is not", () => {
    expect(splitFiguresFit(null, 13)).toBe(true); // not measured yet
    expect(splitFiguresFit(1280, 13)).toBe(true);
    expect(splitFiguresFit(375, 13)).toBe(false); // a year on a phone: about 20px a bar, too thin for a two-digit figure
    expect(splitFiguresFit(375, 6)).toBe(true);
    expect(splitFiguresFit(375, 24)).toBe(false);
    expect(splitFiguresFit(700, 55)).toBe(false); // All time on the printed page
    expect(splitFiguresFit(700, 0)).toBe(true);
  });

  it("rounds a month's shares to whole numbers that still add to 100, never a point from the table's tenths", () => {
    // 33.3 / 33.3 / 33.4 is the case independent rounding gets wrong (33 + 33 + 33 = 99); 47.6 / 36.4 / 16.0 must not lose its 48.
    expect(wholeShares({ M: 33.3, W: 33.3, G: 33.4 })).toEqual({ M: 33, W: 33, G: 34 });
    expect(wholeShares({ M: 16.0, W: 47.6, G: 36.4 })).toEqual({ M: 16, W: 48, G: 36 });
    expect(wholeShares({ M: 0, W: 100, G: 0 })).toEqual({ M: 0, W: 100, G: 0 });
    // A tie (two shares ending .5, one point to give) goes to either; it still adds to 100.
    const tie = wholeShares({ M: 12.5, W: 62.5, G: 25 });
    expect(tie.M + tie.W + tie.G).toBe(100);
    expect(tie.G).toBe(25);
    // Every month of the sample: three whole numbers that add to 100, each within a point of its tenth.
    const months = buildTrainingMix(insights.allRows, null, "2026-09-11").mix.flatMap((m) => (m.split ? [m.split] : []));
    expect(months.length).toBeGreaterThan(12);
    for (const row of months) {
      const w = wholeShares(row);
      expect(w.M + w.W + w.G).toBe(100);
      for (const k of MODALITY_LIST) expect(Math.abs(w[k] - row[k])).toBeLessThan(1);
    }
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
    expect(source.match(/margin=\{figuresFit \? SPLIT_CHART_MARGIN : MONTH_CHART_MARGIN\}/g)).toHaveLength(1);
    expect(source.match(/width=\{MONTH_Y_AXIS_WIDTH\}/g)).toHaveLength(2);
  });
});
