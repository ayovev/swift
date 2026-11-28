import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { RelativeStrengthTab } from "@/components/dashboard/RelativeStrengthTab";
import type { WeighIn } from "@/types/weighIn";
import { liftRow, scanRow } from "./fixtures/rows";
import { loadSampleRows } from "./fixtures/sampleRows";

const squat = (date: string, load: number, reps = 5) => liftRow(date, "Back Squat", load, { description: `Back Squat ${reps}RM` });
const weighIn = (date: string, weightLb: number): WeighIn => ({ date, weightLb, source: "manual" });

beforeEach(() => {
  try {
    window.localStorage.removeItem("swift.chartView");
  } catch {
    // jsdom storage is always there; nothing to clear otherwise.
  }
});

describe("Relative strength view", () => {
  it("says what it needs when there is no body weight at all", () => {
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225)]} scans={[]} />);
    expect(screen.getByText(/needs a body weight to divide by/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says when no RX lift has a logged load", () => {
    render(<RelativeStrengthTab workouts={[]} scans={[]} weighIns={[weighIn("2025-01-05", 180)]} />);
    expect(screen.getByText("No RX lift has a logged load yet.")).toBeInTheDocument();
  });

  it("lists the heaviest logged set, the body weight beside it and the ratio", () => {
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225, 5)]} scans={[]} weighIns={[weighIn("2025-01-05", 180)]} />);
    const table = screen.getByRole("table");
    const row = within(table).getByRole("row", { name: /Back Squat/ });
    expect(within(row).getByText("225 lb × 5")).toBeInTheDocument();
    expect(within(row).getByText("180 lb")).toBeInTheDocument();
    expect(within(row).getByText("weighed that day")).toBeInTheDocument();
    expect(within(row).getByText("1.25×")).toBeInTheDocument();
  });

  it("keeps a lift logged far from any weigh-in, and marks the ratio approximate", () => {
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225)]} scans={[scanRow("2024-01-05", { "Weight(lb)": "180.0" })]} />);
    const row = within(screen.getByRole("table")).getByRole("row", { name: /Back Squat/ });
    expect(within(row).getByText("approximate")).toBeInTheDocument();
    expect(within(row).getByText(/nearest reading is \d+ days away/)).toBeInTheDocument();
  });

  const two = [squat("01/05/2025", 200), squat("04/05/2025", 230)];
  const weights = [weighIn("2025-01-05", 190), weighIn("2025-04-05", 183)];

  it("shows what moved: the ratio from and to, a split that adds up to the rise, and the plain from-to facts, all as text", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const card = screen.getByRole("region", { name: "Back Squat" });
    // 200 lb at 190 lb is 1.05; 230 lb at 183 lb is 1.26: a rise of 0.20.
    expect(card).toHaveTextContent("1.05×");
    expect(card).toHaveTextContent("1.26×");
    expect(card).toHaveTextContent("↑ +0.20×");
    expect(card).toHaveTextContent("(+19.4%)");
    const key = within(card).getByRole("list", { name: "What moved the ratio" });
    const [load, weight] = within(key).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(load).toBe("Heavier load added 0.16×");
    expect(weight).toBe("Lighter body weight added 0.04×");
    expect(0.16 + 0.04).toBeCloseTo(0.2, 2);
    expect(within(card).getByRole("img", { name: "The ratio rose 0.20×: Heavier load added 0.16×, Lighter body weight added 0.04×." })).toBeInTheDocument();
    expect(card).toHaveTextContent("net +0.20×");
    expect(card).toHaveTextContent("200 → 230 lb");
    expect(card).toHaveTextContent("190 → 183 lb");
    expect(within(card).getByText("Most of the change is load.")).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/\bpts\b|because|due to|caused/i);
  });

  it("says when body weight took change back, and when load did not change", () => {
    const { unmount } = render(<RelativeStrengthTab workouts={[squat("01/05/2025", 200), squat("04/05/2025", 230)]} scans={[]} weighIns={[weighIn("2025-01-05", 180), weighIn("2025-04-05", 195)]} />);
    let card = screen.getByRole("region", { name: "Back Squat" });
    const key = within(card).getByRole("list", { name: "What moved the ratio" });
    expect(key).toHaveTextContent("Heavier load added 0.16×");
    expect(key).toHaveTextContent("Heavier body weight took back 0.09×");
    expect(card).toHaveTextContent("Load and body weight moved against each other.");
    unmount();
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225), squat("04/05/2025", 225)]} scans={[]} weighIns={[weighIn("2025-01-05", 200), weighIn("2025-04-05", 180)]} />);
    card = screen.getByRole("region", { name: "Back Squat" });
    expect(card).toHaveTextContent("No change from load");
    expect(card).toHaveTextContent("Lighter body weight added 0.13×");
    expect(card).toHaveTextContent("None of the change is load.");
  });

  it("calls a small body-weight change within normal variation", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={[weighIn("2025-01-05", 190), weighIn("2025-04-05", 189)]} />);
    expect(screen.getByRole("region", { name: "Back Squat" })).toHaveTextContent("within normal variation");
  });

  it("switches the chart between Ratio and Load and body weight", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const card = screen.getByRole("region", { name: "Back Squat" });
    expect(within(card).queryByRole("list", { name: "Key" })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Load and body weight" }));
    expect(within(card).getByRole("list", { name: "Key" })).toHaveTextContent("Ratio (load ÷ body weight)");
    expect(within(card).getByRole("img", { name: /indexed to 100/ })).toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Ratio" }));
    expect(within(card).queryByRole("list", { name: "Key" })).not.toBeInTheDocument();
  });

  it("has a table twin that names each point's body weight source", () => {
    window.localStorage.setItem("swift.chartView", "table");
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const twin = screen.getByRole("region", { name: /Back Squat: heaviest logged set of each quarter/ });
    const rows = within(twin).getAllByRole("row");
    // Header, then newest first.
    expect(rows[1]).toHaveTextContent("230 lb × 5");
    expect(rows[1]).toHaveTextContent("weighed that day");
    expect(rows[2]).toHaveTextContent("200 lb × 5");
  });

  it("reads the sample export without a thrown error", async () => {
    const rows = await loadSampleRows();
    render(<RelativeStrengthTab workouts={rows} scans={[]} weighIns={[weighIn("2024-01-01", 180)]} />);
    expect(screen.getAllByRole("region").length).toBeGreaterThan(1);
  });
});
