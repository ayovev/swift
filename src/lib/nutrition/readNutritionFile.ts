import { CsvValidationError } from "@/lib/csv/parseCsv";
import type { NutritionDay, NutritionSource } from "@/types/nutrition";

/**
 * The nutrition upload's one entry point (`App.tsx` imports it on demand): a MyFitnessPal Nutrition Summary CSV or a Cal AI
 * report PDF, told apart by the file's first bytes, never its name or type. Both become the same daily totals, so everything
 * after this (the day rules, storage, sync, backup, every view) is the same whichever app the file came from. Each parser is
 * fetched only when its kind of file arrives; pdf.js in particular is large and only a Cal AI file needs it.
 */

const PDF_MAGIC = "%PDF-";

export async function isPdf(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, PDF_MAGIC.length).arrayBuffer());
  return String.fromCharCode(...head) === PDF_MAGIC;
}

export interface NutritionFileResult {
  days: NutritionDay[];
  source: NutritionSource;
}

export async function readNutritionFile(file: File): Promise<NutritionFileResult> {
  if (file.size === 0) throw new CsvValidationError("empty", "That file is empty — there's nothing in it to read.");

  if (await isPdf(file)) {
    const [{ readPdfLines }, { parseCalAiLines }] = await Promise.all([import("./readPdfText"), import("./calAiReport")]);
    let lines: string[];
    try {
      lines = await readPdfLines(await file.arrayBuffer());
    } catch {
      throw new CsvValidationError("unreadable", "Swift couldn't open that PDF. It may be damaged or protected with a password.");
    }
    return { days: parseCalAiLines(lines), source: "cal-ai" };
  }

  const { parseNutritionCsv } = await import("@/lib/csv/parseNutritionCsv");
  return { days: await parseNutritionCsv(file), source: "myfitnesspal" };
}
