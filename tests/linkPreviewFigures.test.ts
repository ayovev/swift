import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import dayjs from "dayjs";
import customParseFormat from "dayjs/plugin/customParseFormat";
import { describe, expect, it } from "vitest";
import { loadSampleRows } from "./fixtures/sampleRows";
import { parseRows } from "@/lib/analytics/buildDashboardData";
import { bodyWeightStat, daysTrainedStat } from "@/lib/analytics/overview";
import { readingsFromInBody } from "@/lib/analytics/insights/bodyReadings";
import { buildNutritionData } from "@/lib/analytics/nutrition";
import { extendSampleRows } from "@/lib/sample/extendSample";
import { generateSampleBodyComp } from "@/lib/sample/generateSampleBodyComp";
import { generateSampleNutrition } from "@/lib/sample/generateSampleNutrition";

dayjs.extend(customParseFormat);

/**
 * The marketing site's link-preview image (web/scripts/renderOgImage.ts, web/src/assets/og-image.png) prints three figures: days
 * trained, the average counted day's calories and body weight. They are what the app shows for the bundled sample with the clock
 * pinned to Nov 30, 2026 (the day the README's screenshots were shot), and the two sample generators were tuned to land on them.
 * Nothing else ties the picture to the data, so a change to either generator, the sample export or the day rules would leave a
 * card that quotes numbers the demo no longer shows. If this fails, read the three figures off the app (Overview, and Nutrition's
 * "Average counted day") and put them in FIGURES in that script, then run `npm run render:og` in web/. Move the numbers here only
 * if you meant the sample to change: the expected values are read from the script, not retyped, so the two cannot drift apart.
 */
const TODAY = dayjs("2026-11-30");
const ISO = TODAY.format("YYYY-MM-DD");

function figuresInScript(): Record<string, { value: string; unit: string }> {
  const source = readFileSync(resolve(process.cwd(), "web/scripts/renderOgImage.ts"), "utf8");
  const block = /const FIGURES = \[([\s\S]*?)\] as const;/.exec(source)?.[1] ?? "";
  const found: Record<string, { value: string; unit: string }> = {};
  for (const m of block.matchAll(/label: "([^"]+)", value: "([^"]+)", unit: "([^"]+)"/g)) found[m[1]!] = { value: m[2]!, unit: m[3]! };
  return found;
}

describe("the link-preview image's figures match the demo", () => {
  it("reads three figures from the render script", () => {
    expect(Object.keys(figuresInScript()).sort()).toEqual(["Body", "Food", "Training"]);
  });

  it("days trained, average counted day and body weight are what sample mode shows on Nov 30, 2026", async () => {
    const figures = figuresInScript();
    const rows = extendSampleRows(await loadSampleRows(), TODAY);

    const daysTrained = daysTrainedStat(parseRows(rows), ISO).total;
    const kcal = buildNutritionData(generateSampleNutrition(rows, TODAY), null, (day) => day).averages?.kcal;
    const weight = bodyWeightStat(readingsFromInBody(generateSampleBodyComp(rows, TODAY)), 0, ISO)?.latestLb;
    expect(kcal).toBeDefined();
    expect(weight).toBeDefined();

    expect(String(daysTrained)).toBe(figures.Training!.value);
    expect(Math.round(kcal!).toLocaleString("en-US")).toBe(figures.Food!.value);
    expect(weight!.toFixed(1)).toBe(figures.Body!.value);
  });

  it("uses the units the app prints", () => {
    const figures = figuresInScript();
    expect([figures.Training!.unit, figures.Food!.unit, figures.Body!.unit]).toEqual(["days", "kcal", "lb"]);
  });
});
