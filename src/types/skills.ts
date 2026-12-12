/**
 * What the Skills report needs to know about a movement (docs/reports.md, "Skills report"). It lives on the movement's own lexicon
 * entries (`MovementEntry.skill`), so adding a movement and deciding whether it is a skill are one edit in one file.
 */
export type SkillLevel = "beginner" | "intermediate" | "advanced";

/** One skill: several movement ids can share it ("Pull-ups" counts strict, kipping and butterfly). Defined once, in `SKILLS` in the lexicon. */
export interface SkillRef {
  /** Stable, kebab-case. Every movement id under one skill carries this same ref. */
  key: string;
  /** Shown in the report. May differ from a movement's own label ("Chest-to-bar pull-ups"). */
  label: string;
  level: SkillLevel;
  /**
   * The key of the skill this one is a variant of ("pull-ups" for strict, kipping and butterfly). A child is its own row and its own check,
   * under the parent, which is done when the parent's own movement or any child is. Absent for a top-level skill. One level deep.
   */
  parent?: string;
  /**
   * On a variant: a bare mention of the parent's movement ("pull-ups", "chest-to-bar") counts toward this variant too, because in CrossFit the
   * unnamed version is the kipping one. Reads the log's silence as the sport's default, so the report says so. At most one variant per parent.
   */
  default?: true;
}
