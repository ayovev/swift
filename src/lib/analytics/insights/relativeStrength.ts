/**
 * Relative strength: a lift's heaviest logged load over body weight on the day it was lifted.
 *
 * The lift side is a logged fact, never an estimate: the heaviest `logged.load` of any RX entry for the lift (a heavier set, or on a tie
 * more reps, then the more recent). It is the load the athlete wrote down, at whatever rep count, and the reps travel with it. Nothing here
 * reads `ProgressSession.value`, which is the estimated 1RM.
 *
 * **A missing weigh-in never disqualifies a lift.** Which set is the best is decided by load alone; body weight only supplies the
 * denominator, and it comes from a ladder whose rung is always carried with the point (`weightSource`), so the words and the chart can
 * say how the body weight was found:
 *   exact          a reading on that day;
 *   interpolated   a straight line between the readings either side, no further apart than `PV_BODY_INTERPOLATION_GAP_DAYS`;
 *   nearby         the nearest reading, within `PV_BODY_NEAREST_READING_DAYS`;
 *   distant        the nearest reading at any distance, flagged with its gap in days. Approximate, and drawn that way.
 * With no readings at all there is no ratio (`status: "no-readings"`). Never extrapolated by trend.
 *
 * **What moved the ratio.** ratio = load / body weight, so between two points ln(ratio2 / ratio1) = ln(load2 / load1) - ln(weight2 / weight1)
 * exactly (`decomposeChange`). That is arithmetic, not a cause: the words say what each side did, and never why. Like the body-context lines,
 * nothing here changes a verdict, a count or a label.
 */
import { RS_SHARE_HALF, RS_SHARE_MOST, PV_BODY_INTERPOLATION_GAP_DAYS } from "../insightConfig";
import { valueAt, type BodyReading } from "./bodyContext";
import type { ProgressSubject } from "./sessions";
import { dayNumber, roundHalfAway } from "./verdict";

export type WeightSource = "exact" | "interpolated" | "nearby" | "distant";

export interface BodyWeightAt {
  weightLb: number;
  source: WeightSource;
  /** Days from the date to the nearest reading (0 for an exact reading, the gap to the closer side for an interpolated one). */
  gapDays: number;
}

/** Body weight for a date by the ladder above, or null only when there is no reading with a weight. */
export function bodyWeightAt(date: string, readings: readonly BodyReading[]): BodyWeightAt | null {
  const series = readings.filter((r) => Number.isFinite(r.weightLb));
  if (series.length === 0) return null;
  const d = dayNumber(date);
  let nearest = series[0] as BodyReading;
  for (const r of series) if (Math.abs(dayNumber(r.date) - d) < Math.abs(dayNumber(nearest.date) - d)) nearest = r;
  const gapDays = Math.round(Math.abs(dayNumber(nearest.date) - d));
  if (nearest.date === date) return { weightLb: nearest.weightLb, source: "exact", gapDays: 0 };

  const within = valueAt(date, series, "weightLb");
  if (within !== null) {
    const before = series.filter((r) => dayNumber(r.date) < d).at(-1);
    const after = series.find((r) => dayNumber(r.date) > d);
    const bracketed = before && after && dayNumber(after.date) - dayNumber(before.date) <= PV_BODY_INTERPOLATION_GAP_DAYS;
    return { weightLb: within, source: bracketed ? "interpolated" : "nearby", gapDays };
  }
  return { weightLb: nearest.weightLb, source: "distant", gapDays };
}

export interface RatioPoint {
  /** YYYY-MM-DD of the logged set. */
  date: string;
  /** The logged load (lb) and the reps it was logged for. */
  loadLb: number;
  reps: number;
  weightLb: number;
  weightSource: WeightSource;
  weightGapDays: number;
  /** loadLb / weightLb, unrounded. */
  ratio: number;
}

export interface Decomposition {
  /** Percent change of each side, and of the ratio. */
  loadPct: number;
  weightPct: number;
  ratioPct: number;
  /** The same in log terms, so loadLog + weightLog === ratioLog: a rise in load adds, a fall in body weight adds. */
  loadLog: number;
  weightLog: number;
  ratioLog: number;
  /** Load's share of the ratio's change, 0 to 1, only when both sides pushed the same way (otherwise a share is not meaningful). */
  loadShare: number | null;
}

/** Splits the change in ratio between two points into what load did and what body weight did. */
export function decomposeChange(from: Pick<RatioPoint, "loadLb" | "weightLb">, to: Pick<RatioPoint, "loadLb" | "weightLb">): Decomposition {
  const loadLog = Math.log(to.loadLb / from.loadLb);
  const weightLog = -Math.log(to.weightLb / from.weightLb);
  const ratioLog = loadLog + weightLog;
  const sameWay = loadLog * weightLog >= 0 && ratioLog !== 0;
  return {
    loadPct: (to.loadLb / from.loadLb - 1) * 100,
    weightPct: (to.weightLb / from.weightLb - 1) * 100,
    ratioPct: (Math.exp(ratioLog) - 1) * 100,
    loadLog,
    weightLog,
    ratioLog,
    loadShare: sameWay ? loadLog / ratioLog : null,
  };
}

export interface RelativeStrengthLift {
  key: string;
  name: string;
  /** The heaviest logged set, with the ratio it makes. */
  best: RatioPoint;
  /** The heaviest logged set of each calendar quarter, ascending: the chart's points. */
  points: RatioPoint[];
  /** First to latest point, or null with fewer than two. `approximate` when an endpoint's body weight is `distant`. */
  change: { from: RatioPoint; to: RatioPoint; parts: Decomposition; approximate: boolean } | null;
}

export type RelativeStrength = { status: "no-readings" } | { status: "ok"; lifts: RelativeStrengthLift[] };

const quarterKey = (iso: string): string => `${iso.slice(0, 4)}-Q${Math.floor((Number(iso.slice(5, 7)) - 1) / 3) + 1}`;

interface Logged {
  date: string;
  load: number;
  reps: number;
}

/** True when `a` is the heavier set: more load, then more reps, then the more recent. */
function heavier(a: Logged, b: Logged): boolean {
  if (a.load !== b.load) return a.load > b.load;
  if (a.reps !== b.reps) return a.reps > b.reps;
  return a.date > b.date;
}

function pointFor(l: Logged, readings: readonly BodyReading[]): RatioPoint | null {
  const w = bodyWeightAt(l.date, readings);
  if (!w || w.weightLb <= 0) return null;
  return { date: l.date, loadLb: l.load, reps: l.reps, weightLb: w.weightLb, weightSource: w.source, weightGapDays: w.gapDays, ratio: l.load / w.weightLb };
}

/** Every RX lift with a logged load, as ratios. Benchmarks and Scaled lifts are not included. */
export function buildRelativeStrength(subjects: readonly ProgressSubject[], readings: readonly BodyReading[]): RelativeStrength {
  if (!readings.some((r) => Number.isFinite(r.weightLb))) return { status: "no-readings" };
  const lifts: RelativeStrengthLift[] = [];
  for (const s of subjects) {
    if (s.kind !== "lift" || s.format !== "load" || s.status !== "RX") continue;
    const logged: Logged[] = s.entries.flatMap((e) => (e.logged && e.logged.load > 0 ? [{ date: e.date, load: e.logged.load, reps: e.logged.reps }] : []));
    if (logged.length === 0) continue;

    let bestLogged = logged[0] as Logged;
    const byQuarter = new Map<string, Logged>();
    for (const l of logged) {
      if (heavier(l, bestLogged)) bestLogged = l;
      const k = quarterKey(l.date);
      const have = byQuarter.get(k);
      if (!have || heavier(l, have)) byQuarter.set(k, l);
    }
    const best = pointFor(bestLogged, readings);
    if (!best) continue;
    const points = [...byQuarter.values()]
      .sort((a, b) => (a.date < b.date ? -1 : 1))
      .flatMap((l) => {
        const p = pointFor(l, readings);
        return p ? [p] : [];
      });

    // The change's endpoints prefer points whose body weight is not a distant reading; with fewer than two of those, every point is used and the change is called approximate.
    const sound = points.filter((p) => p.weightSource !== "distant");
    const ends = sound.length >= 2 ? sound : points;
    let change: RelativeStrengthLift["change"] = null;
    if (ends.length >= 2) {
      const from = ends[0] as RatioPoint;
      const to = ends[ends.length - 1] as RatioPoint;
      change = { from, to, parts: decomposeChange(from, to), approximate: from.weightSource === "distant" || to.weightSource === "distant" };
    }
    lifts.push({ key: s.key, name: s.name, best, points, change });
  }
  lifts.sort((a, b) => (a.name < b.name ? -1 : 1));
  return { status: "ok", lifts };
}

// ── Words ────────────────────────────────────────────────────────────────

const MINUS = "−";
const lbText = (x: number): string => String(Number(x.toFixed(1)));
const signedPct = (x: number): string => `${x >= 0 ? "+" : MINUS}${Math.abs(roundHalfAway(x, 1)).toFixed(1)}%`;
const signedLb = (x: number): string => `${x >= 0 ? "+" : MINUS}${lbText(Math.abs(x))} lb`;

/** "1.62×", two places. */
export const ratioText = (r: number): string => `${roundHalfAway(r, 2).toFixed(2)}×`;

/** "225 lb × 5", the set a ratio is made from. */
export const loggedSetLabel = (p: Pick<RatioPoint, "loadLb" | "reps">): string => `${lbText(p.loadLb)} lb × ${p.reps}`;

/** How a body weight was found, in the words a row shows beside it. */
export function weightSourceText(p: Pick<RatioPoint, "weightSource" | "weightGapDays">): string {
  switch (p.weightSource) {
    case "exact":
      return "weighed that day";
    case "interpolated":
      return "between two readings";
    case "nearby":
      return `nearest reading, ${p.weightGapDays} ${p.weightGapDays === 1 ? "day" : "days"} away`;
    case "distant":
      return `approximate: nearest reading is ${p.weightGapDays} days away`;
  }
}

/** Whether the body-weight side moved no more than the weight noise band: "within normal variation". */
export const weightWithinBand = (from: Pick<RatioPoint, "weightLb">, to: Pick<RatioPoint, "weightLb">, bandLb: number): boolean => Math.abs(to.weightLb - from.weightLb) <= bandLb;

export interface WhatMovedText {
  /** "Ratio up 0.27×: load +30 lb, body weight −7 lb." */
  summary: string;
  /** Which side did the work, or null when they pulled apart or nothing moved. */
  share: string | null;
}

/** The two sentences for a change. They say what each side did and never why. */
export function whatMovedText(change: NonNullable<RelativeStrengthLift["change"]>, bandLb: number): WhatMovedText {
  const { from, to, parts } = change;
  const dRatio = roundHalfAway(to.ratio - from.ratio, 2);
  const dir = dRatio > 0 ? "up" : dRatio < 0 ? "down" : "unchanged";
  const weight = weightWithinBand(from, to, bandLb) ? "body weight within normal variation" : `body weight ${signedLb(to.weightLb - from.weightLb)}`;
  const summary = dir === "unchanged" ? `Ratio unchanged: load ${signedLb(to.loadLb - from.loadLb)}, ${weight}.` : `Ratio ${dir} ${Math.abs(dRatio).toFixed(2)}×: load ${signedLb(to.loadLb - from.loadLb)}, ${weight}.`;
  let share: string | null = null;
  if (parts.loadShare !== null) {
    if (parts.loadShare > RS_SHARE_MOST) share = "Most of the change is load.";
    else if (parts.loadShare >= RS_SHARE_HALF) share = "About half of the change is load.";
    else share = "A little of the change is load.";
  } else if (parts.loadLog * parts.weightLog < 0) {
    share = `Load and body weight moved against each other (${signedPct(parts.loadPct)} load, ${signedPct(parts.weightPct)} body weight).`;
  }
  return { summary, share };
}

/** Each of a lift's points indexed to 100 at its first, for the "Load and body weight" chart. */
export function indexedSeries(points: readonly RatioPoint[]): { date: string; load: number; weight: number; ratio: number }[] {
  const first = points[0];
  if (!first) return [];
  return points.map((p) => ({ date: p.date, load: (p.loadLb / first.loadLb) * 100, weight: (p.weightLb / first.weightLb) * 100, ratio: (p.ratio / first.ratio) * 100 }));
}
