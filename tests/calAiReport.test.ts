import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it, vi } from "vitest";
import { CsvValidationError } from "@/lib/csv/parseCsv";
import { parseCalAiLines, readDayHeading } from "@/lib/nutrition/calAiReport";
import { linesFromItems, linesFromPdfItems } from "@/lib/nutrition/pdfLines";
import { isPdf, readNutritionFile } from "@/lib/nutrition/readNutritionFile";
import { nutritionCsv } from "./fixtures/nutritionCsv";

/**
 * Cal AI's export is a PDF report: summary pages about the person, then a block per logged day (`lib/nutrition/calAiReport.ts`).
 * These lines are made up in that report's shape; no real report is committed, because it is a person's diary with their name,
 * birth date and weights on its first pages.
 */
const HEADER = "Foods Calories Protein Carbs Fat Fiber Sugar Sodium Time";
const total = (eaten: number, burned = 0) => `TOTAL Calories eaten: ${eaten} Calories burned: ${burned} Net (eaten-burned): ${eaten - burned}`;

const SUMMARY = [
  "Sample Athlete's Report",
  "Start: 03/01/2026 · End: 03/31/2026",
  "Overview",
  "Date of birth January 1, 1990",
  "150 lbs March 1, 2026",
  "Weekly summary",
  "Summary for March 2 – March 5, 2026 2600 170g 240g 70g 10g 20g 900mg",
];

const REPORT = [
  ...SUMMARY,
  "March 2, 2026",
  HEADER,
  "Oatmeal with Berries 310 9g 54g 6g 4g 8g 0mg 7:05am",
  // A long name wraps: its words sit on their own lines above and below the numbers.
  "Grilled Chicken Rice Bowl with",
  "640 48g 62g 20g 3g 2g 410mg 12:40pm",
  "Tahini Dressing",
  "Protein Shake 160 30g 5g 2g 0g 1g 90mg 4:15pm",
  total(1110),
  // The report's own header, repeated at the top of the next page.
  "Sample Athlete's Report",
  "Start: 03/01/2026 · End: 03/31/2026",
  "March 5, 2026",
  HEADER,
  "Eggs and Toast 420 24g 30g 22g 2g 3g 520mg 8:10am",
  total(420),
];

describe("readDayHeading", () => {
  it("reads a day heading on its own line, and nothing else", () => {
    expect(readDayHeading("May 8, 2025")).toBe("2025-05-08");
    expect(readDayHeading("September 27, 2026")).toBe("2026-09-27");
    expect(readDayHeading("February 29, 2024")).toBe("2024-02-29");
    expect(readDayHeading("February 29, 2025")).toBeNull();
    expect(readDayHeading("Smarch 3, 2025")).toBeNull();
    expect(readDayHeading("150 lbs March 1, 2026")).toBeNull();
    expect(readDayHeading("Summary for February 15 – June 10, 2026")).toBeNull();
  });
});

describe("parseCalAiLines", () => {
  it("turns each day block into that day's totals, and keeps nothing else", () => {
    expect(parseCalAiLines(REPORT)).toEqual([
      { date: "2026-03-02", kcal: 1110, proteinG: 87, carbsG: 121, fatG: 28 },
      { date: "2026-03-05", kcal: 420, proteinG: 24, carbsG: 30, fatG: 22 },
    ]);
  });

  it("reads none of the summary pages: the person's details and the weekly sums are not days", () => {
    const days = parseCalAiLines(REPORT);
    expect(days.map((d) => d.date)).not.toContain("2026-03-01");
    expect(JSON.stringify(days)).not.toMatch(/Sample|Oatmeal|1990|lbs|am|pm/);
    for (const day of days) expect(Object.keys(day).sort()).toEqual(["carbsG", "date", "fatG", "kcal", "proteinG"]);
  });

  it("uses calories eaten, never burned or net", () => {
    const days = parseCalAiLines(["May 9, 2025", HEADER, "Pasta 700 25g 110g 15g 6g 8g 300mg 7:00pm", total(700, 269)]);
    expect(days[0]!.kcal).toBe(700);
  });

  it("reads a sodium that runs into the time, decimals and thousands separators", () => {
    const days = parseCalAiLines([
      "June 3, 2026",
      HEADER,
      "Granola 160 4g 9g 15g 3g 2g 24960mg9:00am",
      "Big Dinner 1,200 60.5g 120g 40.5g 10g 9g 2,100mg 8:15 PM",
      total(1360),
    ]);
    expect(days).toEqual([{ date: "2026-06-03", kcal: 1360, proteinG: 64.5, carbsG: 129, fatG: 55.5 }]);
  });

  it("keeps a logged day with no food rows only if its total says zero", () => {
    expect(parseCalAiLines(["June 4, 2026", HEADER, total(0)])).toEqual([{ date: "2026-06-04", kcal: 0, proteinG: 0, carbsG: 0, fatG: 0 }]);
  });

  it("refuses the whole file when a day's rows don't add up to its total, naming the day", () => {
    const missed = ["March 2, 2026", HEADER, "Oatmeal 310 9g 54g 6g 4g 8g 0mg 7:05am", "Two numbers touching 64048g 62g 20g 3g 2g 410mg 12:40pm", total(950)];
    expect(() => parseCalAiLines(missed)).toThrow(CsvValidationError);
    expect(() => parseCalAiLines(missed)).toThrow(/couldn't read every food on March 2, 2026/);
    expect(() => parseCalAiLines([...REPORT, ...missed])).toThrow(/March 2, 2026/);
  });

  it("refuses a day that never closes, or rows before a day's header", () => {
    expect(() => parseCalAiLines(["March 2, 2026", HEADER, "Oatmeal 310 9g 54g 6g 4g 8g 0mg 7:05am"])).toThrow(/March 2, 2026/);
    expect(() =>
      parseCalAiLines(["March 2, 2026", HEADER, "Oatmeal 310 9g 54g 6g 4g 8g 0mg 7:05am", "March 3, 2026", HEADER, total(0)])
    ).toThrow(/March 2, 2026/);
    expect(() => parseCalAiLines(["March 2, 2026", "Oatmeal 310 9g 54g 6g 4g 8g 0mg 7:05am", total(310)])).toThrow(/March 2, 2026/);
  });

  it("says plainly that a file with no day blocks is not a Cal AI report", () => {
    expect(() => parseCalAiLines(SUMMARY)).toThrow("This doesn't look like a Cal AI report.");
    expect(() => parseCalAiLines([])).toThrow(/Cal AI report/);
  });

  it("converts kilojoules, as the MyFitnessPal file does, when the macros say so", () => {
    const kj = Math.round(4.184 * (4 * 30 + 4 * 50 + 9 * 10));
    const days = parseCalAiLines(["March 2, 2026", HEADER, `Lunch ${kj} 30g 50g 10g 0g 0g 0mg 1:00pm`, total(kj)]);
    expect(days[0]!.kcal).toBeCloseTo(410, 0);
  });
});

describe("linesFromItems", () => {
  it("makes one line of the runs on one baseline, left to right, spaced only where there is a gap", () => {
    expect(
      linesFromItems([
        { str: "95", x: 170, y: 500.2, width: 10 },
        { str: "Apple", x: 20, y: 500, width: 22 },
        { str: "1g", x: 210, y: 500, width: 8 },
        { str: "", x: 0, y: 500, width: 0 },
        { str: "May 8,", x: 200, y: 540, width: 25 },
        { str: " 2025", x: 225, y: 540, width: 20 },
        { str: "24960mg", x: 370, y: 500, width: 30 },
        { str: "9:00am", x: 400.5, y: 500, width: 25 },
      ])
    ).toEqual(["May 8, 2025", "Apple 95 1g 24960mg9:00am"]);
  });

  it("keeps a wrapped name's lines apart from the row of numbers between them", () => {
    expect(
      linesFromPdfItems([
        { str: "Fully Cooked Turkey Sausage", transform: [1, 0, 0, 1, 22.7, 505.2], width: 100 },
        { type: "beginMarkedContent" },
        { str: "Patties", transform: [1, 0, 0, 1, 22.7, 496.2], width: 24 },
        { str: "130", transform: [1, 0, 0, 1, 173.3, 500.7], width: 11 },
        { str: "13g", transform: [1, 0, 0, 1, 214, 500.7], width: 11 },
      ])
    ).toEqual(["Fully Cooked Turkey Sausage", "130 13g", "Patties"]);
  });
});

/**
 * The real path: a PDF printed by Chromium in the report's layout (`scripts/generate-cal-ai-fixture.ts`; invented person and
 * foods), read by pdf.js and the same line mapping the app uses. It has a name that wraps onto two lines, a day that runs onto
 * a second page with the table header repeated there, and a day with calories burned.
 */
describe("a Cal AI report PDF", () => {
  const pdf = () => readFileSync(join(process.cwd(), "tests/fixtures/cal-ai-report-synthetic.pdf"));

  it("reads every day block through pdf.js", async () => {
    const task = getDocument({ data: new Uint8Array(pdf()) });
    const doc = await task.promise;
    const lines: string[] = [];
    for (let n = 1; n <= doc.numPages; n++) lines.push(...linesFromPdfItems((await (await doc.getPage(n)).getTextContent()).items));
    await task.destroy();
    expect(doc.numPages).toBeGreaterThan(1);
    expect(parseCalAiLines(lines)).toEqual([
      { date: "2026-03-02", kcal: 1690, proteinG: 129, carbsG: 166, fatG: 52 },
      { date: "2026-03-03", kcal: 1100, proteinG: 66, carbsG: 132, fatG: 22 },
      { date: "2026-03-05", kcal: 930, proteinG: 59, carbsG: 78, fatG: 40 },
    ]);
  });

  it("is told apart from a CSV by its first bytes, not its name", async () => {
    expect(await isPdf(new File([pdf()], "report.csv"))).toBe(true);
    expect(await isPdf(new File(["Date,Calories\n"], "report.pdf"))).toBe(false);
  });
});

vi.mock("@/lib/nutrition/readPdfText", () => ({
  readPdfLines: vi.fn(async (data: ArrayBuffer) => {
    if (new TextDecoder().decode(data).includes("damaged")) throw new Error("bad xref");
    return ["March 2, 2026", HEADER, "Oatmeal 310 9g 54g 6g 4g 8g 0mg 7:05am", total(310)];
  }),
}));

describe("readNutritionFile", () => {
  it("reads a PDF as a Cal AI report and a CSV as a MyFitnessPal file, into the same days", async () => {
    expect(await readNutritionFile(new File(["%PDF-1.4 ..."], "Cal AI Report.pdf", { type: "application/pdf" }))).toEqual({
      days: [{ date: "2026-03-02", kcal: 310, proteinG: 9, carbsG: 54, fatG: 6 }],
      source: "cal-ai",
    });
    const csv = nutritionCsv([{ date: "2026-03-02", meal: "Breakfast", kcal: 310, fat: 6, carbs: 54, protein: 9 }]);
    expect(await readNutritionFile(new File([csv], "Nutrition-Summary.csv", { type: "text/csv" }))).toEqual({
      days: [{ date: "2026-03-02", kcal: 310, proteinG: 9, carbsG: 54, fatG: 6 }],
      source: "myfitnesspal",
    });
  });

  it("says plainly when a PDF can't be opened, or a file is empty", async () => {
    await expect(readNutritionFile(new File(["%PDF-1.4 damaged"], "x.pdf"))).rejects.toThrow(
      "Swift couldn't open that PDF. It may be damaged or protected with a password."
    );
    await expect(readNutritionFile(new File([], "x.pdf"))).rejects.toThrow(/empty/);
  });
});
