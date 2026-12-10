/**
 * One day of a food diary, totalled from a MyFitnessPal Nutrition Summary export (`lib/csv/parseNutritionCsv.ts`) or a Cal AI
 * report PDF (`lib/nutrition/calAiReport.ts`). Both apps' files become this same shape (`lib/nutrition/readNutritionFile.ts`).
 *
 * This is all Swift keeps of the file: the day and four totals. Meal and food names, log times, every other nutrient and the
 * free-text Note column are discarded on read, so they are never stored, synced, backed up or shown (`docs/nutrition.md`,
 * "Decisions"). Persisted on its own key (`storage/nutritionStorage.ts`) and carried by sync and backup as the
 * `nutrition` dataset.
 *
 * Whether a day counts toward an average (it may be partly logged, or implausible) is decided when it is read
 * (`lib/analytics/nutrition.ts`), never stored here, so a change to a threshold needs no new upload.
 */
export interface NutritionDay {
  /** YYYY-MM-DD, the diary's own day. */
  date: string;
  /** Kilocalories, to one decimal. A kilojoule export is converted on read. */
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/**
 * The columns Swift reads from a Nutrition Summary export. Every other column (meal, time, the other nutrients, Note) may
 * be absent: a slimmer export must not be rejected for lacking something nothing reads.
 */
export const NUTRITION_COLUMNS = {
  date: "Date",
  kcal: "Calories",
  fatG: "Fat (g)",
  carbsG: "Carbohydrates (g)",
  proteinG: "Protein (g)",
} as const;

export const NUTRITION_REQUIRED_COLUMNS = Object.values(NUTRITION_COLUMNS);

/** The app a nutrition file came from. Kept on the per-device meta only (it names the file in Settings); the days never carry it. */
export type NutritionSource = "myfitnesspal" | "cal-ai";

export const NUTRITION_SOURCE_NAMES: Record<NutritionSource, string> = {
  myfitnesspal: "MyFitnessPal",
  "cal-ai": "Cal AI",
};

/** What a nutrition file picker offers: a MyFitnessPal CSV or a Cal AI PDF (`lib/nutrition/readNutritionFile.ts` tells them apart by content). */
export const NUTRITION_FILE_ACCEPT = ".csv,text/csv,.pdf,application/pdf";

/** The nutrition upload's state in `App.tsx`: its own machine, like the InBody file's, never joined to the workout log. */
export type NutritionState =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; days: NutritionDay[] };
