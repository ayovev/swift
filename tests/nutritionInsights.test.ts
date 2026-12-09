import { describe, expect, it } from "vitest";
import {
  buildIntakeWeight,
  buildProtein,
  gPerLbText,
  nutritionPeriod,
  periodBuckets,
} from "@/lib/analytics/insights/nutritionInsights";
import { NUTRITION_INSIGHT_WEEKLY_MAX_DAYS } from "@/lib/analytics/insightConfig";
import type { BodyReading } from "@/lib/analytics/insights/bodyContext";
import type { NutritionDay } from "@/types/nutrition";

const day = (date: string, kcal: number, proteinG = 180): NutritionDay => ({ date, kcal, proteinG, carbsG: kcal / 10, fatG: kcal / 36 });
const reading = (date: string, weightLb: number): BodyReading => ({ date, weightLb });

describe("nutritionPeriod", () => {
  const days = [day("2025-01-10", 2500), day("2025-06-01", 2500)];

  it("pins the weekly cut-off: changing it is a decision", () => {
    expect(NUTRITION_INSIGHT_WEEKLY_MAX_DAYS).toBe(92);
  });

  it("starts all time at the log's first day", () => {
    expect(nutritionPeriod(days, null, "2025-06-30")).toEqual({ start: "2025-01-10", end: "2025-06-30", grouping: "monthly" });
  });

  it("groups three months or less by week and anything longer by month", () => {
    expect(nutritionPeriod(days, "2025-04-01", "2025-07-01")?.grouping).toBe("weekly"); // 92 days
    expect(nutritionPeriod(days, "2025-03-31", "2025-07-01")?.grouping).toBe("monthly"); // 93 days
  });

  it("is null only for an empty log, and keeps a period the log does not reach", () => {
    expect(nutritionPeriod([], null, "2025-06-30")).toBeNull();
    expect(nutritionPeriod(days, "2026-01-01", "2026-02-01")).toEqual({ start: "2026-01-01", end: "2026-02-01", grouping: "weekly" });
  });

  it("lists every bucket the period touches, so two charts share one axis", () => {
    expect(periodBuckets({ start: "2025-01-15", end: "2025-04-02", grouping: "monthly" })).toEqual(["2025-01", "2025-02", "2025-03", "2025-04"]);
    // Weeks start on Sunday, as everywhere else in the app.
    expect(periodBuckets({ start: "2025-01-01", end: "2025-01-14", grouping: "weekly" })).toEqual(["2024-12-29", "2025-01-05", "2025-01-12"]);
  });
});

describe("buildProtein", () => {
  const period = { start: "2025-01-01", end: "2025-02-28", grouping: "monthly" as const };

  it("needs a body weight, as Relative strength does", () => {
    expect(buildProtein([day("2025-01-02", 2500)], [], period)).toEqual({ status: "no-readings" });
  });

  it("divides each counted day's protein by body weight that day, and averages per day", () => {
    const days = [day("2025-01-02", 2500, 200), day("2025-01-03", 2600, 160), day("2025-02-10", 2550, 180)];
    const data = buildProtein(days, [reading("2025-01-02", 200), reading("2025-02-10", 180)], period);
    if (data.status !== "ok") throw new Error("expected ok");
    expect(data.days.map((d) => [d.date, d.weightSource])).toEqual([
      ["2025-01-02", "exact"],
      ["2025-01-03", "interpolated"],
      ["2025-02-10", "exact"],
    ]);
    expect(data.days[0]!.gPerLb).toBe(1);
    expect(data.days[2]!.gPerLb).toBe(1);
    expect(data.buckets.map((b) => b.countedDays)).toEqual([2, 1]);
    expect(data.buckets[1]!.gPerLb).toBe(1);
    expect(gPerLbText(data.gPerLb!)).toBe("0.93 g/lb");
  });

  it("leaves out a partly logged day and an implausible one, and counts them", () => {
    const days = [day("2025-01-02", 9000, 900), day("2025-01-03", 2500), day("2025-01-04", 2600), day("2025-01-05", 2400), day("2025-01-06", 700, 20)];
    const data = buildProtein(days, [reading("2025-01-03", 180)], period);
    if (data.status !== "ok") throw new Error("expected ok");
    expect(data.days.map((d) => d.date)).toEqual(["2025-01-03", "2025-01-04", "2025-01-05"]);
    expect([data.loggedDays, data.leftOutDays]).toEqual([5, 2]);
  });

  it("judges days against the whole history, not the period", () => {
    // In the period alone the median would be 1,000 and the day would count; against the whole log it is partly logged.
    const days = [day("2024-12-01", 2500), day("2024-12-02", 2500), day("2024-12-03", 2500), day("2025-01-02", 1000)];
    const data = buildProtein(days, [reading("2025-01-02", 180)], period);
    if (data.status !== "ok") throw new Error("expected ok");
    expect(data.days).toEqual([]);
    expect(data.leftOutDays).toBe(1);
  });

  it("keeps a day whose weight is from a reading far away, and marks it approximate", () => {
    const data = buildProtein([day("2025-02-20", 2500, 180)], [reading("2024-06-01", 180)], period);
    if (data.status !== "ok") throw new Error("expected ok");
    expect(data.days[0]).toMatchObject({ weightSource: "distant", approximate: true, gPerLb: 1 });
    expect(data.approximateDays).toBe(1);
    expect(data.buckets[1]!.approximateDays).toBe(1);
  });

  it("keeps a bucket with no counted day, empty, so the axis stays whole", () => {
    const data = buildProtein([day("2025-02-20", 2500)], [reading("2025-02-20", 180)], period);
    if (data.status !== "ok") throw new Error("expected ok");
    expect(data.buckets.map((b) => [b.bucket, b.countedDays, b.gPerLb])).toEqual([
      ["2025-01", 0, null],
      ["2025-02", 1, 1],
    ]);
  });
});

describe("buildIntakeWeight", () => {
  const period = { start: "2025-01-01", end: "2025-03-31", grouping: "monthly" as const };
  const days = [day("2025-01-05", 2400), day("2025-01-06", 2600), day("2025-02-05", 2800), day("2025-03-05", 9000)];

  it("puts average intake and the weight readings on the same periods, and relates them in nothing", () => {
    const readings = [reading("2024-12-20", 190), reading("2025-01-02", 188), reading("2025-01-30", 184), reading("2025-02-15", 185)];
    const data = buildIntakeWeight(days, readings, 2, period);
    expect(data.buckets.map((b) => b.bucket)).toEqual(["2025-01", "2025-02", "2025-03"]);
    expect(data.buckets.map((b) => b.intake?.kcal ?? null)).toEqual([2500, 2800, null]);
    expect(data.buckets.map((b) => b.readings)).toEqual([2, 1, 0]);
    expect(data.buckets[0]).toMatchObject({ firstLb: 188, lastLb: 184, change: { kind: "change", lb: -4 } });
    // One reading is not a change.
    expect(data.buckets[1]!.change).toBeNull();
    expect(data.buckets[1]!.meanWeightLb).toBe(185);
    // The reading before the period is not in it.
    expect(data.readings.map((r) => r.date)).toEqual(["2025-01-02", "2025-01-30", "2025-02-15"]);
    expect(data.change).toEqual({ kind: "change", lb: -3 });
    expect(Object.keys(data).sort()).toEqual(["bandLb", "buckets", "change", "countedDays", "intake", "leftOutDays", "loggedDays", "period", "readings"]);
  });

  it("says within normal variation when the change is no bigger than the band", () => {
    const data = buildIntakeWeight(days, [reading("2025-01-02", 188), reading("2025-01-30", 186)], 3, period);
    expect(data.buckets[0]!.change).toEqual({ kind: "within" });
    expect(data.change).toEqual({ kind: "within" });
  });

  it("counts the days behind the intake, and leaves the implausible one out", () => {
    const data = buildIntakeWeight(days, [], 3, period);
    expect([data.loggedDays, data.countedDays, data.leftOutDays]).toEqual([4, 3, 1]);
    expect(data.buckets[2]).toMatchObject({ loggedDays: 1, countedDays: 0, intake: null });
    expect(data.change).toBeNull();
  });
});
