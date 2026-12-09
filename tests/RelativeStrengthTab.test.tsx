import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { RelativeStrengthTab } from "@/components/dashboard/RelativeStrengthTab";
import type { WeighIn } from "@/types/weighIn";
import { liftRow, scanRow } from "./fixtures/rows";
import { loadSampleRows } from "./fixtures/sampleRows";

const squat = (date: string, load: number, reps = 5) => liftRow(date, "Back Squat", load, { description: `Back Squat ${reps}RM` });
const weighIn = (date: string, weightLb: number): WeighIn => ({ date, weightLb, source: "manual" });

const liftTable = () => screen.getByRole("table", { name: /Heaviest logged load, body weight that day and the ratio/ });

/** A lift's card opens from its row (the Progress pattern); open it if it isn't, and return it. */
function openCard(name: string): HTMLElement {
  const button = within(liftTable()).getByRole("button", { name });
  if (button.getAttribute("aria-expanded") !== "true") fireEvent.click(button);
  return screen.getByRole("region", { name });
}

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
    expect(screen.getByRole("heading", { name: "Relative strength needs a body weight" })).toBeInTheDocument();
    // With no handlers passed there is nothing to offer, so no buttons.
    expect(screen.queryByRole("button", { name: "Log a weigh-in" })).not.toBeInTheDocument();
    expect(screen.queryByRole("table")).not.toBeInTheDocument();
  });

  it("says when no RX lift has a logged load", () => {
    render(<RelativeStrengthTab workouts={[]} scans={[]} weighIns={[weighIn("2025-01-05", 180)]} />);
    expect(screen.getByText("No RX lift has a logged load yet.")).toBeInTheDocument();
  });

  it("lists the heaviest logged set, the body weight beside it and the ratio", () => {
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225, 5)]} scans={[]} weighIns={[weighIn("2025-01-05", 180)]} />);
    const table = liftTable();
    const row = within(table).getByRole("row", { name: /Back Squat/ });
    expect(within(row).getByText("225 lb × 5")).toBeInTheDocument();
    expect(within(row).getByText("180 lb")).toBeInTheDocument();
    expect(within(row).getByText("weighed that day")).toBeInTheDocument();
    expect(within(row).getByText("1.25×")).toBeInTheDocument();
  });

  it("keeps a lift logged far from any weigh-in, and marks the ratio approximate", () => {
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225)]} scans={[scanRow("2024-01-05", { "Weight(lb)": "180.0" })]} />);
    const row = within(liftTable()).getByRole("row", { name: /Back Squat/ });
    expect(within(row).getByText("approximate")).toBeInTheDocument();
    expect(within(row).getByText(/nearest reading is \d+ days away/)).toBeInTheDocument();
  });

  const two = [squat("01/05/2025", 200), squat("04/05/2025", 230)];
  const weights = [weighIn("2025-01-05", 190), weighIn("2025-04-05", 183)];

  it("shows what moved: the ratio from and to, a split that adds up to the rise, and the plain from-to facts, all as text", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const card = openCard("Back Squat");
    // 200 lb at 190 lb is 1.05; 230 lb at 183 lb is 1.26: a rise of 0.20.
    expect(card).toHaveTextContent("1.05×");
    expect(card).toHaveTextContent("1.26×");
    expect(card).toHaveTextContent("↑ +0.20×");
    expect(card).toHaveTextContent("(+19.4%)");
    const key = within(card).getByRole("list", { name: "What moved the ratio" });
    const [load, weight] = within(key).getAllByRole("listitem").map((li) => li.textContent ?? "");
    expect(load).toBe("Heavier load raised the ratio 0.16×");
    expect(weight).toBe("Lighter body weight raised the ratio 0.04×");
    expect(0.16 + 0.04).toBeCloseTo(0.2, 2);
    expect(within(card).getByRole("img", { name: "The ratio rose 0.20×: Heavier load raised the ratio 0.16×, Lighter body weight raised the ratio 0.04×." })).toBeInTheDocument();
    expect(card).toHaveTextContent("net +0.20×");
    expect(card).toHaveTextContent("200 → 230 lb");
    expect(card).toHaveTextContent("190 → 183 lb");
    expect(within(card).getByText("Most of the change is load.")).toBeInTheDocument();
    expect(card.textContent).not.toMatch(/\bpts\b|because|due to|caused/i);
  });

  it("says when body weight took change back, and when load did not change", () => {
    const { unmount } = render(<RelativeStrengthTab workouts={[squat("01/05/2025", 200), squat("04/05/2025", 230)]} scans={[]} weighIns={[weighIn("2025-01-05", 180), weighIn("2025-04-05", 195)]} />);
    let card = openCard("Back Squat");
    const key = within(card).getByRole("list", { name: "What moved the ratio" });
    expect(key).toHaveTextContent("Heavier load raised the ratio 0.16×");
    expect(key).toHaveTextContent("Heavier body weight lowered the ratio 0.09×");
    expect(card).toHaveTextContent("Load and body weight pulled the ratio in opposite directions.");
    unmount();
    render(<RelativeStrengthTab workouts={[squat("01/05/2025", 225), squat("04/05/2025", 225)]} scans={[]} weighIns={[weighIn("2025-01-05", 200), weighIn("2025-04-05", 180)]} />);
    card = openCard("Back Squat");
    expect(card).toHaveTextContent("No change from load");
    expect(card).toHaveTextContent("Lighter body weight raised the ratio 0.13×");
    expect(card).toHaveTextContent("None of the change is load.");
  });

  describe("the split bar keeps its zero in the same place", () => {
    const pct = (el: Element | null, prop: "left" | "width"): number => parseFloat((el as HTMLElement).style[prop]);
    const part = (card: HTMLElement, name: string) => card.querySelector(`[data-part="${name}"]`);

    it("draws what raised the ratio to the right of zero, load first", () => {
      render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
      const card = openCard("Back Squat");
      const load = part(card, "load");
      const weight = part(card, "weight");
      expect(pct(load, "left")).toBeCloseTo(50, 5);
      expect(pct(weight, "left")).toBeCloseTo(pct(load, "left") + pct(load, "width"), 5);
    });

    it("draws a lighter load to the left of zero and a lighter body weight to the right, with nothing drawn over anything", () => {
      // 230 lb at 200 lb is 1.15, 210 lb at 190 lb is 1.11: the ratio fell.
      render(<RelativeStrengthTab workouts={[squat("01/05/2025", 230), squat("04/05/2025", 210)]} scans={[]} weighIns={[weighIn("2025-01-05", 200), weighIn("2025-04-05", 190)]} />);
      const card = openCard("Back Squat");
      const key = within(card).getByRole("list", { name: "What moved the ratio" });
      expect(key).toHaveTextContent("Lighter load lowered the ratio");
      expect(key).toHaveTextContent("Lighter body weight raised the ratio");
      expect(card).toHaveTextContent("↓");
      const load = part(card, "load");
      const weight = part(card, "weight");
      // Load ends at zero (the center) and runs left; body weight starts at zero and runs right.
      expect(pct(load, "left") + pct(load, "width")).toBeCloseTo(50, 5);
      expect(pct(weight, "left")).toBeCloseTo(50, 5);
      expect(within(card).getByRole("img", { name: /^The ratio fell / })).toBeInTheDocument();
    });

    it("keeps zero at the center whatever the lift did", () => {
      const { unmount } = render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
      const rising = openCard("Back Squat");
      expect(part(rising, "zero")?.className).toContain("left-1/2");
      unmount();
      render(<RelativeStrengthTab workouts={[squat("01/05/2025", 230), squat("04/05/2025", 210)]} scans={[]} weighIns={[weighIn("2025-01-05", 200), weighIn("2025-04-05", 190)]} />);
      expect(part(openCard("Back Squat"), "zero")?.className).toContain("left-1/2");
    });

    it("colors a part by the way it pushed the ratio and keeps its pattern: raised is positive, took back is negative", () => {
      // Load up and body weight up: load raised the ratio, the heavier body weight took change back.
      const { unmount } = render(<RelativeStrengthTab workouts={[squat("01/05/2025", 200), squat("04/05/2025", 230)]} scans={[]} weighIns={[weighIn("2025-01-05", 180), weighIn("2025-04-05", 195)]} />);
      let card = openCard("Back Squat");
      expect(part(card, "load")).toHaveAttribute("data-tone", "pos");
      expect(part(card, "load")?.className).toContain("bg-positive");
      expect(part(card, "weight")).toHaveAttribute("data-tone", "neg");
      expect(part(card, "weight")?.className).toContain("border-negative");
      expect((part(card, "weight") as HTMLElement).style.backgroundImage).toContain("repeating-linear-gradient");
      expect((part(card, "load") as HTMLElement).style.backgroundImage).toBe("");
      unmount();
      // Ratio fell: the lighter load took change back (negative), the lighter body weight added (positive).
      render(<RelativeStrengthTab workouts={[squat("01/05/2025", 230), squat("04/05/2025", 210)]} scans={[]} weighIns={[weighIn("2025-01-05", 200), weighIn("2025-04-05", 190)]} />);
      card = openCard("Back Squat");
      expect(part(card, "load")).toHaveAttribute("data-tone", "neg");
      expect(part(card, "load")?.className).toContain("bg-negative");
      expect(part(card, "weight")).toHaveAttribute("data-tone", "pos");
      expect(card.innerHTML).toContain("text-negative");
    });

    it("carries system colors for forced-colors mode, which drops fills, so the bar stays two different, visible fills", () => {
      render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
      const card = openCard("Back Squat");
      expect(part(card, "load")?.className).toContain("forced-colors:bg-[CanvasText]");
      expect(part(card, "weight")?.className).toContain("forced-colors:bg-[Highlight]");
      expect(part(card, "zero")?.className).toContain("forced-colors:bg-[CanvasText]");
    });

    it("keeps the net tick and its label neutral, so no accent can clash with a part's color", () => {
      render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
      const card = openCard("Back Squat");
      const label = within(card).getByText(/^net \+/);
      expect(label.className).toContain("text-foreground");
      expect(label.parentElement?.className).toContain("bg-foreground");
      expect(label.parentElement?.className).not.toMatch(/primary|accent/);
    });

    it("names the two ends of the axis", () => {
      render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
      const card = openCard("Back Squat");
      expect(card).toHaveTextContent("Ratio falls");
      expect(card).toHaveTextContent("Ratio rises");
    });
  });

  it("calls a small body-weight change within normal variation", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={[weighIn("2025-01-05", 190), weighIn("2025-04-05", 189)]} />);
    expect(openCard("Back Squat")).toHaveTextContent("within normal variation");
  });

  it("switches the chart between Ratio and Load and body weight", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    const card = openCard("Back Squat");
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
    openCard("Back Squat");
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
    const first = within(liftTable()).getAllByRole("button")[0]!;
    fireEvent.click(first);
    expect(screen.getByRole("region", { name: first.textContent ?? "" })).toBeInTheDocument();
  });

  it("lists every lift in one table and opens a lift's card only from its row", () => {
    render(<RelativeStrengthTab workouts={two} scans={[]} weighIns={weights} />);
    expect(screen.queryByRole("region", { name: "Back Squat" })).not.toBeInTheDocument();
    const button = within(liftTable()).getByRole("button", { name: "Back Squat" });
    expect(button).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByRole("region", { name: "Back Squat" })).toBeInTheDocument();
    fireEvent.click(button);
    expect(screen.queryByRole("region", { name: "Back Squat" })).not.toBeInTheDocument();
  });

  it("gives a lift with one quarter of sets a row that says so, and nothing to open", () => {
    render(<RelativeStrengthTab workouts={[squat("01/10/2026", 200)]} scans={[]} weighIns={[weighIn("2026-01-10", 180)]} />);
    const row = within(liftTable()).getByRole("row", { name: /Back Squat/ });
    expect(row).toHaveTextContent("One quarter so far, nothing to compare");
    expect(within(row).queryByRole("button")).not.toBeInTheDocument();
  });
});
