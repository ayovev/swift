import { describe, expect, it } from "vitest";
import { buildNutritionData, judgeNutritionDays, thinNutritionBucket, validateNutritionList } from "@/lib/analytics/nutrition";
import { NUTRITION_IMPLAUSIBLE_DAY_MULTIPLE, NUTRITION_PARTIAL_DAY_SHARE, NUTRITION_THIN_BUCKET_DAYS } from "@/lib/analytics/insightConfig";
import type { NutritionDay } from "@/types/nutrition";

const day = (date: string, kcal: number): NutritionDay => ({ date, kcal, proteinG: kcal / 16, carbsG: kcal / 10, fatG: kcal / 36 });

describe("judgeNutritionDays", () => {
  it("pins the two thresholds, measured on one real export: changing either is a decision", () => {
    expect(NUTRITION_PARTIAL_DAY_SHARE).toBe(0.5);
    expect(NUTRITION_IMPLAUSIBLE_DAY_MULTIPLE).toBe(2);
  });

  it("leaves out a partly logged day and an implausible one, against the athlete's own median, and lists them", () => {
    // Median 2,600: under 1,300 is partly logged, over 5,200 implausible.
    const days = [day("2025-01-01", 16000), day("2025-01-02", 2500), day("2025-01-03", 2600), day("2025-01-04", 2700), day("2025-01-05", 600)];
    const judged = judgeNutritionDays(days);
    expect(judged.medianKcal).toBe(2600);
    expect(judged.days.map((d) => d.status)).toEqual(["implausible", "counted", "counted", "counted", "partial"]);
    expect([judged.counted, judged.partial, judged.implausible]).toEqual([3, 1, 1]);
    // Every day is still there, in order: left out is not dropped.
    expect(judged.days.map((d) => d.date)).toEqual(days.map((d) => d.date));
  });

  it("is relative to the athlete, not a fixed number of calories", () => {
    const small = judgeNutritionDays([day("2025-01-01", 1500), day("2025-01-02", 1600), day("2025-01-03", 1700)]);
    const large = judgeNutritionDays([day("2025-01-01", 3500), day("2025-01-02", 3600), day("2025-01-03", 3700)]);
    expect(small.counted).toBe(3);
    expect(large.counted).toBe(3);
  });

  it("keeps the edges: exactly half the median and exactly the multiple both count", () => {
    const judged = judgeNutritionDays([day("2025-01-01", 1000), day("2025-01-02", 2000), day("2025-01-03", 4000)]);
    expect(judged.days.map((d) => d.status)).toEqual(["counted", "counted", "counted"]);
  });

  it("has nothing to judge with no days", () => {
    expect(judgeNutritionDays([])).toEqual({ days: [], medianKcal: null, counted: 0, partial: 0, implausible: 0 });
  });
});

describe("validateNutritionList", () => {
  const good = [day("2025-01-02", 2500), day("2025-01-01", 2400)];

  it("accepts a good list, sorted ascending, keeping only the five fields", () => {
    const result = validateNutritionList([...good.map((d) => ({ ...d, meal: "Lunch", note: "x" }))]);
    expect(result.status).toBe("ok");
    if (result.status !== "ok") return;
    expect(result.days.map((d) => d.date)).toEqual(["2025-01-01", "2025-01-02"]);
    expect(Object.keys(result.days[0]!).sort()).toEqual(["carbsG", "date", "fatG", "kcal", "proteinG"]);
  });

  it.each([
    ["not a list", { days: good }, /isn't a list/],
    ["empty", [], /is empty/],
    ["a day that isn't an object", [good[0], "2025-01-03"], /Day 2 .* isn't an object/],
    ["a bad date", [{ ...good[0]!, date: "01/01/2025" }], /Day 1 .* no valid date/],
    ["a repeated date", [good[0], good[0]], /Day 2 .* repeats/],
    ["an amount that is text", [{ ...good[0]!, kcal: "2500" }], /Day 1 .* amount/],
    ["a negative amount", [{ ...good[0]!, fatG: -1 }], /Day 1 .* amount/],
    ["a missing amount", [{ date: "2025-01-01", kcal: 2000, proteinG: 100, carbsG: 200 }], /Day 1 .* amount/],
  ])("rejects the whole list for %s, naming the day", (_label, raw, reason) => {
    const result = validateNutritionList(raw);
    expect(result.status).toBe("invalid");
    if (result.status === "invalid") expect(result.reason).toMatch(reason);
  });
});

describe("buildNutritionData", () => {
  const month = (iso: string) => iso.slice(0, 7);
  // Median 2,550 over the whole history: 600 is partly logged, 9,000 implausible.
  const all = [
    day("2025-01-01", 9000),
    day("2025-01-02", 2400),
    day("2025-01-03", 2600),
    day("2025-02-01", 2500),
    day("2025-02-02", 600),
    day("2025-03-01", 2700),
  ];

  it("averages per counted day only, and counts what was left out", () => {
    const data = buildNutritionData(all, null, month);
    expect([data.logged, data.counted, data.partial, data.implausible]).toEqual([6, 4, 1, 1]);
    expect(data.averages!.kcal).toBe((2400 + 2600 + 2500 + 2700) / 4);
    expect(data.lastLogged).toBe("2025-03-01");
  });

  it("gives each bucket its logged and counted days, and a gap, not a zero, when none counted", () => {
    const data = buildNutritionData([...all, day("2025-04-01", 500)], null, month);
    expect(data.buckets.map((b) => [b.bucket, b.loggedDays, b.countedDays])).toEqual([
      ["2025-01", 3, 2],
      ["2025-02", 2, 1],
      ["2025-03", 1, 1],
      ["2025-04", 1, 0],
    ]);
    expect(data.buckets[0]!.averages!.kcal).toBe(2500);
    expect(data.buckets[3]!.averages).toBeNull();
  });

  it("judges against the whole history, so a day's status does not change with the range", () => {
    const whole = buildNutritionData(all, null, month);
    const feb = buildNutritionData(all, { start: "2025-02-01", end: "2025-02-28" }, month);
    expect(feb.days.map((d) => [d.date, d.status])).toEqual([
      ["2025-02-01", "counted"],
      ["2025-02-02", "partial"],
    ]);
    expect(feb.medianKcal).toBe(whole.medianKcal);
    expect(feb.buckets.map((b) => b.bucket)).toEqual(["2025-02"]);
  });

  it("has nothing to average in a range with no logged day", () => {
    const data = buildNutritionData(all, { start: "2026-01-01", end: "2026-12-31" }, month);
    expect(data).toMatchObject({ logged: 0, counted: 0, averages: null, buckets: [], lastLogged: null });
  });
});

describe("thinNutritionBucket", () => {
  const march = { start: "2025-03-01", end: "2025-03-31" };
  const week = { start: "2025-03-03", end: "2025-03-09" };

  it("is three counted days, a judgment pinned on purpose", () => {
    expect(NUTRITION_THIN_BUCKET_DAYS).toBe(3);
  });

  it("marks a week or month resting on fewer than three counted days", () => {
    expect(thinNutritionBucket(2, march)).toBe(true);
    expect(thinNutritionBucket(3, march)).toBe(false);
    expect(thinNutritionBucket(1, week)).toBe(true);
    expect(thinNutritionBucket(7, week)).toBe(false);
  });

  it("never asks for more days than the bucket holds, so a day is never thin", () => {
    expect(thinNutritionBucket(1, { start: "2025-03-04", end: "2025-03-04" })).toBe(false);
  });

  it("asks only for the days the chosen range leaves in a bucket it cuts", () => {
    // The range ends two days into the week: two counted days are all it can hold.
    expect(thinNutritionBucket(2, week, { start: "2025-01-01", end: "2025-03-04" })).toBe(false);
    expect(thinNutritionBucket(1, week, { start: "2025-01-01", end: "2025-03-04" })).toBe(true);
    // A range starting on the month's 30th leaves two days of March.
    expect(thinNutritionBucket(2, march, { start: "2025-03-30", end: "2025-06-30" })).toBe(false);
    // A range that holds the whole bucket changes nothing.
    expect(thinNutritionBucket(2, march, { start: "2025-01-01", end: "2025-12-31" })).toBe(true);
  });
});
