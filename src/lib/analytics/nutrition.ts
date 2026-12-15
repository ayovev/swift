/**
 * Which logged nutrition days count, and the shape check for a list that arrives by sync or backup.
 *
 * A food diary is incomplete in two ways that would distort an average (`docs/nutrition.md`): a day with one meal
 * entered, and a day far beyond anything plausible (on the export measured, the first days of the log, at several
 * times a normal day). Both are judged against the athlete's own median logged day, never a fixed number of calories,
 * and both are *left out and listed*, never dropped silently: every view states how many days a number rests on.
 * An unlogged day is not a day at all here; it is never read as zero.
 *
 * The rules run when the data is read, so the thresholds (`NUTRITION_*` in `insightConfig.ts`) can change without a
 * new upload. Nothing here relates intake to training or body weight.
 */
import type { NutritionDay } from "@/types/nutrition";
import { NUTRITION_IMPLAUSIBLE_DAY_MULTIPLE, NUTRITION_PARTIAL_DAY_SHARE, NUTRITION_THIN_BUCKET_DAYS } from "./insightConfig";
import { isIsoDay } from "./scanParsing";

export type NutritionDayStatus = "counted" | "partial" | "implausible";

export interface JudgedNutritionDay extends NutritionDay {
  status: NutritionDayStatus;
}

export interface JudgedNutrition {
  days: JudgedNutritionDay[];
  /** The median of every logged day's calories, the yardstick both rules use; null when there are no days. */
  medianKcal: number | null;
  counted: number;
  partial: number;
  implausible: number;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Marks each day counted, partly logged or implausible. Days keep their order. */
export function judgeNutritionDays(days: readonly NutritionDay[]): JudgedNutrition {
  const medianKcal = median(days.map((d) => d.kcal));
  const judged = days.map((d): JudgedNutritionDay => {
    let status: NutritionDayStatus = "counted";
    if (medianKcal !== null && medianKcal > 0) {
      if (d.kcal < medianKcal * NUTRITION_PARTIAL_DAY_SHARE) status = "partial";
      else if (d.kcal > medianKcal * NUTRITION_IMPLAUSIBLE_DAY_MULTIPLE) status = "implausible";
    }
    return { ...d, status };
  });
  const count = (s: NutritionDayStatus) => judged.filter((d) => d.status === s).length;
  return { days: judged, medianKcal, counted: count("counted"), partial: count("partial"), implausible: count("implausible") };
}

export type NutritionListResult = { status: "ok"; days: NutritionDay[] } | { status: "invalid"; reason: string };

const AMOUNTS = ["kcal", "proteinG", "carbsG", "fatG"] as const;

/**
 * Shape check for a list from sync or backup: the first bad day rejects the whole list, naming it, and nothing is
 * repaired. Only the five known fields are kept, so a tampered payload cannot smuggle a note or a meal name into
 * storage. Like the weigh-in check, it does not compare dates to today: another device's clock must not make a good
 * list unreadable.
 */
export function validateNutritionList(list: unknown): NutritionListResult {
  if (!Array.isArray(list)) return { status: "invalid", reason: "The nutrition log isn't a list." };
  if (list.length === 0) return { status: "invalid", reason: "The nutrition log is empty." };
  const out: NutritionDay[] = [];
  const seen = new Set<string>();
  for (const [i, raw] of list.entries()) {
    const n = i + 1;
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) return { status: "invalid", reason: `Day ${n} of the nutrition log isn't an object.` };
    const d = raw as Partial<Record<keyof NutritionDay, unknown>>;
    if (!isIsoDay(d.date)) return { status: "invalid", reason: `Day ${n} of the nutrition log has no valid date (YYYY-MM-DD).` };
    if (seen.has(d.date)) return { status: "invalid", reason: `Day ${n} of the nutrition log repeats an earlier date.` };
    for (const key of AMOUNTS) {
      const v = d[key];
      if (typeof v !== "number" || !Number.isFinite(v) || v < 0) {
        return { status: "invalid", reason: `Day ${n} of the nutrition log has an amount that isn't a number of zero or more.` };
      }
    }
    seen.add(d.date);
    out.push({ date: d.date, kcal: d.kcal as number, proteinG: d.proteinG as number, carbsG: d.carbsG as number, fatG: d.fatG as number });
  }
  out.sort((a, b) => (a.date < b.date ? -1 : 1));
  return { status: "ok", days: out };
}

// ── The Nutrition view's numbers ─────────────────────────────────────────

export interface NutritionAverages {
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

interface NutritionBucket {
  bucket: string;
  /** Every day logged in the bucket, counted or not. */
  loggedDays: number;
  countedDays: number;
  /** Per counted day; null when the bucket has no counted day (a gap, never a zero). */
  averages: NutritionAverages | null;
}

export interface NutritionData {
  /** Logged days inside the range, judged against the athlete's whole history. */
  days: JudgedNutritionDay[];
  medianKcal: number | null;
  logged: number;
  counted: number;
  partial: number;
  implausible: number;
  /** Per counted day across the range; null with no counted day. */
  averages: NutritionAverages | null;
  buckets: NutritionBucket[];
  /** Newest logged day in the range, YYYY-MM-DD. */
  lastLogged: string | null;
}

function average(days: readonly NutritionDay[]): NutritionAverages | null {
  if (days.length === 0) return null;
  const sum = (k: keyof NutritionAverages) => days.reduce((s, d) => s + d[k], 0) / days.length;
  return { kcal: sum("kcal"), proteinG: sum("proteinG"), carbsG: sum("carbsG"), fatG: sum("fatG") };
}

/**
 * What the Nutrition view shows for a date range and grouping. Days are judged against the athlete's **whole** history,
 * not the range, so a day's status never changes with the range picked; only then is the range applied. Averages are per
 * counted day: a left-out day is listed, and an unlogged day is not a day at all. `bucketOf` is the app's own bucket
 * key (`granularity.ts`), passed in so this stays free of dates and clocks.
 */
export function buildNutritionData(
  all: readonly NutritionDay[],
  range: { start: string; end: string } | null,
  bucketOf: (isoDay: string) => string
): NutritionData {
  const judged = judgeNutritionDays(all);
  const days = range ? judged.days.filter((d) => d.date >= range.start && d.date <= range.end) : judged.days;
  const counted = days.filter((d) => d.status === "counted");

  const byBucket = new Map<string, JudgedNutritionDay[]>();
  for (const d of days) {
    const key = bucketOf(d.date);
    const list = byBucket.get(key);
    if (list) list.push(d);
    else byBucket.set(key, [d]);
  }
  const buckets = [...byBucket.keys()].sort().map((bucket): NutritionBucket => {
    const inBucket = byBucket.get(bucket)!;
    const countedIn = inBucket.filter((d) => d.status === "counted");
    return { bucket, loggedDays: inBucket.length, countedDays: countedIn.length, averages: average(countedIn) };
  });

  return {
    days,
    medianKcal: judged.medianKcal,
    logged: days.length,
    counted: counted.length,
    partial: days.filter((d) => d.status === "partial").length,
    implausible: days.filter((d) => d.status === "implausible").length,
    averages: average(counted),
    buckets,
    lastLogged: days.length > 0 ? days.reduce((m, d) => (d.date > m ? d.date : m), days[0]!.date) : null,
  };
}

/**
 * Whether a bucket's average rests on too few counted days to join a chart's line (`NUTRITION_THIN_BUCKET_DAYS`). The bar is
 * never more than the days the bucket can hold: `bounds` is the bucket's first and last day and `coverage` the days the chart
 * covers, so a daily bucket (one day) is never thin, and neither is a last week the range ends two days into when both days
 * count. Days are YYYY-MM-DD, so this stays free of a clock.
 */
export function thinNutritionBucket(
  countedDays: number,
  bounds: { start: string; end: string },
  coverage?: { start: string; end: string } | null
): boolean {
  const start = coverage && coverage.start > bounds.start ? coverage.start : bounds.start;
  const end = coverage && coverage.end < bounds.end ? coverage.end : bounds.end;
  const span = Math.max(1, Math.round((Date.parse(`${end}T00:00:00Z`) - Date.parse(`${start}T00:00:00Z`)) / 86_400_000) + 1);
  return countedDays < Math.min(NUTRITION_THIN_BUCKET_DAYS, span);
}
