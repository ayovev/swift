import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import dayjs from "dayjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { NutritionTab } from "@/components/dashboard/NutritionTab";
import type { NutritionDay } from "@/types/nutrition";

afterEach(() => {
  cleanup();
  localStorage.removeItem("swift.chartView");
});

const day = (date: string, kcal: number, proteinG = 180): NutritionDay => ({ date, kcal, proteinG, carbsG: 250, fatG: 80 });

// Median 2,550: Jan 1 is implausible (over 5,100), Feb 2 partly logged (under 1,275).
const days = [
  day("2025-01-01", 9000),
  day("2025-01-02", 2400, 170),
  day("2025-01-03", 2600, 190),
  day("2025-02-01", 2500, 200),
  day("2025-02-02", 600),
  day("2025-03-01", 2700, 160),
];

function renderTab(over: Partial<Parameters<typeof NutritionTab>[0]> = {}) {
  const onFile = vi.fn();
  render(<NutritionTab state={{ status: "ready", days }} granularity="monthly" range={null} onFile={onFile} {...over} />);
  return { onFile };
}

describe("NutritionTab — no file", () => {
  it("says what the view shows and what is kept, with one button, and takes a file dropped on the card", () => {
    const onFile = vi.fn();
    render(<NutritionTab state={{ status: "idle" }} granularity="monthly" range={null} onFile={onFile} />);
    const card = screen.getByRole("region", { name: "What you ate, day by day" });
    expect(card).toHaveTextContent("no foods, meal names, times or notes");
    expect(card).toHaveTextContent("Nutrition-Summary");
    expect(card).toHaveTextContent("From Cal AI, the report PDF.");
    expect(screen.getByRole("button", { name: "Add your food diary" })).toBeInTheDocument();
    // The picker offers both apps' files; which one it is is read from the file itself (readNutritionFile.ts).
    expect(card.querySelector('input[type="file"]')).toHaveAttribute("accept", ".csv,text/csv,.pdf,application/pdf");
    // No export steps: nobody behind Swift has walked MyFitnessPal's or Cal AI's export menus (web/src/pages/export.astro).
    expect(screen.queryByRole("button", { name: "How to export" })).not.toBeInTheDocument();
    const file = new File(["Date,Calories\n"], "Nutrition-Summary.csv", { type: "text/csv" });
    fireEvent.drop(card, { dataTransfer: { files: [file], types: ["Files"] } });
    expect(onFile).toHaveBeenCalledWith(file);
  });

  it("states a refused file plainly", () => {
    render(<NutritionTab state={{ status: "error", message: "This doesn't look like a MyFitnessPal Nutrition Summary." }} granularity="monthly" range={null} onFile={vi.fn()} />);
    expect(screen.getByText("That file didn't work")).toBeInTheDocument();
    expect(screen.getByText("This doesn't look like a MyFitnessPal Nutrition Summary.")).toBeInTheDocument();
  });
});

describe("NutritionTab — a file", () => {
  it("says how many days were logged, counted and left out", () => {
    renderTab();
    expect(screen.getByText(/^6 days logged, 4 counted, most recent Mar 1, 2025\. 2 days left out, listed below\.$/)).toBeInTheDocument();
  });

  it("averages per counted day only, and says over how many days", () => {
    renderTab();
    const card = screen.getByText("Average counted day").closest("[data-slot=card]") as HTMLElement;
    // (2400 + 2600 + 2500 + 2700) / 4 = 2550; protein (170 + 190 + 200 + 160) / 4 = 180.
    expect(within(card).getByText("Calories").nextSibling).toHaveTextContent("2,550kcal");
    expect(within(card).getByText("Protein").nextSibling).toHaveTextContent("180g");
    expect(card).toHaveTextContent("Per counted day, over 4 days.");
  });

  it("lists each left-out day with its reason and the median it was judged against, newest first", () => {
    renderTab();
    const table = screen.getByRole("region", { name: "Days left out of the averages" });
    const rows = within(table).getAllByRole("row").slice(1).map((r) => r.textContent);
    expect(rows).toEqual(["Feb 2, 2025600Under half your median day", "Jan 1, 20259,000Over twice your median day"]);
    expect(screen.getByText(/Your median logged day is 2,550 kcal/)).toBeInTheDocument();
  });

  it("applies the date range, judging days against the whole history", () => {
    renderTab({ range: { start: dayjs("2025-02-01"), end: dayjs("2025-02-28") } });
    expect(screen.getByText(/^2 days logged, 1 counted/)).toBeInTheDocument();
    const table = screen.getByRole("region", { name: "Days left out of the averages" });
    expect(within(table).getAllByRole("row")).toHaveLength(2);
    // Still the whole history's median, not February's.
    expect(screen.getByText(/Your median logged day is 2,550 kcal/)).toBeInTheDocument();
  });

  it("has a table twin with the counted days beside each average, newest first", () => {
    localStorage.setItem("swift.chartView", "table");
    renderTab();
    const table = screen.getByRole("region", { name: "Days logged and the average counted day, month by month" });
    const rows = within(table).getAllByRole("row").map((r) => Array.from(r.children).map((c) => c.textContent));
    expect(rows[0]).toEqual(["Month", "Days logged", "Days counted", "Calories (kcal)", "Protein (g)", "Carbohydrate (g)", "Fat (g)"]);
    expect(rows[1]![1]).toBe("1");
    expect(rows.at(-1)!.slice(1, 4)).toEqual(["3", "2", "2,500"]);
  });

  it("draws a month resting on fewer than three counted days apart from the line, and names the mark", () => {
    // January has 2 counted days, February and March 1 each: every point is thin.
    renderTab();
    const keys = document.querySelectorAll("[data-thin-key]");
    expect(keys).toHaveLength(4);
    expect(keys[0]).toHaveTextContent("Fewer than 3 counted days, not joined to the line");
    expect(screen.getByRole("img", { name: /^Calories over time.*3 of 3 points drawn apart: fewer than 3 counted days/ })).toBeInTheDocument();
  });

  it("never marks a day as thin under daily grouping", () => {
    renderTab({ granularity: "daily" });
    expect(document.querySelectorAll("[data-thin-key]")).toHaveLength(0);
  });

  it("marks nothing when every month rests on enough counted days", () => {
    const full = ["2025-01", "2025-02"].flatMap((m) => [10, 11, 12].map((d) => day(`${m}-${d}`, 2500)));
    render(<NutritionTab state={{ status: "ready", days: full }} granularity="monthly" range={null} onFile={vi.fn()} />);
    expect(document.querySelectorAll("[data-thin-key]")).toHaveLength(0);
  });

  it("says so when no day falls in the range", () => {
    renderTab({ range: { start: dayjs("2026-01-01"), end: dayjs("2026-01-31") } });
    expect(screen.getByText(/^No days logged in this date range\./)).toBeInTheDocument();
    expect(screen.getByText("Nothing to average in this date range.")).toBeInTheDocument();
    expect(screen.queryByText("Days left out")).toBeNull();
  });

  it("relates intake to nothing: no workout, scan, weight or cause on the page", () => {
    const { container } = render(<NutritionTab state={{ status: "ready", days }} granularity="monthly" range={null} onFile={vi.fn()} />);
    expect(container.textContent).not.toMatch(/workout|train|weight|InBody|because|caus|deficit|surplus/i);
  });

  it("forwards a replacement file", () => {
    const { onFile } = renderTab();
    expect(screen.getByRole("button", { name: "Replace file, food diary" })).toBeInTheDocument();
    const input = document.querySelector('input[type="file"]');
    if (!input) throw new Error("expected the replace control's file input");
    const file = new File(["Date,Calories\n"], "Nutrition-Summary.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });
    expect(onFile).toHaveBeenCalledWith(file);
  });
});
