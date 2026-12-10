import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { IntakeWeightTab, ProteinTab, changeText } from "@/components/dashboard/NutritionInsightsTab";
import type { NutritionDay, NutritionState } from "@/types/nutrition";
import type { WeighIn } from "@/types/weighIn";

afterEach(() => {
  cleanup();
  localStorage.removeItem("swift.chartView");
});

const AS_OF = "2025-03-31";
const day = (date: string, kcal: number, proteinG = 180): NutritionDay => ({ date, kcal, proteinG, carbsG: 250, fatG: 80 });
const weighIn = (date: string, weightLb: number): WeighIn => ({ date, weightLb, source: "manual" });

// Median 2,550: Jan 1 is implausible (over 5,100), Feb 2 partly logged (under 1,275).
const days = [
  day("2025-01-01", 9000),
  day("2025-01-02", 2400, 170),
  day("2025-01-03", 2600, 190),
  day("2025-02-01", 2500, 200),
  day("2025-02-02", 600),
  day("2025-03-01", 2700, 160),
];
const ready: NutritionState = { status: "ready", days };
const weighIns = [weighIn("2025-01-02", 200), weighIn("2025-03-01", 180)];

type Props = Parameters<typeof ProteinTab>[0];
const props = (over: Partial<Props> = {}): Props => ({ nutrition: ready, onNutritionFile: vi.fn(), scans: [], weighIns, asOf: AS_OF, ...over });

describe("both views without a file", () => {
  it("say what they need and offer the upload here", () => {
    for (const [View, name] of [
      [ProteinTab, "Protein"],
      [IntakeWeightTab, "Intake and weight"],
    ] as const) {
      const onNutritionFile = vi.fn();
      const { container } = render(<View {...props({ nutrition: { status: "idle" }, onNutritionFile })} />);
      expect(screen.getByRole("heading", { name: `${name} needs your food diary` })).toBeInTheDocument();
      expect(container).toHaveTextContent("Nutrition-Summary");
      expect(container).toHaveTextContent("your Cal AI report");
      expect(screen.getByRole("button", { name: "Add your food diary" })).toBeInTheDocument();
      cleanup();
    }
  });

  it("state a refused file plainly", () => {
    render(<ProteinTab {...props({ nutrition: { status: "error", message: "This doesn't look like a MyFitnessPal Nutrition Summary." } })} />);
    expect(screen.getByRole("alert")).toHaveTextContent("This doesn't look like a MyFitnessPal Nutrition Summary.");
  });
});

describe("ProteinTab", () => {
  it("needs a body weight, as Relative strength does", () => {
    const onBodyCompFile = vi.fn();
    const onOpenBody = vi.fn();
    render(<ProteinTab {...props({ weighIns: [] })} onBodyCompFile={onBodyCompFile} onOpenBody={onOpenBody} />);
    expect(screen.getByRole("heading", { name: "Protein per pound needs a body weight" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add your InBody file" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Log a weigh-in" }));
    expect(onOpenBody).toHaveBeenCalledOnce();
  });

  it("states protein per pound per counted day, with the days behind it and what was left out", () => {
    const { container } = render(<ProteinTab {...props()} />);
    // Jan 2 170/200, Jan 3 190/200, Feb 1 200/180, Mar 1 160/180: mean 0.95.
    expect(screen.getByText("Protein per pound of body weight").nextElementSibling).toHaveTextContent("0.95 g/lb");
    expect(container).toHaveTextContent("Per counted day, over 4 days. 2 logged days left out as partly logged or implausible, listed on Nutrition.");
    // Feb 1 is 28 days from the nearest reading: counted, and marked approximate.
    expect(container).toHaveTextContent("1 day used a body weight from a reading more than 21 days away, so its figure is approximate.");
  });

  it("lists each month in the table, newest first, with the approximate days", () => {
    localStorage.setItem("swift.chartView", "table");
    render(<ProteinTab {...props()} />);
    const table = screen.getByRole("table", { name: "Protein per counted day, month by month" });
    const rows = within(table).getAllByRole("row").slice(1).map((r) => [...r.querySelectorAll("th,td")].map((c) => c.textContent));
    expect(rows.slice(0, 3)).toEqual([
      ["Mar '25", "1", "160", "0.89", "0"],
      ["Feb '25", "1", "200", "1.11", "1"],
      ["Jan '25", "2", "180", "0.90", "0"],
    ]);
  });

  it("takes its own period, from the app's presets, defaulting to the last six months", () => {
    const { container } = render(<ProteinTab {...props({ asOf: "2025-12-31" })} />);
    expect(screen.getByRole("button", { name: "Last 6 months" })).toHaveAttribute("aria-pressed", "true");
    // The log ends in March, so the last six months from December hold nothing, and the view says where the log is.
    expect(container).toHaveTextContent("No counted day in this period. Your nutrition log runs from Jan 1, 2025 to Mar 1, 2025.");
    fireEvent.click(screen.getByRole("button", { name: "All time" }));
    expect(container).toHaveTextContent("Per counted day, over 4 days.");
  });
});

describe("IntakeWeightTab", () => {
  it("shows average intake and the weight change on the same period, and relates them in no sentence", () => {
    const { container } = render(<IntakeWeightTab {...props()} />);
    const intake = screen.getByText("Intake").closest("[data-slot=card]") as HTMLElement;
    expect(within(intake).getByText("Calories").nextElementSibling).toHaveTextContent("2,550kcal");
    expect(intake).toHaveTextContent("Per counted day, over 4 days. 2 logged days left out");
    const weight = screen.getByText("Body weight").closest("[data-slot=card]") as HTMLElement;
    expect(weight).toHaveTextContent("200 lb to 180 lb, down 20 lb");
    expect(weight).toHaveTextContent("First reading in this period (Jan 2, 2025) to the last (Mar 1, 2025), over 2 readings.");
    expect(container).toHaveTextContent("Swift doesn't estimate what you burned, and a food diary misses days, so it draws no conclusion from the two.");
    expect(container.textContent).not.toMatch(/because|caused|due to|deficit|surplus/i);
  });

  it("lists each month's intake and weight in the table", () => {
    localStorage.setItem("swift.chartView", "table");
    render(<IntakeWeightTab {...props({ weighIns: [weighIn("2025-01-02", 200), weighIn("2025-01-30", 197), weighIn("2025-03-01", 180)] })} />);
    const table = screen.getByRole("table", { name: "Intake per counted day and body weight, month by month" });
    const rows = within(table).getAllByRole("row").slice(1).map((r) => [...r.querySelectorAll("th,td")].map((c) => c.textContent));
    expect(rows[0]).toEqual(["Mar '25", "1", "2,700", "160", "250", "80", "180 lb, one reading"]);
    expect(rows[1]).toEqual(["Feb '25", "1", "2,500", "200", "250", "80", "—"]);
    expect(rows[2]![0]).toBe("Jan '25");
    expect(rows[2]![6]).toBe("200 lb to 197 lb, within normal variation");
  });

  it("still shows intake with no body weight, and says what weight needs", () => {
    render(<IntakeWeightTab {...props({ weighIns: [] })} />);
    expect(screen.getByText("No body weight yet. Add an InBody file or a weigh-in under Body.")).toBeInTheDocument();
    expect(screen.getByText("Calories").nextElementSibling).toHaveTextContent("2,550kcal");
  });

  it("words a change by what the scale said and never why", () => {
    expect(changeText(188, 184, { kind: "change", lb: -4 })).toBe("188 lb to 184 lb, down 4 lb");
    expect(changeText(184, 188.25, { kind: "change", lb: 4.25 })).toBe("184 lb to 188.3 lb, up 4.3 lb");
    expect(changeText(188, 187, { kind: "within" })).toBe("188 lb to 187 lb, within normal variation");
  });
});
