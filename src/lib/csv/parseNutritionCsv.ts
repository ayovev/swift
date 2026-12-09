import Papa from "papaparse";
import { CsvValidationError } from "@/lib/csv/parseCsv";
import { NUTRITION_COLUMNS, NUTRITION_REQUIRED_COLUMNS, type NutritionDay } from "@/types/nutrition";

/** MyFitnessPal writes dates as YYYY-MM-DD. Cheap shape check only. */
export const DATE_SHAPE = /^\d{4}-\d{2}-\d{2}$/;

const EMPTY_MESSAGE = "That file is empty — there's nothing in it to read.";

/** Kilojoules per kilocalorie. */
export const KJ_PER_KCAL = 4.184;

/**
 * The export's Calories header carries no unit, and an athlete who set MyFitnessPal to kilojoules exports kilojoules
 * (not seen yet; `docs/nutrition.md`). The macros say which it is: 4 kcal per gram of protein and carbohydrate and 9 per
 * gram of fat. On the kilocalorie export measured, the median ratio of logged calories to that sum is 1.02; a kilojoule
 * file would sit near 4.184. Anything in this band is read as kilojoules. Days with almost no macros logged (quick-added
 * calories) are left out of the median.
 */
const KJ_RATIO_BAND = [3.3, 5.2] as const;
const MIN_MACRO_KCAL_FOR_RATIO = 100;

/** Same plain-language mapping as the other parsers: PapaParse's own wording never reaches the athlete. */
function plainParseMessage(error: Papa.ParseError | undefined): string {
  switch (error?.code) {
    case "UndetectableDelimiter":
      return "That file doesn't look like a CSV — Swift couldn't find any columns in it.";
    case "TooFewFields":
    case "TooManyFields":
      return "That CSV's rows don't all have the same number of columns, so it can't be read reliably.";
    case "MissingQuotes":
      return "That CSV has an unclosed quote in it, so it can't be read reliably.";
    default:
      return "Swift couldn't read that file as a CSV. Re-export it from MyFitnessPal and try again.";
  }
}

/** A blank cell is zero (MyFitnessPal leaves a nutrient blank when nothing logged reported it); anything else must be a non-negative number. */
function readAmount(cell: string | undefined): number | null {
  const text = (cell ?? "").trim();
  if (text === "") return 0;
  const value = Number(text);
  return Number.isFinite(value) && value >= 0 ? value : null;
}

const round1 = (n: number): number => Math.round(n * 10) / 10;

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** True when the file's calories are kilojoules (see `KJ_RATIO_BAND`). Exported for the tests. */
export function looksLikeKilojoules(days: readonly NutritionDay[]): boolean {
  const ratios = days
    .map((d) => ({ logged: d.kcal, fromMacros: 4 * d.proteinG + 4 * d.carbsG + 9 * d.fatG }))
    .filter((d) => d.fromMacros >= MIN_MACRO_KCAL_FOR_RATIO)
    .map((d) => d.logged / d.fromMacros);
  const m = median(ratios);
  return m !== null && m >= KJ_RATIO_BAND[0] && m <= KJ_RATIO_BAND[1];
}

/**
 * Totals the export's rows (one per meal slot per logging session) into one per day, ascending by date. A row with an
 * unreadable date or amount is dropped, as the other parsers drop unreadable rows; only the five columns in
 * `NUTRITION_COLUMNS` are read, so nothing else in the row survives this function.
 */
export function totalByDay(rows: readonly Record<string, string | undefined>[]): NutritionDay[] {
  const byDate = new Map<string, NutritionDay>();
  for (const row of rows) {
    const date = (row[NUTRITION_COLUMNS.date] ?? "").trim();
    if (!DATE_SHAPE.test(date)) continue;
    const kcal = readAmount(row[NUTRITION_COLUMNS.kcal]);
    const proteinG = readAmount(row[NUTRITION_COLUMNS.proteinG]);
    const carbsG = readAmount(row[NUTRITION_COLUMNS.carbsG]);
    const fatG = readAmount(row[NUTRITION_COLUMNS.fatG]);
    if (kcal === null || proteinG === null || carbsG === null || fatG === null) continue;
    const day = byDate.get(date) ?? { date, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
    day.kcal += kcal;
    day.proteinG += proteinG;
    day.carbsG += carbsG;
    day.fatG += fatG;
    byDate.set(date, day);
  }
  const days = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  const factor = looksLikeKilojoules(days) ? 1 / KJ_PER_KCAL : 1;
  return days.map((d) => ({
    date: d.date,
    kcal: round1(d.kcal * factor),
    proteinG: round1(d.proteinG),
    carbsG: round1(d.carbsG),
    fatG: round1(d.fatG),
  }));
}

function validate(rows: Record<string, string | undefined>[], fields: readonly string[]): NutritionDay[] {
  const missing = NUTRITION_REQUIRED_COLUMNS.filter((col) => !fields.includes(col));
  if (missing.length > 0) {
    throw new CsvValidationError(
      "missing_columns",
      `This doesn't look like a MyFitnessPal Nutrition Summary — it's missing the ` +
        `${missing.length > 1 ? "columns" : "column"} ${missing.join(", ")}. ` +
        `Export your data from MyFitnessPal and upload the file whose name starts with Nutrition-Summary.`
    );
  }
  if (rows.length === 0) {
    throw new CsvValidationError("empty", "That CSV doesn't have any days in it.");
  }
  const days = totalByDay(rows);
  if (days.length === 0) {
    throw new CsvValidationError(
      "no_valid_rows",
      "None of the rows in that CSV have a readable date and amounts, so there's nothing to show. " +
        "Swift expects MyFitnessPal's own export, where dates look like 2025-03-14."
    );
  }
  return days;
}

/**
 * Parse a MyFitnessPal Nutrition Summary CSV into daily totals.
 *
 * Runs entirely in the browser, like the other two parsers: the file is read through the File API and never sent
 * anywhere. Same File-or-string input and the same `CsvErrorCategory` vocabulary as `parseSugarWodCsv`, but a wholly
 * separate dataset: nothing here reads or joins against a workout or a scan.
 *
 * @param input a picked File, or raw CSV text (used by tests).
 */
export function parseNutritionCsv(input: File | string): Promise<NutritionDay[]> {
  return new Promise((resolve, reject) => {
    const config: Papa.ParseConfig<Record<string, string | undefined>> = {
      header: true,
      skipEmptyLines: "greedy",
    };

    const handle = (results: Papa.ParseResult<Record<string, string | undefined>>): void => {
      try {
        if (results.data.length === 0 && (results.meta.fields ?? []).length === 0) {
          throw new CsvValidationError(
            results.errors.length > 0 ? "malformed" : "empty",
            results.errors.length > 0 ? plainParseMessage(results.errors[0]) : EMPTY_MESSAGE
          );
        }
        resolve(validate(results.data, results.meta.fields ?? []));
      } catch (err) {
        reject(err);
      }
    };

    if (typeof input === "string") {
      if (input.trim() === "") {
        reject(new CsvValidationError("empty", EMPTY_MESSAGE));
        return;
      }
      handle(Papa.parse<Record<string, string | undefined>>(input, config));
      return;
    }

    if (input.size === 0) {
      reject(new CsvValidationError("empty", EMPTY_MESSAGE));
      return;
    }

    Papa.parse<Record<string, string | undefined>, File>(input, {
      ...config,
      complete: handle,
      error: (err: Error) =>
        reject(new CsvValidationError("unreadable", `Couldn't read that file: ${err.message}`)),
    });
  });
}
