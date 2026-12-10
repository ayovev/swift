import { CsvValidationError } from "@/lib/csv/parseCsv";
import { KJ_PER_KCAL, looksLikeKilojoules } from "@/lib/csv/parseNutritionCsv";
import type { NutritionDay } from "@/types/nutrition";

/**
 * Reads a Cal AI report (the PDF Cal AI exports) into daily totals, from its text lines. Pure: `readPdfText.ts` turns the PDF
 * into lines, this file turns lines into days, so the rules here are tested without a PDF.
 *
 * The report opens with summary pages (an overview of the person, a weight history, weekly sums), then one block per logged
 * day: the date on its own line, a header row, one row per food, and a closing line:
 *
 *     May 8, 2025
 *     Foods  Calories  Protein  Carbs  Fat  Fiber  Sugar  Sodium  Time
 *     Apple  95  1g  25g  1g  0g  0g  0mg  6:20am
 *     TOTAL  Calories eaten: 1975  Calories burned: 0  Net (eaten-burned): 1975
 *
 * Only those day blocks are read. The summary pages (which carry the person's name, birth date, height and weights) never
 * match a rule here, so none of it survives this function, and neither do food names, times, fiber, sugar or sodium: what
 * comes out is the same `NutritionDay` a MyFitnessPal file gives. Calories eaten is the day's figure; burned and net are not
 * read (no expenditure, `docs/nutrition.md`).
 *
 * A food row is recognized from its right-hand end (calories, three macros in g, fiber and sugar in g, sodium in mg, a time),
 * so a food name that wraps onto lines of its own is simply not read. Every day is checked against its own closing line: the
 * rows must add up to calories eaten. If one day does not, the whole file is refused, because a row the reader missed would
 * otherwise become a quietly wrong day (the all-or-nothing rule sync and backup follow). Only one real report has been seen,
 * in English with US dates, grams and calories; anything laid out otherwise is refused, never guessed at.
 */

const NUMBER = String.raw`\d[\d,]*(?:\.\d+)?`;

/**
 * A food row, read from its right end: calories, protein, carbs, fat, fiber, sugar, sodium, time. Sodium may touch the time
 * with no space (a five-digit sodium fills its column in the real report); "mg" then a time cannot be misread, so that one join
 * is allowed. Two numbers that touch are ambiguous and are not.
 */
const FOOD_ROW = new RegExp(
  String.raw`(?:^|\s)(${NUMBER})\s+(${NUMBER})g\s+(${NUMBER})g\s+(${NUMBER})g\s+${NUMBER}g\s+${NUMBER}g\s+${NUMBER}mg\s*\d{1,2}:\d{2}\s?[ap]m$`,
  "i"
);

const TOTAL_ROW = new RegExp(String.raw`^TOTAL\b.*?Calories eaten:\s*(${NUMBER})`, "i");

const HEADER_ROW = /^Foods\s+Calories\s+Protein\s+Carbs\s+Fat\b/i;

const MONTHS = [
  "january", "february", "march", "april", "may", "june",
  "july", "august", "september", "october", "november", "december",
] as const;

const DAY_HEADING = /^([A-Za-z]+) (\d{1,2}), (\d{4})$/;

/** "May 8, 2025" to "2025-05-08", or null when the line is not a date on its own (or not a real day). */
export function readDayHeading(line: string): string | null {
  const m = DAY_HEADING.exec(line);
  if (!m) return null;
  const month = MONTHS.indexOf(m[1]!.toLowerCase() as (typeof MONTHS)[number]) + 1;
  const day = Number(m[2]);
  const year = Number(m[3]);
  if (month === 0 || day < 1) return null;
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day > daysInMonth) return null;
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

const toNumber = (text: string): number => Number(text.replace(/,/g, ""));
const round1 = (n: number): number => Math.round(n * 10) / 10;

/** A row's calories may carry one decimal the report rounds away in its total, so a day is allowed this much. */
const TOTAL_TOLERANCE_KCAL = 1;

const NOT_A_REPORT =
  "This doesn't look like a Cal AI report. Swift reads the PDF Cal AI exports, with a page for each day of food you logged.";

function unreadable(date: string): CsvValidationError {
  return new CsvValidationError(
    "malformed",
    `Swift couldn't read every food on ${date} in that report, so it didn't load any of it. ` +
      "Export the report from Cal AI again and try that file."
  );
}

/** "2025-05-08" as "May 8, 2025", for an error sentence. */
function spoken(date: string): string {
  const [y, m, d] = date.split("-").map(Number) as [number, number, number];
  const month = MONTHS[m - 1]!;
  return `${month[0]!.toUpperCase()}${month.slice(1)} ${d}, ${y}`;
}

interface OpenDay {
  date: string;
  sawHeader: boolean;
  kcal: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
}

/**
 * The report's day blocks as daily totals, ascending by date. Throws a `CsvValidationError` (the parsers' shared, fixed
 * vocabulary) with a plain sentence when the file is not a Cal AI report or any day cannot be read whole.
 */
export function parseCalAiLines(lines: readonly string[]): NutritionDay[] {
  const byDate = new Map<string, NutritionDay>();
  let open: OpenDay | null = null;

  for (const raw of lines) {
    const line = raw.replace(/\s+/g, " ").trim();
    if (line === "") continue;

    const heading = readDayHeading(line);
    if (heading !== null) {
      // A new day before the last one closed means a closing line went missing.
      if (open) throw unreadable(spoken(open.date));
      open = { date: heading, sawHeader: false, kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 };
      continue;
    }
    if (!open) continue; // the summary pages, and the report's running header between days

    if (HEADER_ROW.test(line)) {
      open.sawHeader = true;
      continue;
    }

    const total = TOTAL_ROW.exec(line);
    if (total) {
      const eaten = toNumber(total[1]!);
      if (!open.sawHeader || Math.abs(open.kcal - eaten) > TOTAL_TOLERANCE_KCAL) throw unreadable(spoken(open.date));
      const prev = byDate.get(open.date);
      byDate.set(open.date, {
        date: open.date,
        // The report's own figure for the day, which the rows were just checked against.
        kcal: (prev?.kcal ?? 0) + eaten,
        proteinG: (prev?.proteinG ?? 0) + open.proteinG,
        carbsG: (prev?.carbsG ?? 0) + open.carbsG,
        fatG: (prev?.fatG ?? 0) + open.fatG,
      });
      open = null;
      continue;
    }

    const food = FOOD_ROW.exec(line);
    if (food) {
      if (!open.sawHeader) throw unreadable(spoken(open.date));
      open.kcal += toNumber(food[1]!);
      open.proteinG += toNumber(food[2]!);
      open.carbsG += toNumber(food[3]!);
      open.fatG += toNumber(food[4]!);
    }
    // Anything else inside a day is a food name on a line of its own, or the page header repeated after a page break.
  }

  if (open) throw unreadable(spoken(open.date));
  if (byDate.size === 0) throw new CsvValidationError("no_valid_rows", NOT_A_REPORT);

  const days = [...byDate.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  // The same unit check as the MyFitnessPal file: no kilojoule report has been seen, but the macros would show one.
  const factor = looksLikeKilojoules(days) ? 1 / KJ_PER_KCAL : 1;
  return days.map((d) => ({
    date: d.date,
    kcal: round1(d.kcal * factor),
    proteinG: round1(d.proteinG),
    carbsG: round1(d.carbsG),
    fatG: round1(d.fatG),
  }));
}
