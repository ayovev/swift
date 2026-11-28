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

  it("shows what moved, with every direction and number as text", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const card = screen.getByRole("region", { name: "Back Squat" });
    const list = within(card).getByRole("list", { name: "Change in load, body weight and ratio" });
    const items = within(list).getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toMatch(/^Load.*↑ \+15\.0%$/);
    expect(items[1]).toMatch(/^Body weight.*↓ −3\.7%$/);
    expect(items[2]).toMatch(/^Ratio.*↑ \+19\.4%$/);
    expect(within(card).getByText("Ratio up 0.20×: load +30 lb, body weight −7 lb.")).toBeInTheDocument();
    expect(within(card).getByText("Most of the change is load.")).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/because|due to|caused/i);
  });

  it("switches the chart between Ratio and Load and body weight", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const card = screen.getByRole("region", { name: "Back Squat" });
    expect(within(card).queryByRole("list", { name: "Key" })).not.toBeInTheDocument();
    fireEvent.click(within(card).getByRole("button", { name: "Load and body weight" }));
    expect(within(card).getByRole("list", { name: "Key" })).toHaveTextContent("Ratio (load ÷ body weight)");
    expect(within(card).getByRole("img")).toHaveAccessibleName(/indexed to 100/);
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
