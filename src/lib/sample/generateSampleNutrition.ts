import dayjs, { type Dayjs } from "dayjs";
import { clamp, randInt, rngFor } from "./rng";
import { parseWorkoutDate } from "@/lib/analytics/scanParsing";
import type { NutritionDay } from "@/types/nutrition";
import type { SugarWodRow } from "@/types/sugarwod";

/**
 * Generates a plausible MyFitnessPal diary, as daily totals, to pair with the SugarWOD demo data, entirely in memory at
 * sample-load time (`App.tsx`'s `finishSuccessfulLoad`, the only caller). Nothing here is fetched, stored, or taken from
 * a real person's diary: the one real export the format was learned from is another athlete's and is not in this
 * repository (`docs/nutrition.md`).
 *
 * It copies the patterns that export showed, because the day rules and every view have to handle them:
 *  - **Gaps.** Whole weeks go unlogged (`SKIP_WEEK_CHANCE`), so roughly half the span is logged, never all of it.
 *  - **Weekends logged less** than weekdays (`WEEKDAY_LOG_CHANCE` against `WEEKEND_LOG_CHANCE`).
 *  - **Partly logged days**: an occasional day with one meal entered (`PARTIAL_CHANCE`), well under half a normal day.
 *  - **An implausible start**: the first `IMPLAUSIBLE_START_DAYS` logged days run several times a normal day, as an
 *    athlete still learning portion sizes would log.
 *  - **Calories that agree with the macros** (4/4/9 kcal per gram, within a few percent), as a real kilocalorie export does.
 *
 * Deterministic per date, not per "now" (`rng.ts`), so reloading demo mode never reshuffles days already generated.
 */

/** The diary starts this long after the first logged workout, as a log someone took up later would. */
const START_AFTER_DAYS = 21;
const SKIP_WEEK_CHANCE = 0.3;
const WEEKDAY_LOG_CHANCE = 0.85;
const WEEKEND_LOG_CHANCE = 0.55;
const PARTIAL_CHANCE = 0.025;
const IMPLAUSIBLE_START_DAYS = 3;

const noise = (key: string, purpose: string, amplitude: number) => (rngFor(key, purpose)() - 0.5) * 2 * amplitude;
const round1 = (n: number) => Math.round(n * 10) / 10;

// The baselines below (87 g fat, 263 g carbohydrate) put the average counted day at 2,645 kcal, the figure in the site's
// link-preview image (`web/scripts/renderOgImage.ts`): re-render it if they change.
function normalDay(key: string, weekend: boolean): Omit<NutritionDay, "date"> {
  const proteinG = clamp(190 + noise(key, "protein", 30), 110, 260);
  const fatG = clamp(87 + noise(key, "fat", 20) + (weekend ? 12 : 0), 40, 150);
  const carbsG = clamp(263 + noise(key, "carbs", 70) + (weekend ? 30 : 0), 80, 450);
  const fromMacros = 4 * proteinG + 4 * carbsG + 9 * fatG;
  // A logged total runs a little off the 4/4/9 sum (fiber, alcohol, rounding in the food database).
  const kcal = fromMacros * (1 + noise(key, "atwater", 0.03));
  return { kcal: round1(kcal), proteinG: round1(proteinG), carbsG: round1(carbsG), fatG: round1(fatG) };
}

function scaled(day: Omit<NutritionDay, "date">, factor: number): Omit<NutritionDay, "date"> {
  return { kcal: round1(day.kcal * factor), proteinG: round1(day.proteinG * factor), carbsG: round1(day.carbsG * factor), fatG: round1(day.fatG * factor) };
}

/** Returns [] when `workoutRows` has no valid date, as the other sample generators do. */
export function generateSampleNutrition(workoutRows: readonly SugarWodRow[], today: Dayjs = dayjs()): NutritionDay[] {
  const dates = workoutRows.map((row) => parseWorkoutDate(row.date)).filter((d) => d.isValid());
  if (dates.length === 0) return [];
  const first = dates.reduce((a, b) => (a.isBefore(b) ? a : b)).startOf("day").add(START_AFTER_DAYS, "day");
  const end = today.startOf("day");

  const days: NutritionDay[] = [];
  let logged = 0;
  for (let d = first; !d.isAfter(end, "day"); d = d.add(1, "day")) {
    const key = d.format("YYYY-MM-DD");
    // The first days are always logged: a diary starts with someone logging.
    const weekKey = d.startOf("week").format("YYYY-MM-DD");
    if (logged >= IMPLAUSIBLE_START_DAYS && rngFor(weekKey, "nutrition-skip-week")() < SKIP_WEEK_CHANCE) continue;
    const weekend = d.day() === 0 || d.day() === 6;
    if (logged >= IMPLAUSIBLE_START_DAYS && rngFor(key, "nutrition-logged")() >= (weekend ? WEEKEND_LOG_CHANCE : WEEKDAY_LOG_CHANCE)) continue;

    const normal = normalDay(key, weekend);
    let day = normal;
    if (logged < IMPLAUSIBLE_START_DAYS) {
      day = scaled(normal, 3 + randInt(rngFor(key, "nutrition-start"), 0, 3));
    } else if (rngFor(key, "nutrition-partial")() < PARTIAL_CHANCE) {
      // One meal entered: a fifth to a third of the day.
      day = scaled(normal, 0.2 + rngFor(key, "nutrition-partial-size")() * 0.13);
    }
    days.push({ date: key, ...day });
    logged += 1;
  }
  return days;
}
