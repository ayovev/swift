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
 * exactly (`decomposeChange`). The ratio's rise in its own unit (`ratioDelta`, "0.83× to 1.22×" is +0.39×, a subtraction the reader can check)
 * is then shared out by log share (`loadX` + `weightX` = `ratioDelta`), which is order-independent: neither side is treated as having moved
 * first. When the two sides pull against each other one share is negative and the other is more than the whole. That is arithmetic, not a
 * cause: the words say what each side did ("heavier load added 0.31×"), and never why.
 * Like the body-context lines, nothing here changes a verdict, a count or a label.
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
  /** The ratio's change in × (to.ratio - from.ratio), shared out by log share, so loadX + weightX === ratioDelta. Negative when that side took change back. */
  ratioDelta: number;
  loadX: number;
  weightX: number;
  /** Load's share of the ratio's change, 0 to 1, only when both sides pushed the same way (otherwise a share is not meaningful). */
  loadShare: number | null;
}

/** Splits the change in ratio between two points into what load did and what body weight did. */
export function decomposeChange(from: Pick<RatioPoint, "loadLb" | "weightLb">, to: Pick<RatioPoint, "loadLb" | "weightLb">): Decomposition {
  const loadLog = Math.log(to.loadLb / from.loadLb);
  const weightLog = -Math.log(to.weightLb / from.weightLb);
  const ratioLog = loadLog + weightLog;
  const sameWay = loadLog * weightLog >= 0 && ratioLog !== 0;
  const ratioPct = (Math.exp(ratioLog) - 1) * 100;
  const ratioDelta = to.loadLb / to.weightLb - from.loadLb / from.weightLb;
  // The ratio did not move at all while the two sides did (they cancel exactly): there is no ratio change to share, so each side's own log change, scaled by the starting ratio, stands in.
  const loadX = Math.abs(ratioLog) < 1e-12 ? loadLog * (from.loadLb / from.weightLb) : (ratioDelta * loadLog) / ratioLog;
  return {
    loadPct: (to.loadLb / from.loadLb - 1) * 100,
    weightPct: (to.weightLb / from.weightLb - 1) * 100,
    ratioPct,
    loadLog,
    weightLog,
    ratioLog,
    ratioDelta,
    loadX,
    weightX: ratioDelta - loadX,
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

const lbText = (x: number): string => String(Number(x.toFixed(1)));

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

/** The sentence naming which side did the work, or null when nothing moved. It says what each side did and never why. */
export function whatMovedShare(change: NonNullable<RelativeStrengthLift["change"]>): string | null {
  const { parts } = change;
  if (parts.loadShare !== null) {
    if (Math.abs(parts.loadLog) < 1e-12) return "None of the change is load.";
    if (parts.loadShare > RS_SHARE_MOST) return "Most of the change is load.";
    if (parts.loadShare >= RS_SHARE_HALF) return "About half of the change is load.";
    return "A little of the change is load.";
  }
  if (parts.loadLog * parts.weightLog < 0) return "Load and body weight pulled the ratio in opposite directions.";
  return null;
}

/** Which side of the ratio a part is about. */
export type RatioSide = "load" | "weight";

/** "0.31×": a part of the ratio's change, two places, no sign (the verb carries the direction). */
const partX = (x: number): string => `${Math.abs(x).toFixed(2)}×`;

/**
 * The rise and its two parts as they are shown, in × to two places, chosen so that load + weight === net exactly: rounding each part on its
 * own can put "0.32 + 0.08" beside a rise of "0.39", and the point of the split is that it adds up to a number the reader can see. The
 * rise is rounded, the larger part is rounded, and the smaller is what is left (the same idea as `sharesTo100`). If that would flip a
 * part's sign, each is rounded on its own instead.
 */
export function shownParts(parts: Pick<Decomposition, "ratioDelta" | "loadX" | "weightX">): { net: number; load: number; weight: number } {
  // `+ 0` turns a -0 into 0, so a rise that rounds to nothing is never a signed zero.
  const hundredths = (x: number): number => Math.round(Math.abs(x) * 100) * Math.sign(x) + 0;
  const net = hundredths(parts.ratioDelta);
  const loadLarger = Math.abs(parts.loadX) >= Math.abs(parts.weightX);
  const large = hundredths(loadLarger ? parts.loadX : parts.weightX);
  const small = net - large;
  const smallTrue = loadLarger ? parts.weightX : parts.loadX;
  const ok = small === 0 || Math.sign(small) === Math.sign(smallTrue);
  const load = loadLarger ? large : ok ? small : hundredths(parts.loadX);
  const weight = loadLarger ? (ok ? small : hundredths(parts.weightX)) : large;
  return { net: net / 100, load: load / 100, weight: weight / 100 };
}

/**
 * One side's part as a sentence in the ratio's own unit: "Heavier load raised the ratio 0.31×", "Lighter body weight raised the ratio 0.08×", "Heavier body
 * weight lowered the ratio 0.09×". A heavier load and a lighter body weight both raise the ratio; the words follow what the side did, so the verb
 * says which way it pushed the ratio. A load that did not change is "No change from load".
 */
export function partText(side: RatioSide, parts: Pick<Decomposition, "ratioDelta" | "loadX" | "weightX" | "loadLog" | "weightLog">): string {
  const shown = shownParts(parts);
  if (side === "load") {
    if (Math.abs(parts.loadLog) < 1e-12) return "No change from load";
    return parts.loadLog > 0 ? `Heavier load raised the ratio ${partX(shown.load)}` : `Lighter load lowered the ratio ${partX(shown.load)}`;
  }
  // weightLog is the effect on the ratio: positive when body weight fell.
  if (Math.abs(parts.weightLog) < 1e-12) return "No change from body weight";
  return parts.weightLog > 0 ? `Lighter body weight raised the ratio ${partX(shown.weight)}` : `Heavier body weight lowered the ratio ${partX(shown.weight)}`;
}

/** The change in ratio as it is shown: "+0.39×" or "−0.07×". Pass `shownParts(...).net`, so it is the figure the two parts add up to. */
export const ratioDeltaText = (x: number): string => `${x > 0 ? "+" : x < 0 ? "−" : ""}${partX(x)}`;

/** Each of a lift's points indexed to 100 at its first, for the "Load and body weight" chart. */
export function indexedSeries(points: readonly RatioPoint[]): { date: string; load: number; weight: number; ratio: number }[] {
  const first = points[0];
  if (!first) return [];
  return points.map((p) => ({ date: p.date, load: (p.loadLb / first.loadLb) * 100, weight: (p.weightLb / first.weightLb) * 100, ratio: (p.ratio / first.ratio) * 100 }));
}
