import { describe, expect, it } from "vitest";
import { classifyModality, classifyMovements, findMovements, findRowMovements } from "@/lib/classify/classifyModality";
import { classifiableText } from "@/lib/classify/matcher";
import { MOVEMENT_LEXICON } from "@/lib/classify/movementLexicon";
import { familiesOf, hasFamily, hasMovement, MOVEMENT_FAMILIES } from "@/lib/classify/movementFamilies";
import { parseRows, rowMovements } from "@/lib/analytics/buildDashboardData";
import { rxVersionText } from "@/lib/analytics/rxVersion";
import { labelInSentence } from "@/lib/analytics/buildMovementData";
import { loadSampleRows } from "./fixtures/sampleRows";
import { workoutRow } from "./fixtures/rows";
import { MODALITY_LIST, type ModalitySplit } from "@/types/modality";

/** Classify from raw workout fields, the way the pipeline does. */
function classify(title: string, description = "", barbellLift = "") {
  return classifyModality(classifiableText({ title, description, barbell_lift: barbellLift }));
}

/** Sum the three shares, rounded to a tenth — raw float addition of values
 *  like 33.4 + 33.3 + 33.3 lands on 99.99999999999999. */
const sumOf = (split: ModalitySplit) =>
  Math.round(MODALITY_LIST.reduce((n, m) => n + split[m], 0) * 10) / 10;

const labels = (title: string, description = "") =>
  findMovements(classifiableText({ title, description })).map((m) => m.label);

describe("modality classifier — single-modality workouts", () => {
  it("a barbell lift is 100% Weightlifting", () => {
    const { split } = classify("BACK SQUAT", "Back Squat 5-5-3-3-1", "Back Squat");
    expect(split).toEqual({ M: 0, W: 100, G: 0 });
  });

  it("an erg piece is 100% Metabolic Conditioning", () => {
    expect(classify("ROW", "2000m row for time").split).toEqual({ M: 100, W: 0, G: 0 });
  });

  it("bodyweight gymnastics is 100% Gymnastics", () => {
    expect(classify("CINDY", "20:00 AMRAP: 5 pull-ups, 10 push-ups, 15 air squats").split).toEqual({
      M: 0,
      W: 0,
      G: 100,
    });
  });

  it("treats a bare squat as weightlifting but an air squat as gymnastics", () => {
    expect(classify("FRONT SQUAT", "5x3 front squat").split.W).toBe(100);
    expect(classify("BODYWEIGHT", "50 air squats").split.G).toBe(100);
  });
});

describe("modality classifier — blended workouts", () => {
  it("scores Fran as 50 W / 50 G / 0 M, per canonical CrossFit", () => {
    // The decisive case: Fran is brutal metabolic work, but it is not
    // monostructural, so M is zero. Thrusters (W) + pull-ups (G).
    const { split, movements } = classify("FRAN", "21-15-9 Thrusters (95/65) Pull-ups for time");
    expect(split).toEqual({ M: 0, W: 50, G: 50 });
    expect(movements.map((m) => m.label).sort()).toEqual(["Pull-ups", "Thruster"]);
  });

  it("splits a three-modality triplet evenly and still sums to 100", () => {
    const { split } = classify("TRIPLET", "400m run, 21 kettlebell swings, 12 pull-ups");
    for (const m of MODALITY_LIST) {
      expect(split[m], `${m}: ${JSON.stringify(split)}`).toBeCloseTo(33.3, 0);
    }
    // One share carries the leftover tenth so the set sums to 100.0 exactly.
    expect(sumOf(split)).toBe(100);
    expect(new Set(MODALITY_LIST.map((m) => split[m])).size).toBe(2);
  });

  it("weights by distinct movements, so a two-movement couplet is a clean half", () => {
    expect(classify("COUPLET", "500m row, 20 burpees").split).toEqual({ M: 50, W: 0, G: 50 });
  });

  it("counts a movement once however many times it is named", () => {
    const repeated = classify("CLEANS", "power clean, then clean, then more cleans, then a run");
    // Clean and Power clean are separate movements; the point is that naming
    // "clean" three times does not make it three times the weight.
    expect(repeated.split.M).toBeGreaterThan(0);
    expect(repeated.movements.filter((m) => m.label === "Clean").length).toBeLessThanOrEqual(1);
  });

  it("always produces shares that sum to exactly 100 for a classified workout", () => {
    const cases = [
      ["FOR TIME", "400m run, 30 box jumps, 30 wall-ball shots, 30 double-unders"],
      ["CHIPPER", "100 pull-ups, 100 push-ups, 100 sit-ups, 100 air squats, 1 mile run"],
      ["AMRAP", "5 deadlifts, 10 toes-to-bar, 15 cal row"],
      ["COUPLET", "thrusters and burpees"],
      ["MURPH", "1 mile run, 100 pull-ups, 200 push-ups, 300 air squats, 1 mile run"],
    ] as const;
    for (const [title, description] of cases) {
      const { split } = classify(title, description);
      expect(sumOf(split), `${title}: ${JSON.stringify(split)}`).toBe(100);
    }
  });
});

describe("modality classifier — longest-phrase-first precedence", () => {
  it('"power clean" claims the text, so bare "clean" does not double-count', () => {
    expect(labels("POWER CLEAN", "3x3 power clean")).toEqual(["Power clean"]);
  });

  it('"ring row" is gymnastics, not a rowing erg', () => {
    const { split } = classify("ACCESSORY", "3 sets of 10 ring rows");
    expect(split).toEqual({ M: 0, W: 0, G: 100 });
  });

  it('"db row" is weightlifting, not a rowing erg', () => {
    const { split } = classify("ACCESSORY", "10 db row per arm");
    expect(split.M).toBe(0);
    expect(split.W).toBe(100);
  });

  it('"box jump" is gymnastics rather than any generic jump', () => {
    expect(labels("3 ROUNDS", "20 box jumps")).toEqual(["Box jumps"]);
  });

  it('"overhead squat" is one movement, not squat plus something', () => {
    expect(labels("OHS", "overhead squat 3x3")).toEqual(["Overhead squat"]);
  });
});

describe("modality classifier — the substring traps", () => {
  it('"SKILL WORK" is not skiing — the single most common title in the sample', () => {
    const { split, movements } = classify("SKILL WORK", "skill work on kipping");
    expect(movements.some((m) => m.label === "Ski erg")).toBe(false);
    expect(split.M).toBe(0);
  });

  it("still recognizes a real ski erg piece", () => {
    expect(classify("SKI", "1000m ski erg").split).toEqual({ M: 100, W: 0, G: 0 });
  });

  it('"throw" is not a row', () => {
    const { movements } = classify("THROW & SIT UP", "50 wall-ball shots, 50 sit-ups");
    expect(movements.some((m) => m.label === "Row")).toBe(false);
  });

  it('"carryover" is not a loaded carry', () => {
    const { movements } = classify("CARRYOVER", "400m row, max box step-overs");
    expect(movements.some((m) => m.label === "Loaded carry")).toBe(false);
    expect(movements.some((m) => m.label === "Row")).toBe(true);
  });

  it('"pressure" is not a press', () => {
    const { movements } = classify("PARTNER PRESSURE", "10 rounds: 16 cal row");
    expect(movements.some((m) => m.label === "Press")).toBe(false);
  });

  it('"double-unders" does not fire the "du" abbreviation as a separate movement', () => {
    const found = labels("DOUBLE UNDERS", "100 double-unders");
    expect(found).toEqual(["Double-unders"]);
  });

  it("does recognize the DU abbreviation when it stands alone", () => {
    expect(labels("DU TEST", "2 minutes max dus")).toEqual(["Double-unders"]);
  });

  it("reaches stem-changing inflections like carry/carries", () => {
    // Handled by the shared matcher's consonant+y -> i rule, not by a
    // hand-added "carries" entry in the lexicon.
    const { movements } = classify("ACCESSORY", "3 sets of double kb oh carries");
    expect(movements.some((m) => m.label === "Loaded carry")).toBe(true);
  });
});

describe("modality classifier — movement identity (measured on the sample export)", () => {
  it('reads "clean & jerk" as one lift, not a Clean plus a Jerk', () => {
    expect(labels("Clean & Jerk 3x2")).toEqual(["Clean & jerk"]);
    expect(labels("CLEAN AND JERK")).toEqual(["Clean & jerk"]);
  });

  it("keeps hang power variants distinct from the plain power lift", () => {
    expect(labels("EMOM", "1 hang power clean 1 hang power snatch")).toEqual([
      "Hang power clean",
      "Hang power snatch",
    ]);
  });

  it("splits out ring muscle-ups, handstand walks and wall walks", () => {
    expect(labels("GYM", "5 ring muscle-ups 20 ft handstand walk 9 wall walks")).toEqual([
      "Ring muscle-ups",
      "Handstand walk",
      "Wall walks",
    ]);
  });

  it("reads devils press as a devil press", () => {
    expect(labels("PARTNER", "4 devils press")).toEqual(["Devil press"]);
  });

  it("does not read names and props as movements", () => {
    expect(labels("TIRE SWING", "for time: 60 kb swings")).toEqual(["Kettlebell swing"]);
    expect(labels("SWING STATE", "4 x amrap 3:00")).toEqual([]);
    expect(labels("JERK DIP + 10 SEC RACK HOLD")).toEqual(["Jerk"]);
    expect(labels("ACCESSORY", "elevated split squat (use bench) 3 sets")).toEqual(["Squat"]);
    expect(labels("SLOW YOUR ROW!", "12:00 amrap")).toEqual([]);
    expect(labels("THANKSGIVING", "last minute store run")).toEqual([]);
  });

  it("still reads the real versions of those movements", () => {
    expect(labels("ring dips", "3 sets max ring dips")).toEqual(["Ring dips"]);
    expect(labels("HEAVY BENCH", "bench press 5x5")).toEqual(["Bench press"]);
    expect(labels("ROW", "400m row")).toEqual(["Row"]);
  });

  it("does not count equipment as a movement", () => {
    // "db" and "kb" name the implement, not what was done with it. Counting
    // them gave a db snatch two weightlifting movements.
    expect(labels("SKILL", "1 db power clean 1 db power snatch")).toEqual(["Power clean", "Power snatch"]);
    expect(labels("KB", "double kb oh carries")).toEqual(["Loaded carry"]);
  });
});

describe("modality classifier — unclassified workouts", () => {
  it("marks a non-workout entry unclassified rather than zero-everything", () => {
    const result = classify("DAILY LAZY MACROS POINTS", "week 1 points, 7 possible per day");
    expect(result.classified).toBe(false);
    expect(result.movements).toEqual([]);
    expect(result.split).toEqual({ M: 0, W: 0, G: 0 });
  });

  it("marks an empty entry unclassified", () => {
    expect(classify("", "").classified).toBe(false);
  });
});

describe("modality classifier — transparency", () => {
  it("reports which movement drove each modality", () => {
    const { movements } = classify("TRIPLET", "400m run, 21 kb swings, 12 pull-ups");
    const byModality = Object.fromEntries(movements.map((m) => [m.modality, m.label]));
    expect(byModality.M).toBe("Run");
    expect(byModality.W).toBe("Kettlebell swing");
    expect(byModality.G).toBe("Pull-ups");
  });

  it("reports movements in the order they appear in the workout text", () => {
    expect(labels("FOR TIME", "20 burpees then 400m run then 10 deadlifts")).toEqual([
      "Burpees",
      "Run",
      "Deadlift",
    ]);
  });
});

describe("movement lexicon — integrity", () => {
  it("has every phrase lowercase, so matching against lowercased text works", () => {
    for (const entry of MOVEMENT_LEXICON) {
      expect(entry.phrase, entry.phrase).toBe(entry.phrase.toLowerCase());
    }
  });

  it("assigns every entry one of the three modalities", () => {
    for (const entry of MOVEMENT_LEXICON) {
      expect(MODALITY_LIST, entry.phrase).toContain(entry.modality);
    }
  });

  it("has no duplicate phrases", () => {
    const phrases = MOVEMENT_LEXICON.map((e) => e.phrase);
    expect(phrases.length).toBe(new Set(phrases).size);
  });

  it("covers all three modalities", () => {
    const covered = new Set(MOVEMENT_LEXICON.map((e) => e.modality));
    expect([...covered].sort()).toEqual([...MODALITY_LIST].sort());
  });
});

describe("movement ids and families", () => {
  const ids = new Set(MOVEMENT_LEXICON.map((e) => e.id));

  it("gives every id kebab-case form", () => {
    for (const e of MOVEMENT_LEXICON) expect(e.id, e.phrase).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });

  it("keeps one label and one modality per id, so aliases cannot drift apart", () => {
    const seen = new Map<string, { label: string; modality: string }>();
    for (const e of MOVEMENT_LEXICON) {
      const prior = seen.get(e.id);
      if (prior) expect({ label: e.label, modality: e.modality }, e.phrase).toEqual(prior);
      else seen.set(e.id, { label: e.label, modality: e.modality });
    }
  });

  it("keeps one id per label", () => {
    const byLabel = new Map<string, string>();
    for (const e of MOVEMENT_LEXICON) {
      expect(byLabel.get(e.label) ?? e.id, e.label).toBe(e.id);
      byLabel.set(e.label, e.id);
    }
  });

  it("carries the id on every hit", () => {
    expect(findMovements("t2b and ttb and toes to bar").map((h) => h.id)).toEqual(["toes-to-bar"]);
  });

  it("only names real movement ids in families, and none with a single member", () => {
    for (const f of MOVEMENT_FAMILIES) {
      expect(f.members.length, f.id).toBeGreaterThan(1);
      for (const m of f.members) expect(ids.has(m), `${f.id}: ${m}`).toBe(true);
    }
    expect(new Set(MOVEMENT_FAMILIES.map((f) => f.id)).size).toBe(MOVEMENT_FAMILIES.length);
  });

  it("includes every variant when a family is chosen", () => {
    const hit = (text: string) => findMovements(text);
    expect(hasFamily(hit("5 hang power clean"), "clean")).toBe(true);
    expect(hasFamily(hit("squat clean thruster"), "clean")).toBe(true);
    expect(hasFamily(hit("bar muscle-ups"), "muscle-up")).toBe(true);
    expect(hasFamily(hit("back squat"), "clean")).toBe(false);
    expect(hasMovement(hit("hang power clean"), "clean")).toBe(false);
  });

  it("puts clean & jerk in both the clean and jerk families", () => {
    expect(familiesOf("clean-and-jerk").sort()).toEqual(["clean", "jerk"]);
    expect(familiesOf("run")).toEqual(["run"]);
    expect(familiesOf("thruster")).toEqual([]);
  });

  it("keeps loaded and bodyweight squats apart", () => {
    expect(hasFamily(findMovements("50 air squats"), "squat")).toBe(false);
  });

  it("computes each row's movements once, in parseRows", async () => {
    const parsed = parseRows(await loadSampleRows());
    expect(parsed.length).toBeGreaterThan(1000);
    for (const row of parsed) expect(row.movements).toEqual(rowMovements(row.raw));
  });
});

describe("barbell_lift takes priority over the text", () => {
  const row = (title: string, description: string, barbell_lift: string) =>
    findRowMovements({ title, description, barbell_lift });
  const ids = (hits: { id: string }[]) => hits.map((h) => h.id);

  it("marks typed hits as coming from the lift field", () => {
    const hits = row("Back Squat 5x5", "Back Squat5-5-5-5-5", "Back Squat");
    expect(hits.map((h) => [h.id, h.source])).toEqual([["back-squat", "barbell_lift"]]);
  });

  it("drops the generic bare word when the typed lift is a specific member of its family", () => {
    // "squat" in the description would otherwise be a second, vaguer movement.
    expect(ids(row("Front Squat 4x5", "4x5 front squat, then a few squats", "Front Squat"))).toEqual(["front-squat"]);
    expect(ids(row("Power Clean 1x1", "power clean, build to a clean", "Power Clean"))).toEqual(["power-clean"]);
  });

  it("keeps other movements the text names, after the typed lift", () => {
    expect(ids(row("Skill Work", "1 front squat 5 pull-ups", "Back Squat"))).toEqual(["back-squat", "front-squat", "pull-ups"]);
  });

  it("does not let a percentage-of reference redefine a different typed lift", () => {
    // Known: "% of snatch" still adds a snatch; the field says what the session was.
    const hits = row("Snatch Grip Deadlift 4x3", "4x3 @ 100% of Snatch", "Snatch Grip Deadlift");
    expect(hits[0]).toMatchObject({ id: "snatch-grip-deadlift", source: "barbell_lift" });
  });

  it("resolves lifts the bare words would misread", () => {
    expect(ids(row("Snatch Balance 5x3", "Snatch Balance", "Snatch Balance"))).toEqual(["snatch-balance"]);
    expect(ids(row("Muscle Snatch 5x2", "Muscle Snatch", "Muscle Snatch"))).toEqual(["muscle-snatch"]);
    expect(ids(row("Back Pause Squat", "Back Pause Squat 4x1", "Back Pause Squat"))).toEqual(["back-squat"]);
  });

  it("falls back to the text when the field is empty or not recognized", () => {
    const text = (t: string, d: string) => findMovements(classifiableText({ title: t, description: d }));
    expect(row("FRAN", "21-15-9 thrusters pull-ups", "")).toEqual(text("FRAN", "21-15-9 thrusters pull-ups"));
    expect(ids(row("FRAN", "thrusters", "Some Unknown Lift"))).toEqual(["thruster"]);
  });

  it("does not move any row's modality split on the sample export", async () => {
    // Every lift SugarWOD types is weightlifting and the hits it displaces are
    // weightlifting too, so priority changes identities, never the M/W/G split.
    // The text-only side reads what the row does (an RX row's RX version, the bare
    // squat rules) with the lift's name as plain text, so only the typed field's
    // priority differs.
    const parsed = parseRows(await loadSampleRows());
    let typed = 0;
    for (const r of parsed) {
      const description = r.raw.rx_or_scaled === "RX" ? rxVersionText(r.raw.description) : r.raw.description;
      const textOnly = findRowMovements({ title: r.raw.title, description: `${description} ${r.raw.barbell_lift}` });
      expect(classifyMovements(r.movements).split, r.raw.title).toEqual(classifyMovements(textOnly).split);
      if (r.movements.some((m) => m.source === "barbell_lift")) typed++;
    }
    // Roughly a quarter of the export names a lift in the typed field.
    expect(typed).toBeGreaterThan(250);
  });
});

describe("movements named on CrossFit's movement list", () => {
  const ids = (text: string) => findMovements(text).map((m) => m.id);

  it("skin the cat is gymnastics, not the ski erg", () => {
    // "ski" is a substring of "skin"; measured on the sample, Skill Work read as an M row.
    expect(ids("guided skin the cat practice")).toEqual(["skin-the-cat"]);
    expect(classify("Skill Work", "guided skin the cat practice").split).toEqual({ M: 0, W: 0, G: 100 });
    expect(ids("500m ski")).toEqual(["ski-erg"]);
  });

  it("a sumo deadlift high pull is not a sumo deadlift", () => {
    expect(ids("10 kb sumo deadlift high pulls")).toEqual(["sumo-deadlift-high-pull"]);
    expect(ids("3 sumo deadlift, 1 sumo deadlift high pull")).toEqual(["sumo-deadlift", "sumo-deadlift-high-pull"]);
    expect(ids("sumo deadlift")).toEqual(["sumo-deadlift"]);
  });

  it("a medicine-ball clean is its own movement and still a clean", () => {
    expect(ids("medicine-ball clean")).toEqual(["medicine-ball-clean"]);
    expect(hasFamily(findMovements("medicine ball clean"), "clean")).toBe(true);
  });

  it("swing to backward roll is not a kettlebell swing", () => {
    expect(ids("swing to backward roll to support")).toEqual(["swing-to-backward-roll"]);
    expect(ids("20 swings")).toEqual(["kettlebell-swing"]);
  });

  it.each([
    ["slam ball", "slam-ball"],
    ["pull-over", "pull-overs"],
    ["forward roll from support", "forward-roll"],
    ["back scale", "back-scale"],
    ["front scale", "front-scale"],
    ["glide kip", "glide-kip"],
    ["shoot-through", "shoot-through"],
    ["strict toes-to-rings", "toes-to-rings"],
    ["windshield wipers", "windshield-wipers"],
  ])("recognizes %s", (text, id) => {
    expect(ids(text)).toContain(id);
  });
});

describe("movement variants from CrossFit's movement list", () => {
  const ids = (text: string) => findMovements(text).map((m) => m.id);

  it.each([
    ["strict pull-ups", "strict-pull-ups"],
    ["kipping pull-ups", "kipping-pull-ups"],
    ["butterfly pull-ups", "butterfly-pull-ups"],
    ["strict muscle-ups", "strict-muscle-ups"],
    ["kipping bar muscle-ups", "kipping-bar-muscle-ups"],
    ["strict handstand push-ups", "strict-handstand-push-ups"],
    ["kipping deficit handstand push-ups", "deficit-handstand-push-ups"],
    ["freestanding handstand push-ups", "freestanding-handstand-push-ups"],
    ["strict toes-to-bar", "strict-toes-to-bar"],
    ["ghd hip extensions", "ghd-hip-extensions"],
    ["ghd hip and back extensions", "ghd-hip-and-back-extensions"],
    ["legless rope climbs", "legless-rope-climbs"],
    ["walking lunges", "walking-lunges"],
    ["front-rack lunges", "front-rack-lunges"],
    ["overhead walking lunges", "overhead-walking-lunges"],
    ["split cleans", "split-clean"],
    ["hang clean and push jerk", "hang-clean-and-push-jerk"],
  ])("%s is its own movement, not the generic one", (text, id) => {
    expect(ids(text)).toEqual([id]);
  });

  it("a plain pull-up, lunge and rope climb keep their generic ids", () => {
    expect(ids("10 pull-ups")).toEqual(["pull-ups"]);
    expect(ids("20 lunges")).toEqual(["lunge"]);
    expect(ids("3 rope climbs")).toEqual(["rope-climbs"]);
  });

  it("a movement named as one phrase is counted once, not as its parts", () => {
    // These read as two movements each before the variants existed.
    expect(ids("21 chest-to-bar pull-ups")).toEqual(["chest-to-bar"]);
    expect(ids("strict chest-to-bar pull-ups")).toEqual(["strict-chest-to-bar"]);
    expect(ids("12 ghd sit-ups")).toEqual(["ghd-sit-ups"]);
    expect(ids("burpee box jump-overs")).toEqual(["burpee-box-jump-overs"]);
  });

  it("a prefixed complex falls through to its parts instead of the plain one", () => {
    expect(ids("power clean and push jerk")).toEqual(["power-clean", "push-jerk"]);
  });

  it("a single-leg squat is a pistol, which moves it from W to G", () => {
    expect(ids("alternating single-leg squats")).toEqual(["pistols"]);
    expect(classify("x", "alternating single-leg squats").split).toEqual({ M: 0, W: 0, G: 100 });
  });

  it("a family still finds every variant of its movement", () => {
    const has = (text: string, family: string) => hasFamily(findMovements(text), family);
    expect(has("strict pull-ups", "pull-up")).toBe(true);
    expect(has("chest-to-bar pull-ups", "pull-up")).toBe(true);
    expect(has("kipping muscle-ups", "muscle-up")).toBe(true);
    expect(has("split snatch", "snatch")).toBe(true);
    expect(has("clean and push jerk", "clean")).toBe(true);
    expect(has("clean and push jerk", "jerk")).toBe(true);
    expect(has("walking lunges", "lunge")).toBe(true);
    expect(has("ghd sit-ups", "sit-up")).toBe(true);
    expect(has("ghd sit-ups", "ghd")).toBe(true);
    expect(has("legless rope climbs", "rope-climb")).toBe(true);
    expect(has("kipping handstand push-ups", "handstand")).toBe(true);
  });
});

describe("movements that used to count twice", () => {
  const ids = (text: string) => findMovements(text).map((m) => m.id);

  it.each([
    ["100-m db farmers carry", ["farmer-carry"]],
    ["farmer's carry", ["farmer-carry"]],
    ["5 burpee pull-ups", ["burpee-pull-ups"]],
    ["burpee jumping pull up", ["burpee-pull-ups"]],
    ["squat clean & jerk complex", ["squat-clean-and-jerk"]],
    ["1 snatch deadlift", ["snatch-grip-deadlift"]],
    ["snatch-grip deadlift", ["snatch-grip-deadlift"]],
    ["clean grip deadlift 3x5", ["clean-grip-deadlift"]],
    ["9 lateral burpee bar step-overs", ["lateral-burpee-bar-step-overs"]],
  ])("%s is one movement", (text, expected) => {
    expect(ids(text)).toEqual(expected);
  });

  it("reads a hyphenated bent-over row as a row lift, not a rower", () => {
    // "row" is monostructural (M); a bent-over row is weightlifting. The sample had one such row.
    expect(ids("single-arm db bent-over rows")).toEqual(["bent-over-row"]);
    expect(ids("500-m row")).toEqual(["row"]);
  });

  it("keeps a bare farmer, carry and step-over as they were", () => {
    expect(ids("suitcase carry")).toEqual(["loaded-carry"]);
    expect(ids("200-m farmer")).toEqual(["farmer-carry"]);
    expect(ids("20 box step-overs")).toEqual(["box-step-over"]);
  });

  it("keeps the new movements in the families that held their parts", () => {
    const has = (text: string, family: string) => hasFamily(findMovements(text), family);
    expect(has("burpee pull-ups", "pull-up")).toBe(true);
    expect(has("burpee pull-ups", "burpee")).toBe(true);
    expect(has("squat clean & jerk", "clean")).toBe(true);
    expect(has("squat clean & jerk", "jerk")).toBe(true);
    expect(has("clean grip deadlift", "deadlift")).toBe(true);
  });

  it("moves a lateral burpee bar step-over from W to G", () => {
    expect(classify("x", "lateral burpee bar step-overs").split).toEqual({ M: 0, W: 0, G: 100 });
  });

  // Known limitations, pinned deliberately: each is a combined movement that still reads as its
  // two parts. They are separate movements in the sport's own list or too rare (one sample row
  // each) to be worth an entry; moving one of these is a deliberate change, not a fix to slip in.
  it("still reads these combined movements as their parts", () => {
    expect(ids("10 burpee deadlifts")).toEqual(["burpees", "deadlift"]);
    expect(ids("6 squat clean thrusters")).toEqual(["squat-clean", "thruster"]);
    expect(ids("max wall ball sit ups")).toEqual(["wall-balls", "sit-ups"]);
  });
});

describe("brands and paces are not separate movements", () => {
  const ids = (text: string) => findMovements(text).map((m) => m.id);

  it("assault bike and echo bike are a bike, and keep the phrase they were written with", () => {
    expect(ids("35/50-cal assault bike")).toEqual(["bike"]);
    expect(findMovements("12-cal echo bike")[0]).toMatchObject({ id: "bike", phrase: "echo bike", label: "Bike" });
    expect(ids("bike, then 20-cal echo bike")).toEqual(["bike"]);
  });

  it("a sprint is a run, and counts once next to a run", () => {
    expect(ids("100-m sprint")).toEqual(["run"]);
    expect(ids("400-m run, 100-m sprint")).toEqual(["run"]);
    expect(classify("x", "400-m run, 12 thrusters, 100-m sprint").split).toEqual({ M: 50, W: 50, G: 0 });
  });

  it("keeps a shuttle run its own movement, inside the Run family", () => {
    expect(ids("10 shuttle runs")).toEqual(["shuttle-run"]);
    expect(hasFamily(findMovements("10 shuttle runs"), "run")).toBe(true);
    expect(hasFamily(findMovements("100-m sprint"), "run")).toBe(true);
  });
});

describe("movement labels are in sentence case", () => {
  // Capitals past the first word that are part of a name, not the start of a word.
  const MID_CAPS = new Set(["L-sit"]);
  const labels = [...new Set(MOVEMENT_LEXICON.map((e) => e.label)), ...MOVEMENT_FAMILIES.map((f) => f.label)];

  it("starts with a capital and lowercases every later word", () => {
    for (const label of labels) {
      expect(label.charAt(0), label).toBe(label.charAt(0).toUpperCase());
      for (const word of label.split(" ").slice(1)) {
        if (MID_CAPS.has(word)) continue;
        expect(word, `${label} / ${word}`).toBe(word.toLowerCase());
      }
    }
  });

  it("puts a label into a sentence without breaking a name", () => {
    expect(labelInSentence("Snatch")).toBe("snatch");
    expect(labelInSentence("Clean & jerk")).toBe("clean & jerk");
    expect(labelInSentence("GHD sit-ups")).toBe("GHD sit-ups");
    expect(labelInSentence("AbMat sit-ups")).toBe("AbMat sit-ups");
    expect(labelInSentence("L pull-ups")).toBe("L pull-ups");
    expect(labelInSentence("L-sit")).toBe("L-sit");
    expect(labelInSentence("Hanging L-sit")).toBe("hanging L-sit");
    expect(labelInSentence("Turkish get-up")).toBe("Turkish get-up");
    expect(labelInSentence("Zercher squat")).toBe("Zercher squat");
  });
});

describe("what a workout's split counts", () => {
  const split = (title: string, description: string, rx_or_scaled: string) =>
    classifyMovements(rowMovements(workoutRow({ date: "05/25/2026", title, description, rx_or_scaled }))).split;
  const murph =
    "- RX -For time:1-mile run100 pull-ups200 push-ups300 air squats1-mile run- Partition the pull-ups, push-ups, and squats as needed." +
    "- BEGINNER -For time:800-m run50 ring rows100 push-ups150 air squats800-m run";

  it("reads an RX workout's RX version only, and a scaled one's every version", () => {
    // Murph is a run, pull-ups, push-ups and air squats: 25 M / 75 G. The Beginner ring rows are not part of it.
    expect(split("MURPH", murph, "RX")).toEqual({ M: 25, W: 0, G: 75 });
    // A Scaled flag does not say which easier version was done, so every version is still read.
    expect(rowMovements(workoutRow({ date: "05/25/2026", title: "MURPH", description: murph, rx_or_scaled: "SCALED" })).map((m) => m.id)).toContain("ring-rows");
  });

  it("drops a bare squat that refers back to air squats", () => {
    expect(findRowMovements({ title: "MURPH", description: "300 air squats. Partition the squats as needed." }).map((m) => m.id)).toEqual(["air-squats"]);
    // Without air squats, a bare squat stays what the lexicon says it is.
    expect(findRowMovements({ title: "Strength", description: "5x5 squats" }).map((m) => m.id)).toEqual(["squat"]);
  });

  it("reads OH squats as overhead squats, glued or not", () => {
    expect(findMovements("power snatch + 3 oh squats").map((m) => m.id)).toEqual(["power-snatch", "overhead-squat"]);
    expect(findMovements("snatch pullhang power snatchoh squat").map((m) => m.id)).toContain("overhead-squat");
  });

  it("drops a bare squat that refers back to a named squat", () => {
    const ids = (description: string) => findRowMovements({ title: "3 PARTNER ROUNDS", description }).map((m) => m.id);
    expect(ids("800-m run 10 rope climbs50 overhead squats- Run together and split the rope climbs and squats as needed.")).toEqual(["run", "rope-climbs", "overhead-squat"]);
    expect(ids("1 front squat + 3 back squats, squat complex")).not.toContain("squat");
  });

  it("reads a bodyweight workout's bare squat as air squats, and a loaded one's as weightlifting", () => {
    const ids = (description: string, barbell_lift = "") => findRowMovements({ title: "WOD", description, barbell_lift }).map((m) => m.id);
    expect(ids("AMRAP 20 minutes of: 5 pull-ups 10 push-ups 15 squats")).toEqual(["pull-ups", "push-ups", "air-squats"]);
    // A weight vest is not a load on the squat.
    expect(ids("1 mile run 100 pull-ups 300 squats. Wear a vest (14/20 lb).")).toContain("air-squats");
    // A load, an implement, a typed lift or a lift the squat describes keeps the lexicon's reading.
    expect(ids("10 squats (35/50)")).toContain("squat");
    expect(ids("21-15-9 db squats bar-facing burpees")).toContain("squat");
    expect(ids("100 medball squat and pass")).toContain("squat");
    expect(ids("10 bulgarian split squats/leg w/ load")).toContain("squat");
    expect(ids("snatch (full squat) 3-3-3")).toContain("squat");
    expect(ids("10 squats", "Back Squat")).not.toContain("air-squats");
  });

  it("counts a choice of movements as one movement", () => {
    const hits = findMovements("200-m run 40 sit-ups 32/40-cal row, bike, or ski");
    expect(hits.map((m) => [m.id, m.choiceOf])).toEqual([["run", undefined], ["sit-ups", undefined], ["row", 3], ["bike", 3], ["ski-erg", 3]]);
    // Run, sit-ups and one machine: not 80% monostructural.
    expect(classifyMovements(hits).split).toEqual({ M: 66.7, W: 0, G: 33.3 });
    expect(findMovements("accumulate 30-50 ghd hip extensions or good mornings").every((m) => m.choiceOf === 2)).toBe(true);
    expect(findMovements("max-cal row/bike").every((m) => m.choiceOf === 2)).toBe(true);
  });

  it("does not read a list, or a movement also prescribed outright, as a choice", () => {
    // Commas and "and" make a list.
    expect(findMovements("partition the pull-ups, push-ups, and air squats").some((m) => m.choiceOf !== undefined)).toBe(false);
    expect(findMovements("pull-ups, push-ups").some((m) => m.choiceOf !== undefined)).toBe(false);
    // 9/11/2001: "run or row" twice, then "if they start with a row, they finish with a run": both are done.
    expect(findMovements("2001-m run or row 11 deadlifts 2001-m run or row. if athletes start with a row, they finish with a run").some((m) => m.choiceOf !== undefined)).toBe(false);
  });

  it("gives named benchmarks one split each on the sample export, where their RX versions agree", async () => {
    // Measured: before these rules Helen had 2 splits, Diane 3, Nicole 2 and Cindy 2, from easier-version movements and bare squats.
    const parsed = parseRows(await loadSampleRows());
    const splits = (title: string, flag: string) =>
      new Set(parsed.filter((r) => r.titleNorm === title && r.raw.rx_or_scaled === flag).map((r) => JSON.stringify(classifyMovements(r.movements).split)));
    for (const title of ["HELEN", "DIANE", "NICOLE"]) expect(splits(title, "RX").size, title).toBe(1);
    // And, with the bare squat read as air squats, Cindy (0 / 0 / 100) and Loredo, Scaled or RX.
    // A choice of machines counts once, so both Run, Sit, and Machine logs agree ("row, bike, or ski", then "bike or ski").
    for (const title of ["CINDY", "LOREDO", "RUN, SIT, AND MACHINE"]) expect(new Set(parsed.filter((r) => r.titleNorm === title).map((r) => JSON.stringify(classifyMovements(r.movements).split))).size, title).toBe(1);
    // Every RX Murph is a run, pull-ups, push-ups and air squats: "300 Squats" in 2025 no longer reads as a barbell squat.
    for (const r of parsed.filter((x) => x.titleNorm === "MURPH" && x.raw.rx_or_scaled === "RX")) {
      expect(classifyMovements(r.movements).split, r.raw.date).toEqual({ M: 25, W: 0, G: 75 });
    }
  });
});
