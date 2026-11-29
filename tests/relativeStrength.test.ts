import { describe, expect, it } from "vitest";
import type { BodyReading } from "@/lib/analytics/insights/bodyContext";
import { readingsFromInBody } from "@/lib/analytics/insights/bodyReadings";
import { classifySubjects } from "@/lib/analytics/insights/headline";
import {
  bodyWeightAt,
  buildRelativeStrength,
  decomposeChange,
  indexedSeries,
  loggedSetLabel,
  partText,
  ratioDeltaText,
  shownParts,
  ratioText,
  weightSourceText,
  whatMovedShare,
  type RelativeStrengthLift,
} from "@/lib/analytics/insights/relativeStrength";
import { buildProgressSubjects } from "@/lib/analytics/insights/sessions";
import { pooledReadings } from "@/lib/analytics/weighIns";
import { liftRow, scanRow, workoutRow } from "./fixtures/rows";
import { loadSampleRows } from "./fixtures/sampleRows";

const r = (date: string, weightLb: number): BodyReading => ({ date, weightLb });

/** A back squat logged as `5RM` of `load`, MM/DD/YYYY. */
const squat = (date: string, load: number, reps = 5, status: "RX" | "SCALED" = "RX") =>
  liftRow(date, "Back Squat", load, { description: `Back Squat ${reps}RM`, rx_or_scaled: status });

const build = (rows: ReturnType<typeof squat>[], readings: BodyReading[]) => buildRelativeStrength(buildProgressSubjects(rows).subjects, readings);
const lifts = (res: ReturnType<typeof buildRelativeStrength>): RelativeStrengthLift[] => (res.status === "ok" ? res.lifts : []);

describe("bodyWeightAt: a ladder that never drops a lift", () => {
  const readings = [r("2025-01-01", 180), r("2025-01-31", 174), r("2025-06-01", 170)];

  it("uses that day's reading", () => {
    expect(bodyWeightAt("2025-01-31", readings)).toEqual({ weightLb: 174, source: "exact", gapDays: 0 });
  });

  it("interpolates between readings no further apart than the gap", () => {
    const w = bodyWeightAt("2025-01-16", readings)!;
    expect(w.source).toBe("interpolated");
    expect(w.weightLb).toBeCloseTo(177, 5);
  });

  it("uses the nearest reading within the window when nothing brackets the day", () => {
    const w = bodyWeightAt("2025-06-10", readings)!;
    expect(w).toEqual({ weightLb: 170, source: "nearby", gapDays: 9 });
  });

  it("keeps the lift with the nearest reading at any distance, and says how far away it is", () => {
    const w = bodyWeightAt("2025-09-01", readings)!;
    expect(w.source).toBe("distant");
    expect(w.weightLb).toBe(170);
    expect(w.gapDays).toBe(92);
    expect(weightSourceText({ weightSource: w.source, weightGapDays: w.gapDays })).toBe("approximate: nearest reading is 92 days away");
  });

  it("also keeps a lift from before the first reading", () => {
    expect(bodyWeightAt("2024-01-01", readings)).toMatchObject({ weightLb: 180, source: "distant" });
  });

  it("two readings too far apart to interpolate fall to the nearest, not to nothing", () => {
    const w = bodyWeightAt("2025-04-01", readings)!;
    expect(w.source).toBe("distant");
    // Jan 31 is 60 days away, Jun 1 is 61.
    expect(w).toMatchObject({ weightLb: 174, gapDays: 60 });
  });

  it("returns null only with no readings at all", () => {
    expect(bodyWeightAt("2025-01-01", [])).toBeNull();
  });
});

describe("buildRelativeStrength", () => {
  it("has no ratio, and says so, with no body readings at all", () => {
    expect(build([squat("01/05/2025", 225)], [])).toEqual({ status: "no-readings" });
  });

  it("is the heaviest logged load over body weight on the day, never an estimated 1RM", () => {
    const [l] = lifts(build([squat("01/05/2025", 225, 5), squat("03/05/2025", 205, 3)], [r("2025-01-05", 180), r("2025-03-05", 180)]));
    expect(l!.best).toMatchObject({ date: "2025-01-05", loadLb: 225, reps: 5, weightLb: 180, ratio: 1.25 });
    // The estimate from 225 x 5 is about 253 lb: the ratio must not use it.
    expect(l!.best.ratio).toBeLessThan(1.3);
    expect(loggedSetLabel(l!.best)).toBe("225 lb × 5");
    expect(ratioText(l!.best.ratio)).toBe("1.25×");
  });

  it("ties on load go to more reps, then the more recent", () => {
    const [l] = lifts(build([squat("01/05/2025", 225, 3), squat("02/05/2025", 225, 5), squat("03/05/2025", 225, 5)], [r("2025-03-05", 180)]));
    expect(l!.best).toMatchObject({ date: "2025-03-05", reps: 5 });
  });

  it("keeps a new best on a day with no weigh-in, using the nearest reading and flagging it", () => {
    const [l] = lifts(build([squat("01/05/2025", 200), squat("09/05/2025", 250)], [r("2025-01-05", 180), r("2025-02-01", 180)]));
    expect(l!.best).toMatchObject({ date: "2025-09-05", loadLb: 250, weightSource: "distant" });
    expect(l!.best.ratio).toBeCloseTo(250 / 180, 5);
  });

  it("leaves Scaled lifts out", () => {
    expect(lifts(build([squat("01/05/2025", 225, 5, "SCALED")], [r("2025-01-05", 180)]))).toEqual([]);
  });

  it("leaves benchmarks out", () => {
    const fran = workoutRow({ date: "01/05/2025", title: "FRAN", score_type: "Time", best_result_raw: "240", best_result_display: "4:00" });
    const res = buildRelativeStrength(buildProgressSubjects([fran]).subjects, [r("2025-01-05", 180)]);
    expect(lifts(res)).toEqual([]);
  });

  it("draws one point per calendar quarter: the heaviest set in it", () => {
    const [l] = lifts(build([squat("01/05/2025", 200), squat("02/05/2025", 215), squat("04/05/2025", 220)], [r("2025-01-05", 180)]));
    expect(l!.points.map((p) => [p.date, p.loadLb])).toEqual([
      ["2025-02-05", 215],
      ["2025-04-05", 220],
    ]);
  });

  it("states a change from the first point to the latest", () => {
    const [l] = lifts(build([squat("01/05/2025", 200), squat("04/05/2025", 230)], [r("2025-01-05", 190), r("2025-04-05", 180)]));
    expect(l!.change?.approximate).toBe(false);
    expect(l!.change?.parts.loadPct).toBeCloseTo(15, 5);
    expect(l!.change?.parts.weightPct).toBeCloseTo(-5.263, 2);
  });

  it("prefers endpoints with a real body weight, and calls a change approximate only when it has to use a distant one", () => {
    const rows = [squat("01/05/2024", 180), squat("01/05/2025", 200), squat("04/05/2025", 230)];
    // The first lift is a year before any reading: distant. The other two have readings.
    const [l] = lifts(build(rows, [r("2025-01-05", 190), r("2025-04-05", 180)]));
    expect(l!.change?.from.date).toBe("2025-01-05");
    const [only] = lifts(build([squat("01/05/2024", 180), squat("04/05/2025", 230)], [r("2025-04-05", 180)]));
    expect(only!.change?.approximate).toBe(true);
  });

  it("works from pooled InBody scans and weigh-ins", () => {
    const readings = pooledReadings(readingsFromInBody([scanRow("2025-01-05", { "Weight(lb)": "181.0" })]), [{ date: "2025-04-05", weightLb: 176, source: "manual" }]);
    const [l] = lifts(build([squat("01/05/2025", 200), squat("04/05/2025", 220)], readings));
    expect(l!.points.map((p) => p.weightLb)).toEqual([181, 176]);
  });
});

const cases: [number, number, number, number][] = [
  [200, 190, 230, 180], // load up, weight down
  [200, 180, 230, 195], // load up, weight up
  [200, 180, 190, 175], // load up a little, weight down
  [200, 180, 190, 190], // load up, weight flat
  [200, 180, 180, 170], // load down, weight down
  [225, 200, 225, 200], // nothing
];

describe("decomposeChange: the two parts are the whole change", () => {
  it.each(cases)("%d lb at %d to %d lb at %d", (l1, w1, l2, w2) => {
    const d = decomposeChange({ loadLb: l1, weightLb: w1 }, { loadLb: l2, weightLb: w2 });
    expect(d.loadLog + d.weightLog).toBeCloseTo(d.ratioLog, 12);
    expect(d.ratioLog).toBeCloseTo(Math.log(l2 / w2 / (l1 / w1)), 12);
    expect(((1 + d.ratioPct / 100) * l1) / w1).toBeCloseTo(l2 / w2, 9);
  });

  it("gives a share only when both sides pushed the same way", () => {
    expect(decomposeChange({ loadLb: 200, weightLb: 190 }, { loadLb: 230, weightLb: 180 }).loadShare).toBeGreaterThan(0.5);
    expect(decomposeChange({ loadLb: 200, weightLb: 180 }, { loadLb: 230, weightLb: 195 }).loadShare).toBeNull();
    expect(decomposeChange({ loadLb: 200, weightLb: 180 }, { loadLb: 200, weightLb: 180 }).loadShare).toBeNull();
  });

  it("a ratio that rose only because body weight fell has no load in it", () => {
    const d = decomposeChange({ loadLb: 200, weightLb: 200 }, { loadLb: 200, weightLb: 180 });
    expect(d.loadLog).toBe(0);
    expect(d.loadShare).toBe(0);
    expect(d.ratioPct).toBeGreaterThan(0);
  });
});

describe("the ratio's rise in ×, shared out by log share", () => {
  const split = (l1: number, w1: number, l2: number, w2: number) => decomposeChange({ loadLb: l1, weightLb: w1 }, { loadLb: l2, weightLb: w2 });

  it.each(cases)("%d lb at %d to %d lb at %d: the two sides add up to the visible difference", (l1, w1, l2, w2) => {
    const d = split(l1, w1, l2, w2);
    expect(d.loadX + d.weightX).toBeCloseTo(l2 / w2 - l1 / w1, 12);
    expect(d.ratioDelta).toBeCloseTo(l2 / w2 - l1 / w1, 12);
  });

  it("splits a load-led change mostly to load", () => {
    const d = split(165, 198.6, 225, 184.3);
    expect(d.loadX).toBeCloseTo(0.31, 2);
    expect(d.weightX).toBeCloseTo(0.08, 2);
    expect(d.ratioDelta).toBeCloseTo(0.39, 2);
    expect(d.ratioPct).toBeCloseTo(46.9, 1);
  });

  it("gives all of it to body weight when load did not change", () => {
    const d = split(225, 200, 225, 180);
    expect(d.loadX).toBeCloseTo(0, 9);
    expect(d.weightX).toBeCloseTo(0.125, 9);
  });

  it("when the sides pull against each other, one side takes change back and the other is more than the whole", () => {
    const d = split(200, 180, 230, 195);
    expect(d.loadX).toBeCloseTo(0.16, 2);
    expect(d.weightX).toBeCloseTo(-0.09, 2);
    expect(d.loadX).toBeGreaterThan(d.ratioDelta);
  });

  it("follows the logs, not the reading order: the split is the same share in × as in percent", () => {
    const d = split(200, 180, 230, 195);
    expect(d.loadX / d.ratioDelta).toBeCloseTo(d.loadLog / d.ratioLog, 9);
    expect(d.weightX / d.ratioDelta).toBeCloseTo(d.weightLog / d.ratioLog, 9);
  });

  it("stays finite when the two sides cancel exactly", () => {
    const d = split(200, 200, 220, 220);
    expect(d.ratioDelta).toBeCloseTo(0, 9);
    expect(Number.isFinite(d.loadX)).toBe(true);
    expect(d.loadX + d.weightX).toBeCloseTo(0, 9);
  });
});

describe("shownParts: what is printed adds up", () => {
  const split = (l1: number, w1: number, l2: number, w2: number) => decomposeChange({ loadLb: l1, weightLb: w1 }, { loadLb: l2, weightLb: w2 });

  it("is not two independent roundings: 0.32 and 0.08 beside a rise of 0.39 would not add up", () => {
    const d = split(165, 197.9, 225, 183.6);
    expect(Math.round(d.loadX * 100) + Math.round(d.weightX * 100)).not.toBe(Math.round(d.ratioDelta * 100));
    const shown = shownParts(d);
    expect(Math.round(shown.load * 100) + Math.round(shown.weight * 100)).toBe(Math.round(shown.net * 100));
    expect(shown.net).toBe(0.39);
  });

  it("adds up across a sweep of loads and body weights, in whole hundredths", () => {
    for (let l1 = 100; l1 <= 300; l1 += 37) for (let l2 = 100; l2 <= 320; l2 += 29) for (let w1 = 150; w1 <= 230; w1 += 11) for (let w2 = 150; w2 <= 230; w2 += 13) {
      const shown = shownParts(split(l1, w1, l2, w2));
      expect(Math.round(shown.load * 100) + Math.round(shown.weight * 100)).toBe(Math.round(shown.net * 100));
    }
  });

  it("never flips a part's sign to make the sum work", () => {
    const d = split(200, 180, 230, 195);
    const shown = shownParts(d);
    expect(shown.load).toBeGreaterThan(0);
    expect(shown.weight).toBeLessThan(0);
  });
});

describe("partText: each side's part in the ratio's own unit", () => {
  const parts = (l1: number, w1: number, l2: number, w2: number) => decomposeChange({ loadLb: l1, weightLb: w1 }, { loadLb: l2, weightLb: w2 });

  it("a heavier load and a lighter body weight both add", () => {
    const d = parts(165, 198.6, 225, 184.3);
    expect(partText("load", d)).toBe("Heavier load raised the ratio 0.31×");
    expect(partText("weight", d)).toBe("Lighter body weight raised the ratio 0.08×");
  });

  it("a heavier body weight takes back", () => {
    const d = parts(200, 180, 230, 195);
    expect(partText("load", d)).toBe("Heavier load raised the ratio 0.16×");
    expect(partText("weight", d)).toBe("Heavier body weight lowered the ratio 0.09×");
  });

  it("a lighter load takes back, and a flat load says so", () => {
    expect(partText("load", parts(230, 180, 200, 160))).toBe("Lighter load lowered the ratio 0.18×");
    expect(partText("load", parts(225, 200, 225, 180))).toBe("No change from load");
    expect(partText("weight", parts(225, 200, 225, 180))).toBe("Lighter body weight raised the ratio 0.13×");
    expect(partText("weight", parts(200, 180, 220, 180))).toBe("No change from body weight");
  });

  it("writes the rise as a signed ×", () => {
    expect(ratioDeltaText(0.39)).toBe("+0.39×");
    expect(ratioDeltaText(-0.074)).toBe("−0.07×");
    expect(ratioDeltaText(0)).toBe("0.00×");
  });
});

describe("whatMovedShare", () => {
  const change = (from: [number, number], to: [number, number]): NonNullable<RelativeStrengthLift["change"]> => {
    const p = (l: number, w: number) => ({ date: "2025-01-01", loadLb: l, reps: 5, weightLb: w, weightSource: "exact" as const, weightGapDays: 0, ratio: l / w });
    const a = p(...from);
    const b = p(...to);
    return { from: a, to: b, parts: decomposeChange(a, b), approximate: false };
  };

  it("describes load's part as most, about half or a little, and never gives a cause", () => {
    expect(whatMovedShare(change([200, 190], [240, 189]))).toBe("Most of the change is load.");
    expect(whatMovedShare(change([200, 200], [210, 190]))).toBe("About half of the change is load.");
    expect(whatMovedShare(change([200, 200], [202, 170]))).toBe("A little of the change is load.");
    for (const c of [change([200, 190], [240, 189]), change([200, 180], [230, 195])]) expect(whatMovedShare(c) ?? "").not.toMatch(/because|due to|caused/i);
  });

  it("says when none of the change is load", () => {
    expect(whatMovedShare(change([225, 200], [225, 180]))).toBe("None of the change is load.");
  });

  it("says when the two sides pulled against each other", () => {
    expect(whatMovedShare(change([200, 180], [230, 195]))).toBe("Load and body weight pulled the ratio in opposite directions.");
  });

  it("says nothing when nothing moved", () => {
    expect(whatMovedShare(change([225, 200], [225, 200]))).toBeNull();
  });
});

describe("indexedSeries", () => {
  it("indexes load, body weight and ratio to 100 at the first point, so ratio = load / weight on the chart", () => {
    const [l] = lifts(build([squat("01/05/2025", 200), squat("04/05/2025", 230)], [r("2025-01-05", 200), r("2025-04-05", 184)]));
    const [a, b] = indexedSeries(l!.points);
    expect(a).toMatchObject({ load: 100, weight: 100, ratio: 100 });
    expect(b!.ratio).toBeCloseTo((b!.load / b!.weight) * 100, 9);
  });
});

describe("on the sample export", () => {
  const readings = [r("2022-01-01", 185), r("2024-06-01", 178), r("2026-01-01", 176)];

  it("builds a ratio from a logged set for every RX lift, none from an estimate", async () => {
    const subjects = buildProgressSubjects(await loadSampleRows()).subjects;
    const res = buildRelativeStrength(subjects, readings);
    expect(res.status).toBe("ok");
    const out = lifts(res);
    expect(out.length).toBeGreaterThan(0);
    for (const l of out) {
      const logged = subjects.find((s) => s.key === l.key)!.entries.map((e) => e.logged!.load);
      expect(logged).toContain(l.best.loadLb);
      expect(l.best.loadLb).toBe(Math.max(...logged));
      expect(l.best.ratio).toBeCloseTo(l.best.loadLb / l.best.weightLb, 12);
    }
  });

  it("changes no verdict, count or label", async () => {
    const subjects = buildProgressSubjects(await loadSampleRows()).subjects;
    const before = JSON.stringify(classifySubjects(subjects, "2026-11-28"));
    buildRelativeStrength(subjects, readings);
    expect(JSON.stringify(classifySubjects(subjects, "2026-11-28"))).toBe(before);
  });
});
