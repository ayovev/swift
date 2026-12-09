/**
 * The two Insights views over the nutrition log (docs/nutrition.md, step 3): **Protein**, grams per pound of body weight per counted day,
 * and **Intake and weight**, average intake per period beside the change in body weight over the same periods.
 *
 * **Beside, not because.** Nothing here relates intake to weight: there is no surplus, deficit, expenditure or sentence joining the two.
 * They share periods and nothing else. A diary is incomplete and its gaps are not random, so the honest claim is what was logged and
 * what the scale said, on the same calendar.
 *
 * **Which days count is the Nutrition section's rule** (`judgeNutritionDays`, against the whole history): a partly logged or implausible
 * day is left out of every number here too, and the count of days behind each number travels with it.
 *
 * **Body weight for a day is Relative strength's ladder** (`bodyWeightAt`: that day, a line between the readings either side, the nearest
 * within a window, else the nearest at any distance, flagged). A day whose weight comes from a reading far away is counted and marked
 * approximate, never dropped, as a lift is on Relative strength. Only with no readings at all is there no ratio.
 *
 * **Weight change is the noise band's rule**: first reading in a period to its last, "within normal variation" when no bigger than the
 * band (`weightChange`, as Overview and the Body and training report say it). It reads readings only; it never interpolates a weight for a
 * period's edges, which would invent a change from two scans months apart.
 *
 * Pure: the period's dates are passed in, and nothing reads the clock.
 */
import dayjs from "dayjs";
import type { NutritionDay } from "@/types/nutrition";
import { bucketKey, type Granularity } from "../granularity";
import { NUTRITION_INSIGHT_WEEKLY_MAX_DAYS } from "../insightConfig";
import { judgeNutritionDays, type JudgedNutritionDay, type NutritionAverages } from "../nutrition";
import { weightChange, type WeightChange } from "../overview";
import type { BodyReading } from "./bodyContext";
import { bodyWeightAt, type WeightSource } from "./relativeStrength";

export type InsightGrouping = Extract<Granularity, "weekly" | "monthly">;

/** A concrete period, both ends YYYY-MM-DD and inclusive. */
export interface NutritionPeriod {
  start: string;
  end: string;
  grouping: InsightGrouping;
}

/**
 * The period a view covers: the chosen one, or for all time (`start` null) the log's first day to `end`. A period that holds no logged
 * day at all still returns, so the view can say the log does not reach it. Null only for an empty log.
 */
export function nutritionPeriod(days: readonly NutritionDay[], start: string | null, end: string): NutritionPeriod | null {
  if (days.length === 0) return null;
  const first = days.reduce((m, d) => (d.date < m ? d.date : m), days[0]!.date);
  const from = start ?? first;
  const span = dayjs(end).diff(dayjs(from), "day") + 1;
  return { start: from, end, grouping: span <= NUTRITION_INSIGHT_WEEKLY_MAX_DAYS ? "weekly" : "monthly" };
}

/** Every bucket the period touches, in order, so charts of intake and weight share one axis even where one side has nothing. */
export function periodBuckets(period: NutritionPeriod): string[] {
  const keys: string[] = [];
  let d = dayjs(period.start);
  const end = dayjs(period.end);
  while (!d.isAfter(end, "day")) {
    const k = bucketKey(d, period.grouping);
    if (keys.at(-1) !== k) keys.push(k);
    d = d.add(1, "day");
  }
  return keys;
}

const inPeriod = (date: string, p: NutritionPeriod) => date >= p.start && date <= p.end;

function judgedIn(all: readonly NutritionDay[], period: NutritionPeriod): JudgedNutritionDay[] {
  return judgeNutritionDays(all).days.filter((d) => inPeriod(d.date, period));
}

function average(days: readonly NutritionDay[]): NutritionAverages | null {
  if (days.length === 0) return null;
  const sum = (k: keyof NutritionAverages) => days.reduce((s, d) => s + d[k], 0) / days.length;
  return { kcal: sum("kcal"), proteinG: sum("proteinG"), carbsG: sum("carbsG"), fatG: sum("fatG") };
}

const mean = (xs: readonly number[]): number | null => (xs.length === 0 ? null : xs.reduce((s, x) => s + x, 0) / xs.length);

// ── Protein ──────────────────────────────────────────────────────────────

export interface ProteinDay {
  date: string;
  proteinG: number;
  weightLb: number;
  weightSource: WeightSource;
  weightGapDays: number;
  gPerLb: number;
  /** The body weight came from a reading far from this day (the ladder's last rung). */
  approximate: boolean;
}

export interface ProteinBucket {
  bucket: string;
  countedDays: number;
  /** Mean over the bucket's counted days; null with none. */
  gPerLb: number | null;
  proteinG: number | null;
  approximateDays: number;
}

export type ProteinData =
  | { status: "no-readings" }
  | {
      status: "ok";
      period: NutritionPeriod;
      days: ProteinDay[];
      buckets: ProteinBucket[];
      /** Means over every counted day in the period; null with none. */
      gPerLb: number | null;
      proteinG: number | null;
      weightLb: number | null;
      loggedDays: number;
      leftOutDays: number;
      approximateDays: number;
    };

export function buildProtein(all: readonly NutritionDay[], readings: readonly BodyReading[], period: NutritionPeriod): ProteinData {
  if (!readings.some((r) => Number.isFinite(r.weightLb))) return { status: "no-readings" };
  const judged = judgedIn(all, period);
  const days: ProteinDay[] = [];
  for (const d of judged) {
    if (d.status !== "counted") continue;
    const w = bodyWeightAt(d.date, readings);
    if (!w) continue;
    days.push({
      date: d.date,
      proteinG: d.proteinG,
      weightLb: w.weightLb,
      weightSource: w.source,
      weightGapDays: w.gapDays,
      gPerLb: d.proteinG / w.weightLb,
      approximate: w.source === "distant",
    });
  }
  const byBucket = new Map<string, ProteinDay[]>();
  for (const d of days) {
    const k = bucketKey(dayjs(d.date), period.grouping);
    const list = byBucket.get(k);
    if (list) list.push(d);
    else byBucket.set(k, [d]);
  }
  const buckets = periodBuckets(period).map((bucket): ProteinBucket => {
    const list = byBucket.get(bucket) ?? [];
    return {
      bucket,
      countedDays: list.length,
      gPerLb: mean(list.map((d) => d.gPerLb)),
      proteinG: mean(list.map((d) => d.proteinG)),
      approximateDays: list.filter((d) => d.approximate).length,
    };
  });
  return {
    status: "ok",
    period,
    days,
    buckets,
    gPerLb: mean(days.map((d) => d.gPerLb)),
    proteinG: mean(days.map((d) => d.proteinG)),
    weightLb: mean(days.map((d) => d.weightLb)),
    loggedDays: judged.length,
    leftOutDays: judged.filter((d) => d.status !== "counted").length,
    approximateDays: days.filter((d) => d.approximate).length,
  };
}

/** "0.84 g/lb": two decimals, which is the precision a gram-per-pound figure is quoted at. */
export const gPerLbText = (x: number): string => `${x.toFixed(2)} g/lb`;

// ── Intake and weight ────────────────────────────────────────────────────

export interface IntakeWeightBucket {
  bucket: string;
  loggedDays: number;
  countedDays: number;
  /** Per counted day; null with none. */
  intake: NutritionAverages | null;
  /** Body-weight readings dated inside the bucket. */
  readings: number;
  /** Mean of those readings, for the chart; null with none. */
  meanWeightLb: number | null;
  /** First reading in the bucket to its last; null with fewer than two. */
  firstLb: number | null;
  lastLb: number | null;
  change: WeightChange | null;
}

export interface IntakeWeightData {
  period: NutritionPeriod;
  buckets: IntakeWeightBucket[];
  intake: NutritionAverages | null;
  loggedDays: number;
  countedDays: number;
  leftOutDays: number;
  /** Readings in the period, oldest first. */
  readings: BodyReading[];
  /** First reading in the period to its last; null with fewer than two. */
  change: WeightChange | null;
  bandLb: number;
}

function readingChange(list: readonly BodyReading[], bandLb: number): Pick<IntakeWeightBucket, "firstLb" | "lastLb" | "change"> {
  const first = list[0];
  const last = list.at(-1);
  if (!first || !last || list.length < 2) return { firstLb: null, lastLb: null, change: null };
  return { firstLb: first.weightLb, lastLb: last.weightLb, change: weightChange(first.weightLb, last.weightLb, bandLb) };
}

/** `readings` is the pooled series, oldest first; `bandLb` the noise band measured from the whole of it. */
export function buildIntakeWeight(
  all: readonly NutritionDay[],
  readings: readonly BodyReading[],
  bandLb: number,
  period: NutritionPeriod
): IntakeWeightData {
  const judged = judgedIn(all, period);
  const counted = judged.filter((d) => d.status === "counted");
  const inside = readings.filter((r) => Number.isFinite(r.weightLb) && inPeriod(r.date, period));
  const key = (date: string) => bucketKey(dayjs(date), period.grouping);

  const buckets = periodBuckets(period).map((bucket): IntakeWeightBucket => {
    const logged = judged.filter((d) => key(d.date) === bucket);
    const countedIn = logged.filter((d) => d.status === "counted");
    const rs = inside.filter((r) => key(r.date) === bucket);
    return {
      bucket,
      loggedDays: logged.length,
      countedDays: countedIn.length,
      intake: average(countedIn),
      readings: rs.length,
      meanWeightLb: mean(rs.map((r) => r.weightLb)),
      ...readingChange(rs, bandLb),
    };
  });

  return {
    period,
    buckets,
    intake: average(counted),
    loggedDays: judged.length,
    countedDays: counted.length,
    leftOutDays: judged.length - counted.length,
    readings: inside,
    change: readingChange(inside, bandLb).change,
    bandLb,
  };
}
