import type { ParsedRow } from "./buildDashboardData";
import { MOVEMENT_LEXICON } from "@/lib/classify/movementLexicon";
import type { Modality } from "@/types/modality";
import type { SkillLevel, SkillRef } from "@/types/skills";

/**
 * The Skills report's list and its checklist (docs/reports.md, "Skills report"): which movements an athlete has done as prescribed.
 *
 * A skill is *done as prescribed* on a date when the athlete has logged, on or before it, a workout flagged RX whose recognized movements
 * include one of the skill's ids. The RX flag belongs to the whole workout (a scaled movement inside an RX workout is invisible), and
 * movements are read from the workout's text by the same classifier every view uses, so a check is the log's claim, not a measurement.
 * A SCALED workout, or one with no flag, never counts. Movements come from `ParsedRow.movements` (barbell_lift first), which for an RX
 * workout whose description spells out several versions (RX, Intermediate, Beginner) are already its RX version's only (`rowMovements` in
 * `buildDashboardData.ts`), because a movement named only in an easier version was not prescribed or done.
 *
 * The list lives on the lexicon's own entries (`MovementEntry.skill`, the `SKILLS` table in `movementLexicon.ts`), and its levels are a
 * judgment, not computed: a level derived from how often a gym's athletes scale a movement would describe that gym's programming.
 * `tests/skills.test.ts` pins that every alias of an id agrees, and that a variant of a listed skill must decide.
 */
export type { SkillLevel };
export const SKILL_LEVELS: readonly SkillLevel[] = ["beginner", "intermediate", "advanced"];
export const SKILL_LEVEL_LABEL: Record<SkillLevel, string> = { beginner: "Beginner", intermediate: "Intermediate", advanced: "Advanced" };

export interface Skill {
  /** Stable, kebab-case. */
  key: string;
  label: string;
  level: SkillLevel;
  /** M, W or G as the lexicon defines them. Every id below has this modality. */
  modality: Modality;
  /** Movement ids (`MOVEMENT_LEXICON`); any one of them counts. A parent's are its own only: its variants' ids count through them. */
  ids: readonly string[];
  /** On a variant: a bare mention of the parent's movement also counts toward it (`SkillRef.default`). */
  default: boolean;
  /** Variants shown under this skill, each its own check (`SkillRef.parent`). Empty for most skills. */
  children: readonly Skill[];
}

export const SKILL_MODALITY_ORDER: readonly Modality[] = ["M", "W", "G"];
const LEVEL_RANK = new Map<SkillLevel, number>(SKILL_LEVELS.map((l, i) => [l, i]));

/**
 * The skills, derived from the lexicon: every entry that carries `skill: SKILLS.x` counts toward that skill, so there is no second list to
 * keep in sync (`MovementEntry.skill`). In display order: modality (M, W, G), then level, then label.
 */
function deriveSkills(): Skill[] {
  const byKey = new Map<string, { ref: SkillRef; modality: Modality; ids: Set<string> }>();
  for (const e of MOVEMENT_LEXICON) {
    if (!e.skill) continue;
    const found = byKey.get(e.skill.key);
    if (found) found.ids.add(e.id);
    else byKey.set(e.skill.key, { ref: e.skill, modality: e.modality, ids: new Set([e.id]) });
  }
  const make = (v: { ref: SkillRef; modality: Modality; ids: Set<string> }, children: Skill[]): Skill => ({
    key: v.ref.key,
    label: v.ref.label,
    level: v.ref.level,
    modality: v.modality,
    ids: [...v.ids],
    default: v.ref.default === true,
    children,
  });
  const entries = [...byKey.values()];
  // A variant is listed under its parent, in the order the lexicon first names it, not at the top level. Its level orders it among its siblings.
  const childrenOf = (key: string): Skill[] =>
    entries
      .filter((v) => v.ref.parent === key)
      .map((v) => make(v, []))
      .sort((a, b) => LEVEL_RANK.get(a.level)! - LEVEL_RANK.get(b.level)! || Number(b.default) - Number(a.default));
  return entries
    .filter((v) => v.ref.parent === undefined)
    .map((v) => make(v, childrenOf(v.ref.key)))
    .sort(
      (a, b) =>
        SKILL_MODALITY_ORDER.indexOf(a.modality) - SKILL_MODALITY_ORDER.indexOf(b.modality) ||
        LEVEL_RANK.get(a.level)! - LEVEL_RANK.get(b.level)! ||
        a.label.localeCompare(b.label)
    );
}

/** The top-level skills: what the report counts. A skill's variants hang off `children` and are never counted a second time. */
export const SKILL_LIST: readonly Skill[] = deriveSkills();
/** Every skill including variants, for anything that looks one up by key or id. */
export const ALL_SKILLS: readonly Skill[] = SKILL_LIST.flatMap((s) => [s, ...s.children]);

/** The first workout behind a check: the earliest RX workout on or before the end that includes the skill. */
interface FirstDone {
  /** YYYY-MM-DD. */
  date: string;
  /** The workout's title as logged. */
  title: string;
}

/**
 * A coach's claim that an athlete has a skill the log does not show yet. It is in-view state, never stored or synced (docs/reports.md,
 * "Overrides"). `date` is YYYY-MM-DD, or null for "the period's end", which follows the period if it moves.
 */
export interface SkillOverride {
  key: string;
  date: string | null;
}

export type CheckState = "none" | "some" | "all";

export interface SkillResult {
  skill: Skill;
  /** The variants' own results, under this one; empty for most skills. A skill with variants is done when its own movement or any variant is. */
  children: SkillResult[];
  first: FirstDone | null;
  /**
   * Set when the coach added this skill and no RX workout through the end backs it. It stands in for `first`, which stays null: a claim has
   * no workout to name. Real evidence wins, so a skill the log shows is never an override.
   */
  override: { date: string } | null;
  /** Done as prescribed before the period's start. Always false for All time, which has no start. */
  before: boolean;
  /** Done as prescribed on or before the period's end. */
  through: boolean;
  /**
   * For a skill with variants, the parent's box is a summary of its variants' (R-31): none, some or all of them checked, as of the end and
   * (`beforeState`) before the start. A skill with no variants is simply none or all. `through` and `before` stay "any".
   */
  throughState: CheckState;
  beforeState: CheckState;
  /** Done for the first time inside the period. */
  isNew: boolean;
}

/** The result and every variant's, flat: for anything that looks a skill up by key. */
/** The boxes that count: a skill with variants is its variants (its own box only summarizes them), any other skill is itself. */
export const leafResults = (results: readonly SkillResult[]): SkillResult[] => results.flatMap((r) => (r.children.length > 0 ? r.children : [r]));

export const flattenResults = (results: readonly SkillResult[]): SkillResult[] => results.flatMap((r) => [r, ...r.children]);

export interface SkillGroup {
  modality: Modality;
  /** Top-level skills; a skill's variants are its `children`. Every count below counts boxes: a skill with variants is its variants. */
  results: SkillResult[];
  total: number;
  done: number;
  newCount: number;
  addedCount: number;
}

export interface SkillsData {
  start: string | null;
  end: string;
  groups: SkillGroup[];
  done: number;
  total: number;
  newCount: number;
  /** Skills counted as done only because the coach added them. Included in `done`. */
  addedCount: number;
  /** Every claim in use, variants included, which `addedCount` does not count when the skill is done by a workout anyway. For the note. */
  claimedCount: number;
  /** The newest workout on or before the end, from the whole log, for the footer's basis. */
  lastLogged: string | null;
}

/**
 * The headline's "newest at" line: the new skills at the highest level any new skill has, in display order, capped at `cap` names with
 * the rest counted in `more`. A fact lifted from the table, not a rating: 12 new Beginner skills and 2 new Advanced ones are different stories.
 * Null when nothing is new.
 */
export function highestNewSkills(data: SkillsData, cap = 3): { level: SkillLevel; labels: string[]; more: number } | null {
  // The boxes that count, so a variant is named, never its parent.
  const fresh = leafResults(data.groups.flatMap((g) => g.results)).filter((r) => r.isNew);
  if (fresh.length === 0) return null;
  const rank = (l: SkillLevel) => SKILL_LEVELS.indexOf(l);
  const level = fresh.reduce((best, r) => (rank(r.skill.level) > rank(best) ? r.skill.level : best), fresh[0]!.skill.level);
  const labels = fresh.filter((r) => r.skill.level === level).map((r) => r.skill.label);
  return { level, labels: labels.slice(0, cap), more: Math.max(0, labels.length - cap) };
}

/**
 * The checklist for a period. `allRows` is `Insights.allRows` (oldest first). A skill's first RX workout on or before `end` decides it:
 * done before the start when that is earlier than the start, new when it falls inside the period. All time (`start` null) has no
 * "before", so nothing is marked new. Dates are passed in, never read from the clock.
 *
 * `overrides` are the coach's claims for skills the log does not show. A claim counts only for a skill with no RX workout through the end
 * (real evidence wins, and the claim is ignored if a workout later backs it), dated on or before the end (nothing after the end counts, as
 * for a workout), and then behaves like a workout on that date: before the start, or new inside the period.
 */
export function buildSkills(allRows: readonly ParsedRow[], start: string | null, end: string, overrides: readonly SkillOverride[] = []): SkillsData {
  const bySkill = new Map<string, Skill[]>();
  for (const s of ALL_SKILLS) for (const id of s.ids) bySkill.set(id, [...(bySkill.get(id) ?? []), s]);
  // A bare mention of a parent's movement ("pull-ups") is also its default variant's: the sport reads the unnamed version as kipping.
  for (const s of SKILL_LIST) {
    const d = s.children.find((c) => c.default);
    if (d) for (const id of s.ids) bySkill.set(id, [...(bySkill.get(id) ?? []), d]);
  }

  const first = new Map<string, FirstDone>();
  let lastLogged: string | null = null;
  for (const r of allRows) {
    const date = r.dateParsed.format("YYYY-MM-DD");
    if (date > end) continue;
    if (lastLogged === null || date > lastLogged) lastLogged = date;
    if (r.raw.rx_or_scaled !== "RX") continue;
    for (const m of r.movements) {
      // A movement offered as one of several choices ("row, bike, or ski") may not be the one done.
      if (m.choiceOf !== undefined) continue;
      for (const s of bySkill.get(m.id) ?? []) {
        if (!first.has(s.key)) first.set(s.key, { date, title: r.raw.title });
      }
    }
  }

  const claimed = new Map<string, string>();
  for (const o of overrides) {
    const date = o.date ?? end;
    if (date <= end && !first.has(o.key)) claimed.set(o.key, date);
  }

  const earliest = <T,>(items: readonly T[], at: (t: T) => string): T | null => items.reduce<T | null>((best, t) => (best === null || at(t) < at(best) ? t : best), null);

  const stateOf = (flags: readonly boolean[]): CheckState => (flags.every(Boolean) ? "all" : flags.some(Boolean) ? "some" : "none");

  const resultFor = (s: Skill): SkillResult => {
    const children = s.children.map(resultFor);
    if (children.length > 0) {
      // A skill with variants is only a summary of them: its box follows theirs, it takes no claim of its own (a coach claims a variant), and
      // the first-done date is the earliest variant's. The boxes that count are the variants'.
      const f = earliest(children.map((c) => c.first).filter((x): x is FirstDone => x !== null), (e) => e.date);
      const dates = children.map((c) => c.first?.date ?? c.override?.date ?? null).filter((d): d is string => d !== null);
      const date = dates.length > 0 ? dates.reduce((a, b) => (a < b ? a : b)) : null;
      const before = children.some((c) => c.before);
      return {
        skill: s,
        children,
        first: f,
        override: null,
        before,
        through: children.some((c) => c.through),
        beforeState: stateOf(children.map((c) => c.before)),
        throughState: stateOf(children.map((c) => c.through)),
        isNew: date !== null && start !== null && !before,
      };
    }
    const f = first.get(s.key) ?? null;
    const claim = f === null ? claimed.get(s.key) ?? null : null;
    const date = f?.date ?? claim;
    const before = date !== null && start !== null && date < start;
    const through = date !== null;
    return {
      skill: s,
      children,
      first: f,
      override: claim === null ? null : { date: claim },
      before,
      through,
      beforeState: before ? "all" : "none",
      throughState: through ? "all" : "none",
      isNew: through && start !== null && !before,
    };
  };

  const groups: SkillGroup[] = SKILL_MODALITY_ORDER.map((modality) => {
    const results = SKILL_LIST.filter((s) => s.modality === modality)
      .map(resultFor)
      .sort((a, b) => LEVEL_RANK.get(a.skill.level)! - LEVEL_RANK.get(b.skill.level)! || SKILL_LIST.indexOf(a.skill) - SKILL_LIST.indexOf(b.skill));
    // Every count is of boxes (leaves): a skill with variants counts as its variants, so each checkbox on the sheet is one unit.
    const boxes = leafResults(results);
    return { modality, results, total: boxes.length, done: boxes.filter((r) => r.through).length, newCount: boxes.filter((r) => r.isNew).length, addedCount: boxes.filter((r) => r.override).length };
  });

  return {
    start,
    end,
    groups,
    done: groups.reduce((n, g) => n + g.done, 0),
    total: groups.reduce((n, g) => n + g.total, 0),
    newCount: groups.reduce((n, g) => n + g.newCount, 0),
    addedCount: groups.reduce((n, g) => n + g.addedCount, 0),
    claimedCount: flattenResults(groups.flatMap((g) => g.results)).filter((r) => r.override).length,
    lastLogged,
  };
}
