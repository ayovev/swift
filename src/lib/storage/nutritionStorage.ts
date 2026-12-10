import { idbDelete, idbGet, idbSet } from "./idbStore";
import type { NutritionDay, NutritionSource } from "@/types/nutrition";

const KEY = "nutrition-days";
const META_KEY = "nutrition-meta";

/** The daily totals only (`types/nutrition.ts`): the export's other columns never reach storage. */
export function saveNutritionDays(days: NutritionDay[]): Promise<void> {
  return idbSet(KEY, days);
}

/** Removes the days and the meta together, as `clearBodyCompRows` does. */
export async function clearNutritionDays(): Promise<void> {
  await Promise.all([idbDelete(KEY), idbDelete(META_KEY)]);
}

export function loadNutritionDays(): Promise<NutritionDay[] | undefined> {
  return idbGet<NutritionDay[]>(KEY);
}

/**
 * When the stored nutrition file reached this browser, kept apart from the days for the same reasons as `body-comp-meta`:
 * the days keep the shape sync and backup validate, and a sync or restore is dated when it arrived. Settings shows it to an
 * athlete, and a later stale-file nudge (`docs/nutrition.md`, "Future improvements") would read it.
 */
export interface NutritionMeta {
  uploadedAt: string;
  /**
   * Which app's file it was, when this browser read the file itself. Absent after a sync or a restore (neither carries it) and
   * on a file stored before Cal AI could be read; Settings then names no app.
   */
  source?: NutritionSource;
}

export function saveNutritionMeta(meta: NutritionMeta): Promise<void> {
  return idbSet(META_KEY, meta);
}

export function loadNutritionMeta(): Promise<NutritionMeta | undefined> {
  return idbGet<NutritionMeta>(META_KEY);
}
