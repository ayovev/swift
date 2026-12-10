/**
 * Builds MyFitnessPal Nutrition Summary CSV text for tests, with the export's real 21-column header. No real export is
 * committed: the one the format was learned from is another athlete's diary (`docs/nutrition.md`).
 */
export const NUTRITION_HEADER =
  "Date,Meal,Time,Calories,Fat (g),Saturated Fat,Polyunsaturated Fat,Monounsaturated Fat,Trans Fat,Cholesterol,Sodium (mg),Potassium,Carbohydrates (g),Fiber,Sugar,Protein (g),Vitamin A,Vitamin C,Calcium,Iron,Note";

export interface MealRow {
  date: string;
  meal?: string;
  time?: string;
  kcal: number | string;
  fat: number | string;
  carbs: number | string;
  protein: number | string;
  note?: string;
}

/** One CSV line in the export's column order; the nutrients nothing reads are filled with plausible numbers. */
export function mealLine(r: MealRow): string {
  const note = r.note === undefined ? "" : `"${r.note.replaceAll('"', '""')}"`;
  return [r.date, r.meal ?? "Breakfast", r.time ?? "", r.kcal, r.fat, "3.0", "0.0", "0.0", "0.0", "40.0", "500.0", "300.0", r.carbs, "4.0", "8.0", r.protein, "0.0", "0.0", "10.0", "5.0", note].join(",");
}

export function nutritionCsv(rows: readonly MealRow[]): string {
  return [NUTRITION_HEADER, ...rows.map(mealLine)].join("\n");
}
