import { beforeAll, describe, expect, it } from "vitest";
import { buildInsights, type Insights } from "@/lib/analytics/buildInsights";
import { hasVersions, rxVersionText } from "@/lib/analytics/rxVersion";
import { findRowMovements } from "@/lib/classify/classifyModality";
import { ALL_SKILLS, SKILL_LEVELS, SKILL_LIST, SKILL_MODALITY_ORDER, buildSkills, flattenResults, highestNewSkills, leafResults } from "@/lib/analytics/skills";
import { MOVEMENT_FAMILIES } from "@/lib/classify/movementFamilies";
import { MOVEMENT_LEXICON } from "@/lib/classify/movementLexicon";
import { workoutRow } from "./fixtures/rows";
import { loadSampleRows } from "./fixtures/sampleRows";

const entriesById = new Map<string, typeof MOVEMENT_LEXICON[number][]>();
for (const e of MOVEMENT_LEXICON) entriesById.set(e.id, [...(entriesById.get(e.id) ?? []), e]);

describe("the skills on the lexicon", () => {
  it("is derived from the lexicon, so there is one list: every skill id is a lexicon id carrying that skill", () => {
    for (const s of SKILL_LIST) {
      expect(s.ids.length, s.key).toBeGreaterThan(0);
      for (const id of s.ids) for (const e of entriesById.get(id)!) expect(e.skill?.key, `${id} (${e.phrase})`).toBe(s.key);
    }
  });

  it("nests a variant under its skill once, never at the top level, and counts the top level only", () => {
    const pull = SKILL_LIST.find((s) => s.key === "pull-ups")!;
    expect(pull.children.map((c) => c.key)).toEqual(["kipping-pull-ups", "strict-pull-ups", "butterfly-pull-ups"]);
    expect(pull.children.map((c) => c.level)).toEqual(["intermediate", "intermediate", "advanced"]);
    expect(pull.ids).toEqual(["pull-ups"]);
    for (const c of pull.children) {
      expect(SKILL_LIST.some((s) => s.key === c.key)).toBe(false);
      expect(c.children).toEqual([]);
      expect(c.modality).toBe(pull.modality);
    }
    // Every variant names a parent that exists, and none is nested more than one level.
    for (const e of MOVEMENT_LEXICON) if (e.skill?.parent) expect(SKILL_LIST.some((s) => s.key === e.skill!.parent), e.skill.key).toBe(true);
    const c2b = SKILL_LIST.find((s) => s.key === "chest-to-bar")!;
    expect(c2b.children.map((c) => [c.key, c.level])).toEqual([["kipping-chest-to-bar", "intermediate"], ["strict-chest-to-bar", "advanced"], ["butterfly-chest-to-bar", "advanced"]]);
    // A bare mention counts toward one variant of a parent at most: the kipping one.
    for (const s of SKILL_LIST) expect(s.children.filter((c) => c.default).length, s.key).toBeLessThanOrEqual(1);
    expect(ALL_SKILLS.filter((s) => s.default).map((s) => s.key).sort()).toEqual(["kipping-bar-muscle-ups", "kipping-chest-to-bar", "kipping-handstand-push-ups", "kipping-knees-to-elbows", "kipping-muscle-ups", "kipping-pull-ups", "kipping-toes-to-bar"]);
    expect(c2b.ids).toEqual(["chest-to-bar"]);
    const t2b = SKILL_LIST.find((s) => s.key === "toes-to-bar")!;
    expect(t2b.children.map((c) => [c.key, c.level])).toEqual([["kipping-toes-to-bar", "intermediate"], ["strict-toes-to-bar", "advanced"]]);
    expect(t2b.ids).toEqual(["toes-to-bar"]);
    expect(new Set(ALL_SKILLS.map((s) => s.label)).size).toBe(ALL_SKILLS.length);
  });

  it("gives every alias of one movement the same skill decision, so a line cannot disagree with its siblings", () => {
    for (const [id, entries] of entriesById) {
      const first = entries[0]!.skill;
      for (const e of entries) expect(e.skill, `${id} (${e.phrase})`).toBe(first);
    }
  });

  it("gives every movement of one skill the skill's modality, and one label and level per skill key", () => {
    for (const s of SKILL_LIST) for (const id of s.ids) for (const e of entriesById.get(id)!) expect(e.modality, `${s.key}: ${id}`).toBe(s.modality);
    const refs = new Map<string, unknown>();
    for (const e of MOVEMENT_LEXICON) {
      if (!e.skill) continue;
      const seen = refs.get(e.skill.key);
      if (seen) expect(e.skill, e.skill.key).toBe(seen);
      refs.set(e.skill.key, e.skill);
    }
    expect(new Set(SKILL_LIST.map((s) => s.label)).size).toBe(SKILL_LIST.length);
  });

  it("makes a variant of a listed skill decide: a movement in a family with a skill says skill or null, never nothing", () => {
    // Without this, a new movement added to a family (a new muscle-up variant) would silently not count toward the skill it belongs to.
    const skillIds = new Set(ALL_SKILLS.flatMap((s) => s.ids));
    const undecided: string[] = [];
    for (const family of MOVEMENT_FAMILIES) {
      if (!family.members.some((m) => skillIds.has(m))) continue;
      for (const id of family.members) if (entriesById.get(id)?.[0]?.skill === undefined) undecided.push(`${id} (in the ${family.id} family)`);
    }
    expect(undecided, `decide with skill: SKILLS.x or skill: null on each entry of: ${undecided.join(", ")}`).toEqual([]);
  });

  it("uses only the three named levels, and offers each of W and G at every level", () => {
    for (const s of SKILL_LIST) expect(SKILL_LEVELS).toContain(s.level);
    for (const m of ["W", "G"] as const) {
      for (const level of SKILL_LEVELS) expect(SKILL_LIST.some((s) => s.modality === m && s.level === level), `${m} ${level}`).toBe(true);
    }
    // M has no Advanced skill, by decision (docs/reports.md): the lexicon's monostructural movements have none.
    expect(SKILL_LIST.some((s) => s.modality === "M" && s.level === "advanced")).toBe(false);
  });

  it("lists skills by modality, then level, then label", () => {
    const rank = (s: (typeof SKILL_LIST)[number]) => [SKILL_MODALITY_ORDER.indexOf(s.modality), SKILL_LEVELS.indexOf(s.level)];
    for (let i = 1; i < SKILL_LIST.length; i++) {
      const [pm, pl] = rank(SKILL_LIST[i - 1]!);
      const [cm, cl] = rank(SKILL_LIST[i]!);
      expect(pm! < cm! || (pm === cm && (pl! < cl! || (pl === cl && SKILL_LIST[i - 1]!.label.localeCompare(SKILL_LIST[i]!.label) <= 0)))).toBe(true);
    }
  });
});

describe("buildSkills", () => {
  let all: Insights;
  beforeAll(async () => {
    all = buildInsights(await loadSampleRows());
  });

  /** A small log of hand-made rows through the real pipeline. */
  const log = (rows: ReturnType<typeof workoutRow>[]) => buildInsights(rows).allRows;
  const row = (date: string, title: string, description: string, rx: string) => workoutRow({ date, title, description, rx_or_scaled: rx });

  it("checks a skill only for a workout flagged RX, and never for a scaled or unflagged one", () => {
    const rows = log([
      row("01/10/2025", "A", "10 Pull-ups", "SCALED"),
      row("01/12/2025", "B", "10 Toes-to-bar", ""),
      row("01/14/2025", "C", "10 Chest-to-bar", "RX"),
    ]);
    const d = buildSkills(rows, null, "2025-12-31");
    const result = (key: string) => d.groups.flatMap((g) => g.results).find((r) => r.skill.key === key)!;
    expect(result("pull-ups").through).toBe(false);
    expect(result("toes-to-bar").through).toBe(false);
    expect(result("chest-to-bar").through).toBe(true);
    expect(result("chest-to-bar").first).toEqual({ date: "2025-01-14", title: "C" });
  });

  it("never checks a movement offered only as one of several choices", () => {
    // "row, bike, or ski": the athlete did one of them, and the log does not say which.
    const rows = log([row("02/01/2025", "Machines", "AMRAP 10: 20-cal row, bike, or ski", "RX"), row("03/01/2025", "Bike", "20-cal bike", "RX")]);
    const results = buildSkills(rows, null, "2025-12-31").groups.flatMap((g) => g.results);
    expect(results.find((r) => r.skill.key === "row")!.through).toBe(false);
    expect(results.find((r) => r.skill.key === "bike")!.first).toEqual({ date: "2025-03-01", title: "Bike" });
  });

  it("takes the earliest RX workout as the first, and counts any of a skill's movements", () => {
    const rows = log([
      row("03/01/2025", "Later", "5 Strict pull-ups", "RX"),
      row("02/01/2025", "Earlier", "5 Kipping pull-ups", "RX"),
    ]);
    const pull = buildSkills(rows, null, "2025-12-31").groups.flatMap((g) => g.results).find((r) => r.skill.key === "pull-ups")!;
    expect(pull.first).toEqual({ date: "2025-02-01", title: "Earlier" });
  });

  it("marks a skill done before the start, new inside the period, or not yet, and counts nothing after the end", () => {
    const rows = log([
      row("01/10/2025", "Old", "10 Pull-ups", "RX"),
      row("03/10/2025", "Inside", "5 Toes-to-bar", "RX"),
      row("08/10/2025", "After", "5 Chest-to-bar", "RX"),
    ]);
    const d = buildSkills(rows, "2025-02-01", "2025-06-30");
    const result = (key: string) => d.groups.flatMap((g) => g.results).find((r) => r.skill.key === key)!;
    expect(result("pull-ups")).toMatchObject({ before: true, through: true, isNew: false });
    expect(result("toes-to-bar")).toMatchObject({ before: false, through: true, isNew: true });
    expect(result("chest-to-bar")).toMatchObject({ before: false, through: false, isNew: false, first: null });
    expect(d.newCount).toBe(1);
    expect(d.lastLogged).toBe("2025-03-10");
  });

  it("names the new skills at the highest level any new skill has, capped, and nothing when none is new", () => {
    const rows = log([
      row("03/01/2025", "Pull", "10 Pull-ups", "RX"),
      row("03/02/2025", "T2B", "5 Toes-to-bar", "RX"),
      row("03/03/2025", "Back squat", "5 Back squat", "RX"),
      row("03/04/2025", "Muscle", "3 Ring muscle-ups", "RX"),
      row("03/05/2025", "Snatch", "3 Snatch", "RX"),
      row("03/06/2025", "Clean", "3 Clean", "RX"),
      row("03/07/2025", "Pistol", "3 Pistols", "RX"),
    ]);
    const top = highestNewSkills(buildSkills(rows, "2025-02-01", "2025-06-30"), 3)!;
    expect(top.level).toBe("advanced");
    expect(top.labels).toHaveLength(3);
    expect(top.more).toBe(1);
    // The same log with the period starting after it: nothing is new.
    expect(highestNewSkills(buildSkills(rows, "2025-04-01", "2025-06-30"))).toBeNull();
    // All time has no start, so nothing is new either.
    expect(highestNewSkills(buildSkills(rows, null, "2025-06-30"))).toBeNull();
  });

  it("reads only the RX version of a workout that spells out several, so an easier version's movement is not credited", () => {
    const rows = log([
      row("04/20/2025", "10 Rounds", "- RX -10 rounds for time:1 legless rope climb200-m row- INTERMEDIATE -10 rounds for time:1 rope climb200-m row- BEGINNER -10 rounds for time:3 pull-to-stands150-m row", "RX"),
      row("05/02/2025", "Cindy", "- RX -AMRAP 20:5 pull-ups10 push-ups15 air squats- INTERMEDIATE - Same as Rxd- BEGINNER -Every 2:00 x 10 rounds:5 ring rows10 knee push-ups15 air squats", "RX"),
    ]);
    const d = buildSkills(rows, null, "2025-12-31");
    const result = (key: string) => d.groups.flatMap((g) => g.results).find((r) => r.skill.key === key)!;
    expect(result("legless-rope-climbs").through).toBe(true);
    expect(result("rope-climbs").through).toBe(false);
    expect(result("pull-ups").through).toBe(true);
    expect(result("ring-rows").through).toBe(false);
  });

  it("still reads a workout with no versions from its own movements, and a SCALED one not at all", () => {
    const rows = log([
      row("01/10/2025", "Plain", "10 Pull-ups", "RX"),
      row("01/12/2025", "Scaled versions", "- RX -5 muscle-ups- BEGINNER -5 ring rows", "SCALED"),
    ]);
    const d = buildSkills(rows, null, "2025-12-31");
    const result = (key: string) => d.groups.flatMap((g) => g.results).find((r) => r.skill.key === key)!;
    expect(result("pull-ups").through).toBe(true);
    expect(result("ring-muscle-ups").through).toBe(false);
    expect(result("ring-rows").through).toBe(false);
  });

  describe("variants under a parent skill (Pull-ups)", () => {
    const find = (d: ReturnType<typeof buildSkills>, key: string) => flattenResults(d.groups.flatMap((g) => g.results)).find((r) => r.skill.key === key)!;

    it("checks the variant its own name says, and the parent through it, on the earliest of them", () => {
      const rows = log([row("03/01/2025", "Later", "5 Butterfly pull-ups", "RX"), row("02/01/2025", "Earlier", "5 Kipping pull-ups", "RX")]);
      const d = buildSkills(rows, null, "2025-12-31");
      expect(find(d, "kipping-pull-ups")).toMatchObject({ through: true, first: { date: "2025-02-01", title: "Earlier" } });
      expect(find(d, "butterfly-pull-ups")).toMatchObject({ through: true, first: { date: "2025-03-01", title: "Later" } });
      expect(find(d, "strict-pull-ups")).toMatchObject({ through: false, first: null });
      expect(find(d, "pull-ups")).toMatchObject({ through: true, first: { date: "2025-02-01", title: "Earlier" } });
    });

    it("reads a bare pull-up as kipping, the sport's default, and as no other variant", () => {
      const d = buildSkills(log([row("02/01/2025", "Plain", "10 Pull-ups", "RX")]), null, "2025-12-31");
      expect(find(d, "pull-ups")).toMatchObject({ through: true, first: { date: "2025-02-01", title: "Plain" } });
      expect(find(d, "kipping-pull-ups")).toMatchObject({ through: true, first: { date: "2025-02-01", title: "Plain" } });
      for (const k of ["strict-pull-ups", "butterfly-pull-ups"]) expect(find(d, k).through, k).toBe(false);
    });

    it("does not read a named variant as the default: a strict pull-up is not a kipping one", () => {
      const d = buildSkills(log([row("02/01/2025", "S", "5 Strict pull-ups", "RX")]), null, "2025-12-31");
      expect(find(d, "strict-pull-ups").through).toBe(true);
      expect(find(d, "kipping-pull-ups").through).toBe(false);
      expect(find(d, "pull-ups").through).toBe(true);
    });

    it("implies nothing between variants: a butterfly pull-up does not check a kipping one", () => {
      const d = buildSkills(log([row("02/01/2025", "B", "5 Butterfly pull-ups", "RX")]), null, "2025-12-31");
      expect(find(d, "kipping-pull-ups").through).toBe(false);
    });

    it("counts each variant's box once, and the parent's box is only their summary", () => {
      const leaves = ALL_SKILLS.filter((s) => s.children.length === 0).length;
      const one = buildSkills(log([row("01/01/2025", "x", "5 Back squat", "RX"), row("02/01/2025", "a", "5 Strict pull-ups", "RX")]), null, "2025-12-31");
      const all = buildSkills(log([row("01/01/2025", "x", "5 Back squat", "RX"), row("02/01/2025", "a", "5 Strict pull-ups", "RX"), row("02/02/2025", "b", "5 Kipping pull-ups", "RX"), row("02/03/2025", "c", "5 Butterfly pull-ups", "RX")]), null, "2025-12-31");
      expect(all.total).toBe(leaves);
      expect(all.done - one.done).toBe(2);
      expect(find(one, "pull-ups")).toMatchObject({ throughState: "some", through: true });
      expect(find(all, "pull-ups").throughState).toBe("all");
    });

    it("shows a parent's box as none, some or all of its variants, before the start and through the end", () => {
      const none = buildSkills(log([row("01/01/2025", "x", "5 Back squat", "RX")]), "2025-02-01", "2025-12-31");
      expect(find(none, "pull-ups")).toMatchObject({ beforeState: "none", throughState: "none" });
      const kippingOnly = buildSkills(log([row("01/10/2025", "k", "5 Kipping pull-ups", "RX")]), "2025-02-01", "2025-12-31");
      expect(find(kippingOnly, "pull-ups")).toMatchObject({ beforeState: "some", throughState: "some", through: true });
      // Strict and butterfly arrive inside the period: through the end it is all, but before the start only kipping was done.
      const grown = buildSkills(log([row("01/10/2025", "k", "5 Kipping pull-ups", "RX"), row("03/01/2025", "s", "5 Strict pull-ups", "RX"), row("04/01/2025", "b", "5 Butterfly pull-ups", "RX")]), "2025-02-01", "2025-12-31");
      expect(find(grown, "pull-ups")).toMatchObject({ beforeState: "some", throughState: "all" });
      // A skill with no variants is none or all.
      expect(find(kippingOnly, "toes-to-bar").throughState).toBe("none");
      expect(find(kippingOnly, "kipping-pull-ups").throughState).toBe("all");
    });

    it("is new in a period through its variant, and names the variant, not the parent, as the newest", () => {
      const rows = log([row("03/01/2025", "B", "5 Butterfly pull-ups", "RX")]);
      const d = buildSkills(rows, "2025-02-01", "2025-06-30");
      expect(find(d, "butterfly-pull-ups").isNew).toBe(true);
      expect(d.newCount).toBe(1);
      expect(highestNewSkills(d)).toMatchObject({ level: "advanced", labels: ["Butterfly pull-ups"] });
    });

    it("lets a coach claim a variant, which counts one added box and moves the parent to partly done; a claim on the parent itself is not taken", () => {
      const rows = log([row("01/01/2025", "x", "5 Back squat", "RX")]);
      const viaVariant = buildSkills(rows, null, "2025-12-31", [{ key: "butterfly-pull-ups", date: null }]);
      expect(find(viaVariant, "butterfly-pull-ups").override).toEqual({ date: "2025-12-31" });
      expect(find(viaVariant, "pull-ups")).toMatchObject({ through: true, throughState: "some", first: null, override: null });
      expect(find(viaVariant, "kipping-pull-ups").through).toBe(false);
      expect(viaVariant.addedCount).toBe(1);
      const viaParent = buildSkills(rows, null, "2025-12-31", [{ key: "pull-ups", date: null }]);
      expect(find(viaParent, "pull-ups")).toMatchObject({ throughState: "none", through: false });
      expect(viaParent.addedCount).toBe(0);
    });

    it("nests chest-to-bar the same way: a bare one is kipping, a strict or butterfly one is only its own", () => {
      const bare = buildSkills(log([row("02/01/2025", "a", "5 Chest-to-bar pull-ups", "RX")]), null, "2025-12-31");
      expect(find(bare, "chest-to-bar").through).toBe(true);
      expect(find(bare, "kipping-chest-to-bar").through).toBe(true);
      expect(find(bare, "strict-chest-to-bar").through).toBe(false);
      expect(find(bare, "butterfly-chest-to-bar").through).toBe(false);
      const fly = buildSkills(log([row("02/01/2025", "f", "5 Butterfly chest-to-bar", "RX")]), null, "2025-12-31");
      expect(find(fly, "butterfly-chest-to-bar").through).toBe(true);
      expect(find(fly, "chest-to-bar").through).toBe(true);
      expect(find(fly, "kipping-chest-to-bar").through).toBe(false);
      const strict = buildSkills(log([row("02/01/2025", "b", "5 Strict chest-to-bar", "RX")]), null, "2025-12-31");
      expect(find(strict, "chest-to-bar").through).toBe(true);
      expect(find(strict, "strict-chest-to-bar").through).toBe(true);
      expect(find(strict, "kipping-chest-to-bar").through).toBe(false);
    });

    it("nests knees-to-elbows and each muscle-up the same way: a bare one is kipping, a bare muscle-up is a ring one, strict is its own", () => {
      const k2e = buildSkills(log([row("02/01/2025", "a", "15 Knees-to-elbows", "RX")]), null, "2025-12-31");
      expect(find(k2e, "knees-to-elbows").throughState).toBe("some");
      expect(find(k2e, "kipping-knees-to-elbows").through).toBe(true);
      expect(find(k2e, "strict-knees-to-elbows").through).toBe(false);
      const strictK2e = buildSkills(log([row("02/01/2025", "b", "5 Strict knees-to-elbows", "RX")]), null, "2025-12-31");
      expect(find(strictK2e, "strict-knees-to-elbows").through).toBe(true);
      expect(find(strictK2e, "kipping-knees-to-elbows").through).toBe(false);

      const bare = buildSkills(log([row("02/01/2025", "c", "3 Muscle-ups", "RX")]), null, "2025-12-31");
      expect(find(bare, "ring-muscle-ups").throughState).toBe("some");
      expect(find(bare, "kipping-muscle-ups").through).toBe(true);
      expect(find(bare, "strict-muscle-ups").through).toBe(false);
      for (const k of ["bar-muscle-ups", "kipping-bar-muscle-ups", "strict-bar-muscle-ups"]) expect(find(bare, k).through, k).toBe(false);

      const bar = buildSkills(log([row("02/01/2025", "d", "10 Bar muscle-ups", "RX")]), null, "2025-12-31");
      expect(find(bar, "bar-muscle-ups").throughState).toBe("some");
      expect(find(bar, "kipping-bar-muscle-ups").through).toBe(true);
      for (const k of ["ring-muscle-ups", "kipping-muscle-ups", "strict-bar-muscle-ups"]) expect(find(bar, k).through, k).toBe(false);

      const strictBar = buildSkills(log([row("02/01/2025", "e", "3 Strict bar muscle-ups", "RX")]), null, "2025-12-31");
      expect(find(strictBar, "strict-bar-muscle-ups").through).toBe(true);
      expect(find(strictBar, "kipping-bar-muscle-ups").through).toBe(false);

      // An explicit "ring" with a style names that ring variant, and is not left as a bare ring muscle-up plus a stray word.
      const ringStrict = buildSkills(log([row("02/01/2025", "f", "3 Strict ring muscle-ups", "RX")]), null, "2025-12-31");
      expect(find(ringStrict, "strict-muscle-ups").through).toBe(true);
      expect(find(ringStrict, "kipping-muscle-ups").through).toBe(false);
    });

    it("nests handstand push-ups: a bare one is kipping, strict and freestanding are their own, and deficit, chest-to-wall, walk and hold are not variants", () => {
      const hspu = SKILL_LIST.find((s) => s.key === "handstand-push-ups")!;
      expect(hspu.children.map((c) => [c.key, c.level])).toEqual([["kipping-handstand-push-ups", "intermediate"], ["strict-handstand-push-ups", "advanced"], ["freestanding-handstand-push-ups", "advanced"]]);
      const bare = buildSkills(log([row("02/01/2025", "a", "10 Handstand push-ups", "RX")]), null, "2025-12-31");
      expect(find(bare, "handstand-push-ups").throughState).toBe("some");
      expect(find(bare, "kipping-handstand-push-ups").through).toBe(true);
      for (const k of ["strict-handstand-push-ups", "freestanding-handstand-push-ups"]) expect(find(bare, k).through, k).toBe(false);
      const strict = buildSkills(log([row("02/01/2025", "b", "5 Strict HSPU", "RX")]), null, "2025-12-31");
      expect(find(strict, "strict-handstand-push-ups").through).toBe(true);
      expect(find(strict, "kipping-handstand-push-ups").through).toBe(false);
      const free = buildSkills(log([row("02/01/2025", "c", "3 Freestanding handstand push-ups", "RX")]), null, "2025-12-31");
      expect(find(free, "freestanding-handstand-push-ups").through).toBe(true);
      expect(find(free, "strict-handstand-push-ups").through).toBe(false);
      const others = buildSkills(log([row("02/01/2025", "d", "5 Deficit handstand push-ups, 5 chest-to-wall handstand push-ups, 20 ft handstand walk, 30 sec handstand hold", "RX")]), null, "2025-12-31");
      expect(find(others, "handstand-push-ups").throughState).toBe("none");
      expect(find(others, "handstand-walk").through).toBe(true);
      expect(find(others, "handstand-hold").through).toBe(true);
    });

    it("nests toes-to-bar the same way: a bare one is kipping, a strict one is only its own, and toes-to-rings is not a variant", () => {
      const bare = buildSkills(log([row("02/01/2025", "a", "15 Toes-to-bar", "RX")]), null, "2025-12-31");
      expect(find(bare, "toes-to-bar").throughState).toBe("some");
      expect(find(bare, "kipping-toes-to-bar").through).toBe(true);
      expect(find(bare, "strict-toes-to-bar").through).toBe(false);
      const strict = buildSkills(log([row("02/01/2025", "b", "10 strict toes-to-bars", "RX")]), null, "2025-12-31");
      expect(find(strict, "strict-toes-to-bar").through).toBe(true);
      expect(find(strict, "kipping-toes-to-bar").through).toBe(false);
      const rings = buildSkills(log([row("02/01/2025", "c", "10 Toes-to-rings", "RX")]), null, "2025-12-31");
      expect(find(rings, "toes-to-bar").through).toBe(false);
    });

    it("lets evidence win over a claim on the parent when a variant was logged", () => {
      const rows = log([row("02/01/2025", "K", "5 Kipping pull-ups", "RX")]);
      const d = buildSkills(rows, null, "2025-12-31", [{ key: "pull-ups", date: "2020-01-01" }]);
      expect(find(d, "pull-ups")).toMatchObject({ override: null, first: { date: "2025-02-01", title: "K" } });
      expect(d.addedCount).toBe(0);
    });
  });

  describe("overrides (a coach's claim for a skill the log does not show)", () => {
    const rows = () => log([row("01/10/2025", "Old", "10 Pull-ups", "RX")]);
    const find = (d: ReturnType<typeof buildSkills>, key: string) => d.groups.flatMap((g) => g.results).find((r) => r.skill.key === key)!;

    it("counts a claim as done, with no workout behind it, dated at the period's end unless given a date", () => {
      const d = buildSkills(rows(), "2025-02-01", "2025-06-30", [{ key: "pistols", date: null }]);
      expect(find(d, "pistols")).toMatchObject({ first: null, override: { date: "2025-06-30" }, before: false, through: true, isNew: true });
      expect(d.addedCount).toBe(1);
      expect(d.newCount).toBe(1);
      expect(d.done).toBe(buildSkills(rows(), "2025-02-01", "2025-06-30").done + 1);
    });

    it("lets a dated claim fall before the start, so it is not new", () => {
      const d = buildSkills(rows(), "2025-02-01", "2025-06-30", [{ key: "pistols", date: "2025-01-05" }]);
      expect(find(d, "pistols")).toMatchObject({ before: true, through: true, isNew: false });
      expect(d.newCount).toBe(0);
    });

    it("never overrides evidence: a skill the log shows keeps its workout and is not counted as added", () => {
      const d = buildSkills(rows(), null, "2025-12-31", [{ key: "pull-ups", date: "2020-01-01" }]);
      expect(find(d, "pull-ups")).toMatchObject({ first: { date: "2025-01-10", title: "Old" }, override: null });
      expect(d.addedCount).toBe(0);
    });

    it("ignores a claim dated after the end, as it ignores a workout after the end", () => {
      const d = buildSkills(rows(), null, "2025-06-30", [{ key: "pistols", date: "2025-09-01" }]);
      expect(find(d, "pistols")).toMatchObject({ override: null, through: false });
      expect(d.addedCount).toBe(0);
    });

    it("follows the period's end for a claim with no date, and changes nothing without claims", () => {
      expect(find(buildSkills(rows(), null, "2025-03-01", [{ key: "snatch", date: null }]), "snatch").override).toEqual({ date: "2025-03-01" });
      expect(buildSkills(rows(), null, "2025-12-31", [])).toEqual(buildSkills(rows(), null, "2025-12-31"));
    });
  });

  it("dates Ski erg from a ski workout, not a choice of machines, on the sample export", () => {
    // Measured: "32/40-cal row, bike, or ski" (Apr 30, 2025) checked it before choices were read as choices.
    const ski = buildSkills(all.allRows, null, "2026-12-31").groups.flatMap((g) => g.results).find((r) => r.skill.key === "ski-erg")!;
    expect(ski.first).toEqual({ date: "2026-04-14", title: "Ski 1000m" });
  });

  it("never names, as the workout behind a check, one whose RX version lacks the skill", () => {
    const d = buildSkills(all.allRows, null, "2026-09-11");
    // What can stand behind a check: the skill's own movements, its variants' (a skill with variants is done through them), and for a default
    // variant the parent's bare movement.
    const parentOf = new Map(SKILL_LIST.flatMap((s) => s.children.map((c) => [c.key, s] as const)));
    const bySkill = new Map(ALL_SKILLS.map((s) => [s.key, new Set([...s.ids, ...s.children.flatMap((c) => c.ids), ...(s.default ? parentOf.get(s.key)!.ids : [])])]));
    for (const r of flattenResults(d.groups.flatMap((g) => g.results))) {
      if (!r.first) continue;
      const row = all.allRows.find((x) => x.dateParsed.format("YYYY-MM-DD") === r.first!.date && x.raw.title === r.first!.title && x.raw.rx_or_scaled === "RX")!;
      const text = hasVersions(row.raw.description) ? rxVersionText(row.raw.description) : row.raw.description;
      const ids = findRowMovements({ title: row.raw.title, description: text, barbell_lift: row.raw.barbell_lift }).map((m) => m.id);
      expect(ids.some((id) => bySkill.get(r.skill.key)!.has(id)), `${r.skill.key} via ${r.first.title}`).toBe(true);
    }
  });

  it("treats the start day as inside the period, and has no 'before' or 'new' for all time", () => {
    const rows = log([row("02/01/2025", "On the day", "10 Pull-ups", "RX")]);
    const onStart = buildSkills(rows, "2025-02-01", "2025-06-30").groups.flatMap((g) => g.results).find((r) => r.skill.key === "pull-ups")!;
    expect(onStart).toMatchObject({ before: false, isNew: true });
    const allTime = buildSkills(rows, null, "2025-06-30").groups.flatMap((g) => g.results).find((r) => r.skill.key === "pull-ups")!;
    expect(allTime).toMatchObject({ before: false, through: true, isNew: false });
  });

  it("groups M, W and G in that order, each by level, with counts that add up", () => {
    // The sample athlete has every listed skill by the end of the log, so a mid-log end is where some are still open.
    const d = buildSkills(all.allRows, "2023-01-01", "2023-12-31");
    expect(d.groups.map((g) => g.modality)).toEqual([...SKILL_MODALITY_ORDER]);
    for (const g of d.groups) {
      const ranks = g.results.map((r) => SKILL_LEVELS.indexOf(r.skill.level));
      expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
      expect(g.done).toBe(leafResults(g.results).filter((r) => r.through).length);
      expect(g.total).toBe(leafResults(g.results).length);
    }
    expect(d.done).toBe(d.groups.reduce((n, g) => n + g.done, 0));
    expect(d.total).toBe(ALL_SKILLS.filter((s) => s.children.length === 0).length);
    expect(d.done).toBeGreaterThan(0);
    expect(d.done).toBeLessThan(d.total);
  });

  it("finds, on the sample, only skills whose first RX workout is real: every check names a workout flagged RX", () => {
    const d = buildSkills(all.allRows, null, "2026-09-11");
    for (const r of d.groups.flatMap((g) => g.results)) {
      if (!r.first) continue;
      const hit = all.allRows.find((row) => row.dateParsed.format("YYYY-MM-DD") === r.first!.date && row.raw.title === r.first!.title && row.raw.rx_or_scaled === "RX");
      expect(hit, r.skill.key).toBeDefined();
    }
  });

  it("is never more than it was: a later end can only add checks", () => {
    const early = buildSkills(all.allRows, null, "2024-06-30");
    const late = buildSkills(all.allRows, null, "2026-09-11");
    expect(late.done).toBeGreaterThanOrEqual(early.done);
    const doneEarly = new Set(early.groups.flatMap((g) => g.results).filter((r) => r.through).map((r) => r.skill.key));
    for (const r of late.groups.flatMap((g) => g.results)) if (doneEarly.has(r.skill.key)) expect(r.through).toBe(true);
  });
});
