import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import dayjs from "dayjs";
import { OverviewTab } from "@/components/dashboard/OverviewTab";
import { buildInsights } from "@/lib/analytics/buildInsights";
import { buildTrainingMix } from "@/lib/analytics/trainingMix";
import { wholeShares } from "@/lib/classify/classifyModality";
import { MODALITY_DRAW_ORDER } from "@/components/dashboard/charts/chartUtils";
import { loadSampleRows } from "./fixtures/sampleRows";

/**
 * Overview's "Showing up" panel and the Training mix report draw the same two charts (days trained and the M/W/G split, by month) from
 * the same builders, so a month they both cover completely must read the same in both. A month the report's period cuts is partial
 * there and is not compared (Overview counts the whole month).
 */

vi.mock("@/lib/posthog", () => ({ capture: vi.fn() }));

const rows = await loadSampleRows();
const insights = buildInsights(rows);
const TODAY = "2026-09-11";

beforeEach(() => localStorage.setItem("swift.chartView", "table"));
afterEach(() => localStorage.clear());

/** Overview's table twin: month label -> [days, M, W, G] as printed. */
function overviewTable(): Map<string, string[]> {
  render(<OverviewTab insights={insights} workouts={rows} asOf={TODAY} />);
  const table = screen.getByRole("region", { name: /Days trained and the weightlifting, gymnastics and cardio split/ });
  const out = new Map<string, string[]>();
  for (const tr of within(table).getAllByRole("row").slice(1)) {
    const cells = within(tr).getAllByRole("cell").map((c) => c.textContent ?? "");
    out.set(cells[0]!.replace(/ \(so far\)$/, ""), cells.slice(1));
  }
  return out;
}

describe("Overview and the Training mix report", () => {
  it("print the same days trained and the same M/W/G whole numbers for every month both cover completely", () => {
    const overview = overviewTable();
    // A period of the same 12 calendar months, starting on a first of the month so no month is cut at the start.
    const mix = buildTrainingMix(insights.allRows, "2025-10-01", TODAY);
    let compared = 0;
    for (const [i, m] of mix.months.entries()) {
      if (m.partial) continue;
      const printed = overview.get(dayjs(`${m.month}-01`).format("MMMM YYYY"));
      expect(printed, m.month).toBeDefined();
      expect(printed![0], `${m.month} days`).toBe(String(m.days));
      const split = mix.mix[i]!.split;
      const whole = split ? wholeShares(split) : null;
      MODALITY_DRAW_ORDER.forEach((k, j) => expect(printed![j + 1], `${m.month} ${k}`).toBe(whole ? `${whole[k]}%` : "—"));
      if (whole) expect(MODALITY_DRAW_ORDER.reduce((n, k) => n + whole[k], 0)).toBe(100);
      compared++;
    }
    expect(compared).toBeGreaterThanOrEqual(10);
  });

  it("reads a month's three shares as adding to 100 in Overview too (independent rounding read 101 for Nov 2022)", () => {
    const all = buildInsights(rows).allRows;
    const early = buildTrainingMix(all, "2022-11-01", "2022-11-30").mix[0]!.split!;
    expect(wholeShares(early)).toEqual({ M: 9, W: 59, G: 32 });
  });
});
