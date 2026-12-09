import type { TrendHalves } from "./dashboard";
// Shapes for the M/W/G modality classifier.
//
// Unlike the 10 GPP domains — which are independent yes/no tags — the three
// modalities are a PROPORTIONAL split of a single workout. A thruster/pull-up
// couplet is part Weightlifting, part Gymnastics, and the shares sum to 100.
//
// This is new work for Swift; no Python reference exists. Canonical CrossFit
// semantics: M is monostructural only. Fran is 50 W / 50 G / 0 M.

/** Order drives tab display. */
export const MODALITY_LIST = ["M", "W", "G"] as const;

export type Modality = (typeof MODALITY_LIST)[number];

/**
 * One name per modality, used for its tab, page title, key, tooltip and copy alike. M is "Cardio", the word athletes use for it; it
 * had also been "Metabolic Conditioning" as a page title and "metabolic conditioning" in copy, several names for one thing.
 * "Monostructural" was tried and reverted: it is the textbook term, not how CrossFitters talk, and it read as jargon.
 *
 * The Cardiovascular/Respiratory Endurance domain's tab is also "Cardio", on purpose. The two sit under different group headers in
 * Training's tab row (Domains, Modalities), which is what tells a tag from a share there, and a key always pairs the word with its
 * letter ("M · Cardio"). tests/sectionNav.test.tsx pins both.
 */
export const MODALITY_NAMES: Record<Modality, string> = {
  M: "Cardio",
  W: "Weightlifting",
  G: "Gymnastics",
};

export const MODALITY_SHORT_LABELS: Record<Modality, string> = {
  M: "Cardio",
  W: "Weightlifting",
  G: "Gymnastics",
};

export const MODALITY_BLURBS: Record<Modality, string> = {
  M:
    "Monostructural cardio — the long-cycle engine work that moves you through space at a steady pattern: running, rowing, biking, skiing, jumping rope. In CrossFit terms this is the \"M\" of M/W/G, and it counts only the movement itself, not how hard a workout feels. A brutal thruster couplet is punishing metabolic work, but it is scored here as weightlifting and gymnastics, because that is what you were actually doing.",
  W:
    "Moving an external load — barbells, dumbbells, kettlebells, wall balls, sandbags, and carries. Everything from a max-effort single to a light barbell cycled for reps in a metcon. If the weight is separate from your body and you are moving it, it lands here.",
  G:
    "Moving your own bodyweight through space — pull-ups, push-ups, dips, muscle-ups, handstand work, toes-to-bar, burpees, box jumps, air squats, pistols, rope climbs, and core work. No external load: the resistance is you.",
};

/** A workout's proportional composition. Shares are percentages summing to
 *  100, or all zero when nothing in the text was recognized. */
export interface ModalitySplit {
  M: number;
  W: number;
  G: number;
}

/**
 * What a movement was done with, when the workout says so. Absent means unspecified,
 * not "bodyweight": most barbell lifts are written without the word.
 */
export type Implement = "barbell" | "dumbbell" | "kettlebell";

export const IMPLEMENT_LIST: readonly Implement[] = ["barbell", "dumbbell", "kettlebell"];

export const IMPLEMENT_LABEL: Record<Implement, string> = {
  barbell: "Barbell",
  dumbbell: "Dumbbell",
  kettlebell: "Kettlebell",
};

/** One recognized movement and the modality it contributed to. */
export interface MovementHit {
  /** Stable movement id (see MovementEntry.id), e.g. "power-clean". */
  id: string;
  /** The lexicon phrase that matched, e.g. "power clean". */
  phrase: string;
  /** Display name, e.g. "Power clean". */
  label: string;
  modality: Modality;
  /** Where the hit came from: SugarWOD's typed `barbell_lift` field, or the free text. */
  source: "barbell_lift" | "text";
  /**
   * The implement named right before the movement, or the one the movement is
   * defined by (a kettlebell swing). Hits from SugarWOD's `barbell_lift` field are
   * barbell. Absent when the workout does not say.
   */
  implement?: Implement;
  /**
   * The movement was offered as one of several choices ("32/40-cal row, bike, or ski"): the athlete did one of
   * them, so each counts 1/choices of a movement in the split. Absent when the workout prescribes it outright.
   */
  choiceOf?: number;
}

export interface ModalityClassification {
  split: ModalitySplit;
  /** Distinct movements found, in the order they appear in the text. */
  movements: MovementHit[];
  /** false when no movement was recognized — excluded from all averages
   *  rather than counted as an empty split, which would drag them down. */
  classified: boolean;
}

export interface ModalityTrendPoint {
  bucket: string;
  /** Mean share of this modality across that bucket's CLASSIFIED workouts. */
  avg_share: number;
  /** Workouts in that bucket with a nonzero share of this modality. */
  count: number;
  /** Classified workouts in that bucket (the denominator for avg_share). */
  total: number;
}

export interface ModalityOverallStat {
  /** Mean share across all classified workouts. */
  avg_share: number;
  /** Workouts with a nonzero share of this modality. */
  count: number;
}

export interface ModalityTrendDirectionStat {
  early_pct: number;
  late_pct: number;
  delta: number;
}

/** A workout in a modality's drill-down list. */
export interface ModalityWorkoutEntry {
  /** YY-MM-DD, matching the GPP workout lists. */
  date: string;
  title: string;
  /** This modality's share of the workout. */
  share: number;
  /** The workout's full M/W/G split, shown alongside. */
  split: ModalitySplit;
  /** Movement labels that drove THIS modality's share. */
  movements: string[];
}

/** One row in the full, unfiltered running list of every logged workout —
 *  unlike modality_workout_lists (one list per modality, only workouts with a
 *  nonzero share of THAT modality), this carries every classified workout
 *  exactly once, most recent first, for the Workouts tab. */
export interface AllWorkoutsEntry {
  /** YY-MM-DD, matching the GPP workout lists. */
  date: string;
  title: string;
  /** Raw SugarWOD workout text — untouched, so it can read as glued-together
   *  as the export itself does (see matcher.ts's header comment). */
  description: string;
  /** The athlete's own free-text note, e.g. a load used or how it felt —
   *  raw and untouched like `description`, and subject to the same
   *  glued-together export quirk (SugarWOD joins multiple notes with no
   *  separator too, e.g. "25# DBSingle unders"). "" when none was logged. */
  notes: string;
  /** Human-formatted score, e.g. "3:45" or "165" — "" when nothing was logged. */
  result: string;
  /** Literally "RX" or "SCALED", or "" for neither. */
  rx: string;
  pr: boolean;
  /** All zero when `classified` is false. */
  split: ModalitySplit;
  /** Movement labels recognized anywhere in the workout, in text order. */
  movements: string[];
  /** false when no movement was recognized — the split above is meaningless
   *  zeroes rather than a real 0/0/0 split, so the UI must say so rather than
   *  drawing an empty bar as if it were data. */
  classified: boolean;
}

export interface ModalityBucketShare {
  bucket: string;
  M: number;
  W: number;
  G: number;
}

export interface ModalityStacked {
  modality_names: readonly Modality[];
  bucket_shares: ModalityBucketShare[];
}

export interface ModalityData {
  modality_trends: Record<Modality, ModalityTrendPoint[]>;
  modality_overall: Record<Modality, ModalityOverallStat>;
  modality_trend_direction: Record<Modality, ModalityTrendDirectionStat>;
  /** The dates of modality_trend_direction's two halves, over classified workouts only (see buildModalityData). */
  modality_trend_halves: TrendHalves | null;
  modality_workout_lists: Record<Modality, ModalityWorkoutEntry[]>;
  /** Every logged workout, most recent first — the Workouts tab's source list. */
  all_workouts: AllWorkoutsEntry[];
  modality_stacked: ModalityStacked;
  /** Workouts where no movement was recognized. Surfaced as a UI caveat so
   *  the percentages are read with the right amount of trust. */
  unclassified_count: number;
  /** Denominator behind every average above. */
  classified_count: number;
}
