import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { judgeNutritionDays, validateNutritionList } from "@/lib/analytics/nutrition";
import { looksLikeKilojoules } from "@/lib/csv/parseNutritionCsv";
import { generateSampleNutrition } from "@/lib/sample/generateSampleNutrition";
import { workoutRow } from "./fixtures/rows";

const TODAY = dayjs("2026-12-09");
const rows = [workoutRow({ date: "01/06/2025", title: "Fran" }), workoutRow({ date: "11/30/2026", title: "Grace" })];
const days = generateSampleNutrition(rows, TODAY);

describe("generateSampleNutrition", () => {
  it("is a valid nutrition log, ascending, ending no later than today", () => {
    const result = validateNutritionList(days);
    expect(result.status).toBe("ok");
    if (result.status === "ok") expect(result.days).toEqual(days);
    expect(days.at(-1)!.date <= "2026-12-09").toBe(true);
    expect(days[0]!.date > "2025-01-06").toBe(true);
  });

  it("is the same on a reload: deterministic per date", () => {
    expect(generateSampleNutrition(rows, TODAY)).toEqual(days);
    // A later day only adds days; the ones already placed don't move.
    expect(generateSampleNutrition(rows, TODAY.add(10, "day")).slice(0, days.length)).toEqual(days);
  });

  it("has gaps: well short of every day in its span", () => {
    const span = dayjs(days.at(-1)!.date).diff(days[0]!.date, "day") + 1;
    expect(days.length / span).toBeGreaterThan(0.35);
    expect(days.length / span).toBeLessThan(0.75);
  });

  it("logs weekends less often than weekdays", () => {
    const perDay = new Array<number>(7).fill(0);
    for (const d of days) perDay[dayjs(d.date).day()]! += 1;
    const weekend = (perDay[0]! + perDay[6]!) / 2;
    const weekday = (perDay[1]! + perDay[2]! + perDay[3]! + perDay[4]! + perDay[5]!) / 5;
    expect(weekend).toBeLessThan(weekday * 0.8);
  });

  it("gives the day rules what a real diary gave them: an implausible start and a few partly logged days", () => {
    const judged = judgeNutritionDays(days);
    expect(judged.days.slice(0, 3).map((d) => d.status)).toEqual(["implausible", "implausible", "implausible"]);
    expect(judged.implausible).toBe(3);
    expect(judged.partial).toBeGreaterThan(0);
    expect(judged.partial).toBeLessThan(days.length * 0.06);
  });

  it("reads as kilocalories: calories agree with the macros", () => {
    expect(looksLikeKilojoules(days)).toBe(false);
    for (const d of days) {
      const fromMacros = 4 * d.proteinG + 4 * d.carbsG + 9 * d.fatG;
      expect(Math.abs(d.kcal / fromMacros - 1)).toBeLessThan(0.05);
    }
  });

  it("has nothing to anchor to without a dated workout", () => {
    expect(generateSampleNutrition([], TODAY)).toEqual([]);
  });
});
