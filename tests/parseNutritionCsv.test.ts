import { describe, expect, it } from "vitest";
import { CsvValidationError } from "@/lib/csv/parseCsv";
import { KJ_PER_KCAL, looksLikeKilojoules, parseNutritionCsv } from "@/lib/csv/parseNutritionCsv";
import { nutritionCsv } from "./fixtures/nutritionCsv";

async function failure(input: string | File): Promise<CsvValidationError> {
  try {
    await parseNutritionCsv(input);
  } catch (err) {
    if (err instanceof CsvValidationError) return err;
    throw err;
  }
  throw new Error("expected the parse to fail, but it succeeded");
}

describe("parseNutritionCsv: daily totals", () => {
  it("totals every row of a day, whatever the meal and however many rows share one", async () => {
    const days = await parseNutritionCsv(
      nutritionCsv([
        { date: "2025-03-14", meal: "Breakfast", time: "7:25 PM", kcal: 600, fat: 20, carbs: 60, protein: 45 },
        { date: "2025-03-14", meal: "Breakfast", time: "9:40 PM", kcal: 200.5, fat: 5, carbs: 20, protein: 18 },
        { date: "2025-03-14", meal: "Pre-Workout", kcal: 420, fat: 17.5, carbs: 0, protein: 70 },
        { date: "2025-03-15", meal: "Dessert", kcal: 300, fat: 10, carbs: 40, protein: 10 },
      ])
    );
    expect(days).toEqual([
      { date: "2025-03-14", kcal: 1220.5, proteinG: 133, carbsG: 80, fatG: 42.5 },
      { date: "2025-03-15", kcal: 300, proteinG: 10, carbsG: 40, fatG: 10 },
    ]);
  });

  it("keeps nothing but the day and four totals: no meal, time, other nutrient or note", async () => {
    const [day] = await parseNutritionCsv(
      nutritionCsv([{ date: "2025-03-14", meal: "Lunch", time: "12:10 PM", kcal: 500, fat: 20, carbs: 50, protein: 30, note: "felt rough, skipped the gym" }])
    );
    expect(Object.keys(day!).sort()).toEqual(["carbsG", "date", "fatG", "kcal", "proteinG"]);
    expect(JSON.stringify(day)).not.toMatch(/Lunch|rough|12:10/);
  });

  it("sorts days ascending even when the file is not", async () => {
    const days = await parseNutritionCsv(
      nutritionCsv([
        { date: "2025-03-15", kcal: 300, fat: 10, carbs: 40, protein: 10 },
        { date: "2025-03-14", kcal: 400, fat: 10, carbs: 40, protein: 30 },
      ])
    );
    expect(days.map((d) => d.date)).toEqual(["2025-03-14", "2025-03-15"]);
  });

  it("reads a blank amount as zero", async () => {
    const [day] = await parseNutritionCsv(nutritionCsv([{ date: "2025-03-14", kcal: 80, fat: "", carbs: 6.5, protein: 2 }]));
    expect(day!.fatG).toBe(0);
  });

  it("drops a row with an unreadable date or amount rather than rejecting the file", async () => {
    const days = await parseNutritionCsv(
      nutritionCsv([
        { date: "2025-03-14", kcal: 500, fat: 20, carbs: 50, protein: 30 },
        { date: "03/15/2025", kcal: 500, fat: 20, carbs: 50, protein: 30 },
        { date: "2025-03-16", kcal: "n/a", fat: 20, carbs: 50, protein: 30 },
        { date: "2025-03-17", kcal: -5, fat: 20, carbs: 50, protein: 30 },
      ])
    );
    expect(days.map((d) => d.date)).toEqual(["2025-03-14"]);
  });

  it("accepts an export with only the five columns it reads", async () => {
    const days = await parseNutritionCsv("Date,Calories,Fat (g),Carbohydrates (g),Protein (g)\n2025-03-14,500,20,50,30\n");
    expect(days).toEqual([{ date: "2025-03-14", kcal: 500, proteinG: 30, carbsG: 50, fatG: 20 }]);
  });
});

describe("parseNutritionCsv: kilojoules", () => {
  // 30 g protein, 50 g carbohydrate, 20 g fat is 500 kcal by 4/4/9.
  const kcalDay = { kcal: 500, fat: 20, carbs: 50, protein: 30 };

  it("leaves a kilocalorie file as it is", async () => {
    const days = await parseNutritionCsv(nutritionCsv([{ date: "2025-03-14", ...kcalDay }]));
    expect(days[0]!.kcal).toBe(500);
  });

  it("converts a file whose calories are kilojoules, judged from the macros", async () => {
    const days = await parseNutritionCsv(
      nutritionCsv([
        { date: "2025-03-14", ...kcalDay, kcal: 500 * KJ_PER_KCAL },
        { date: "2025-03-15", ...kcalDay, kcal: 520 * KJ_PER_KCAL },
      ])
    );
    expect(days.map((d) => d.kcal)).toEqual([500, 520]);
  });

  it("ignores days with almost no macros logged when judging, and assumes kilocalories with no evidence", () => {
    expect(looksLikeKilojoules([{ date: "2025-03-14", kcal: 2000, proteinG: 0, carbsG: 0, fatG: 0 }])).toBe(false);
    expect(looksLikeKilojoules([])).toBe(false);
  });
});

describe("parseNutritionCsv: rejected files", () => {
  it("rejects a SugarWOD export with the columns it lacks", async () => {
    const err = await failure("date,title,description,best_result_raw\n03/14/2025,Fran,21-15-9,180");
    expect(err.category).toBe("missing_columns");
    expect(err.message).toMatch(/MyFitnessPal Nutrition Summary/);
    expect(err.message).toMatch(/Calories/);
  });

  it("rejects an empty file and a header with no rows", async () => {
    expect((await failure("")).category).toBe("empty");
    expect((await failure(new File([], "Nutrition-Summary.csv"))).category).toBe("empty");
    expect((await failure(nutritionCsv([]))).category).toBe("empty");
  });

  it("rejects a file in which no row is readable", async () => {
    const err = await failure(nutritionCsv([{ date: "14/03/2025", kcal: 500, fat: 20, carbs: 50, protein: 30 }]));
    expect(err.category).toBe("no_valid_rows");
    expect(err.message).toMatch(/2025-03-14/);
  });
});
