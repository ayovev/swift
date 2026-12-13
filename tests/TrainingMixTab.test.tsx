import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { TrainingMixTab } from "@/components/reports/TrainingMixTab";
import { monthAxisTicks } from "@/components/reports/TrainingMixReport";
import { PartMonthBar } from "@/components/dashboard/charts/InProgressMark";
import { buildInsights } from "@/lib/analytics/buildInsights";
import { loadSampleRows } from "./fixtures/sampleRows";

const capture = vi.fn();
vi.mock("@/lib/posthog", () => ({ capture: (e: unknown) => capture(e) }));

/** The Training mix report on the bundled sample, as of the sample's own last day so the figures are fixed. */
const rows = await loadSampleRows();
const insights = buildInsights(rows);
const AS_OF = "2026-09-11";

function renderReport() {
  return render(
    <ThemeProvider>
      <TrainingMixTab parsedRows={insights.allRows} asOf={AS_OF} />
    </ThemeProvider>
  );
}
const sheet = (): HTMLElement => screen.getByRole("article", { name: "Training mix report" });

beforeEach(() => {
  capture.mockClear();
  window.print = vi.fn();
  localStorage.clear();
});
afterEach(() => localStorage.clear());

describe("the Training mix report", () => {
  it("states how much was trained, and every section's chart with its summary sentence", () => {
    renderReport();
    const page = within(sheet());
    expect(page.getByTestId("mix-summary")).toHaveTextContent(/\d[\d,]* workouts on \d[\d,]* training days/);
    for (const id of ["mix-days", "mix-modalities", "mix-domains", "mix-movements"]) expect(page.getByTestId(id)).toBeInTheDocument();
    // Each chart is followed by its summary sentence (R-6), and carries it as its name.
    expect(page.getByText(/^Days trained per month, .* to .*\. Lowest .*highest .*latest /)).toBeInTheDocument();
    // The sentence worth reading first leads the chart, and the chart's name carries it ahead of the detail.
    expect(page.getAllByTestId("chart-lead").map((p) => p.textContent)).toEqual(expect.arrayContaining([expect.stringMatching(/^Period average: W \d+ · G \d+ · M \d+\.$/)]));
    expect(page.getByRole("img", { name: /^Period average: W \d+ · G \d+ · M \d+\. Average split of a classified workout/ })).toBeInTheDocument();
    expect(page.getByText(/add up to more than 100%/)).toBeInTheDocument();
  });

  it("keeps the ten domains as tags (separate bars, sorted) and the modalities as a split that adds to 100", () => {
    renderReport();
    const domains = within(within(sheet()).getByTestId("mix-domains")).getAllByRole("listitem");
    expect(domains).toHaveLength(10);
    const shares = domains.map((li) => Number(li.textContent!.match(/(\d+)%$/)![1]));
    expect([...shares].sort((a, b) => b - a)).toEqual(shares);
    expect(shares.reduce((n, v) => n + v, 0)).toBeGreaterThan(100);

    const key = within(sheet()).getByTestId("mix-modalities");
    expect(key).toHaveTextContent("W · ");
    expect(key).toHaveTextContent("G · ");
    expect(key).toHaveTextContent("M · ");
  });

  it("shows tables instead of charts when the app's chart preference is Table, and prints what it shows", () => {
    localStorage.setItem("swift.chartView", "table");
    renderReport();
    const page = within(sheet());
    expect(page.getByRole("region", { name: "Days trained per month" })).toBeInTheDocument();
    expect(page.getByRole("region", { name: "M/W/G split per month" })).toBeInTheDocument();
    expect(page.getByRole("region", { name: "Share of workouts touching each domain" })).toBeInTheDocument();
    expect(page.queryAllByRole("img", { name: /^Days trained per month|^Average split|^Share of workouts/ })).toHaveLength(0);
  });

  it("switches every chart to a table with the Display control", () => {
    renderReport();
    expect(within(sheet()).queryByRole("region", { name: "Days trained per month" })).toBeNull();
    fireEvent.click(within(screen.getByRole("group", { name: "Display" })).getByRole("button", { name: "Table" }));
    expect(within(sheet()).getByRole("region", { name: "Days trained per month" })).toBeInTheDocument();
  });

  it("says what Display covers and does not promise the page breaks, which the preview does not show (R-67)", () => {
    renderReport();
    expect(within(screen.getByTestId("report-controls")).getByText("Applies to every chart, here and elsewhere in Swift. Charts and tables print as shown.")).toBeInTheDocument();
    expect(document.body.textContent).not.toMatch(/What you see is what prints/);
  });

  it("offers charts or tables as a segmented control that shows which is selected, and reports only that it was used", () => {
    renderReport();
    const group = screen.getByRole("group", { name: "Display" });
    const chart = within(group).getByRole("button", { name: "Chart" });
    const table = within(group).getByRole("button", { name: "Table" });
    expect(chart).toHaveAttribute("aria-pressed", "true");
    expect(table).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(table);
    expect(table).toHaveAttribute("aria-pressed", "true");
    expect(chart).toHaveAttribute("aria-pressed", "false");
    // Choosing the one already selected changes nothing and sends nothing more.
    fireEvent.click(table);
    expect(capture.mock.calls.filter(([e]) => (e as { props?: { interaction?: string } }).props?.interaction === "chart_view_toggled")).toHaveLength(1);
  });

  it("says once how many entries sit outside the M/W/G split", () => {
    renderReport();
    expect(within(sheet()).getAllByTestId("mix-unclassified")).toHaveLength(1);
    expect(within(sheet()).getByTestId("mix-unclassified")).toHaveTextContent(/of [\d,]+ entries had no recognized movement and sit outside the M\/W\/G split\./);
  });

  it("lists the most-used movements, and leaves a section out when it is switched off", () => {
    renderReport();
    expect(within(within(sheet()).getByTestId("mix-movements")).getAllByRole("listitem").length).toBeGreaterThan(0);
    // A count and a share each have a column of their own, right-aligned, so they line up down the list (R-62).
    for (const li of within(within(sheet()).getByTestId("mix-movements")).getAllByRole("listitem")) {
      expect(li.className).toMatch(/grid-cols-\[minmax\(0,1fr\)_6\.5rem_3rem\]/);
      expect([...li.children].slice(1).every((c) => /text-right/.test(c.className) && /tabular-nums/.test(c.className))).toBe(true);
      expect(li.textContent).toMatch(/\d+ workouts?\d+%$/);
    }
    fireEvent.click(screen.getByRole("checkbox", { name: "Most-used movements" }));
    expect(within(sheet()).queryByTestId("mix-movements")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: "The ten domains" }));
    expect(within(sheet()).queryByTestId("mix-domains")).toBeNull();
  });
});

describe("months on the time axes", () => {
  const months = (n: number, from = "2022-11") => {
    const [y, m] = from.split("-").map(Number) as [number, number];
    return Array.from({ length: n }, (_, i) => {
      const idx = (m - 1) + i;
      const month = `${y + Math.floor(idx / 12)}-${String((idx % 12) + 1).padStart(2, "0")}`;
      return { month, label: month };
    });
  };

  it("names every month on a short period", () => {
    expect(monthAxisTicks(months(12))).toHaveLength(12);
    expect(monthAxisTicks(months(14))).toHaveLength(14);
  });

  it("names a calendar mark, never a smear: about a dozen labels at most, whatever the length of the log", () => {
    for (const n of [15, 24, 30, 48, 63, 120, 240]) {
      const ticks = monthAxisTicks(months(n));
      expect(ticks.length, `${n} months`).toBeLessThanOrEqual(14);
      expect(ticks.length, `${n} months`).toBeGreaterThan(1);
    }
  });

  it("puts the marks on calendar months a step divides, from January", () => {
    // 63 months from Nov 2022: every half year, January and July.
    expect(monthAxisTicks(months(63)).map((m) => m.slice(5))).toEqual(Array.from({ length: 11 }, (_, i) => (i % 2 === 0 ? "01" : "07")));
    // 24 months: every other month. 36 months: every quarter.
    expect(monthAxisTicks(months(24, "2025-01")).map((m) => m.slice(5))).toEqual(["01", "03", "05", "07", "09", "11", "01", "03", "05", "07", "09", "11"]);
    expect(monthAxisTicks(months(36, "2024-01")).map((m) => m.slice(5)).slice(0, 4)).toEqual(["01", "04", "07", "10"]);
  });
});

describe("the whole period's split and the month labels", () => {
  it("opens the split chart with one bar for the whole period, with each figure beside its color", () => {
    renderReport();
    const bar = within(sheet()).getByTestId("mix-period-split");
    expect(bar).toHaveTextContent("Whole period");
    expect(bar).toHaveTextContent(/W · Weightlifting.*\d+%/);
    expect(bar).toHaveTextContent(/G · Gymnastics.*\d+%/);
    expect(bar).toHaveTextContent(/M · Cardio.*\d+%/);
    // The three figures are the lead sentence's (rounded the same way), so the bar and the sentence cannot disagree.
    const lead = within(sheet()).getAllByTestId("chart-lead").find((p) => /^Period average/.test(p.textContent ?? ""))!.textContent!;
    for (const [, letter, n] of lead.matchAll(/([WGM]) (\d+)/g)) {
      expect(bar.textContent).toMatch(new RegExp(`${letter} · [^%]*[^\\d]${n}%`));
    }
    // Whole numbers on the same rule as the monthly bars and Overview's, so the three add to 100 (independent rounding gave 99 or 101).
    expect([...lead.matchAll(/[WGM] (\d+)/g)].reduce((t, m) => t + Number(m[1]), 0)).toBe(100);
  });

  it("names a month with its year, never as two digits that read as a day", () => {
    localStorage.setItem("swift.chartView", "table");
    renderReport();
    const days = within(sheet()).getByRole("region", { name: "Days trained per month" });
    const labels = within(days).getAllByRole("row").slice(1).map((r) => within(r).getAllByRole("cell")[0]!.textContent ?? "");
    expect(labels.length).toBeGreaterThan(12);
    expect(labels.every((l) => /^[A-Z][a-z]{2} \d{4}( \(partial\))?$/.test(l))).toBe(true);
    expect(sheet().textContent).not.toMatch(/\b[A-Z][a-z]{2} \d{2}\b(?!,)(?! \d)/);
  });

  it("lists the whole period first in the table twin, then the months newest first", () => {
    localStorage.setItem("swift.chartView", "table");
    renderReport();
    const table = within(sheet()).getByRole("region", { name: "M/W/G split per month" });
    const rows = within(table).getAllByRole("row").slice(1);
    expect(within(rows[0]!).getAllByRole("cell")[0]).toHaveTextContent("Whole period");
    expect(within(rows[1]!).getAllByRole("cell")[0]).toHaveTextContent("Sep 2026 (partial)");
  });
});

describe("a partial month on the month charts", () => {
  it("keys the hatch that marks a month the period cuts, on both month charts, so it does not read as a drop", () => {
    renderReport();
    expect(within(within(sheet()).getByTestId("mix-days")).getByTestId("mix-days-key")).toHaveTextContent("Partial month");
    expect(within(within(sheet()).getByTestId("mix-modalities")).getByTestId("mix-split-key")).toHaveTextContent("Partial month");
  });

  it("says which months are partial months in words, since the axis names a month plainly and the hatch is a mark", () => {
    renderReport();
    const page = within(sheet());
    expect(page.getByRole("img", { name: /Days trained per month, .*\(partial\)/ })).toBeInTheDocument();
    expect(page.getByRole("img", { name: /Each month adds to 100\. .*(is a partial month|are partial months)\./ })).toBeInTheDocument();
  });

  it("names no hatch in the table twin, where the row already says (partial)", () => {
    localStorage.setItem("swift.chartView", "table");
    renderReport();
    expect(within(sheet()).queryByTestId("mix-days-key")).toBeNull();
    expect(within(sheet()).queryByTestId("mix-split-key")).toBeNull();
  });

  it("draws a partial month's segment as its own color hatched and outlined, and any other month's solid", () => {
    const { container, rerender } = render(<svg><PartMonthBar patternId="p" x={0} y={0} width={10} height={20} fill="#2a9d3a" payload={{ partial: true }} /></svg>);
    const rect = container.querySelector("rect")!;
    expect(rect).toHaveAttribute("fill", "url(#p)");
    expect(rect).toHaveAttribute("stroke", "#2a9d3a");
    expect(rect).toHaveAttribute("data-partial", "true");
    rerender(<svg><PartMonthBar patternId="p" x={0} y={0} width={10} height={20} fill="#2a9d3a" payload={{ partial: false }} /></svg>);
    const solid = container.querySelector("rect")!;
    expect(solid).toHaveAttribute("fill", "#2a9d3a");
    expect(solid).not.toHaveAttribute("data-partial");
  });
});

describe("the period", () => {
  it("uses the app's presets and narrows the report to the period", () => {
    renderReport();
    const group = screen.getByRole("group", { name: "Period, for all four reports" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "All time", "Last month", "Last 3 months", "Last 6 months", "Last 9 months", "Last year", "Custom",
    ]);
    const all = within(sheet()).getByTestId("mix-summary").textContent!;
    fireEvent.click(screen.getByRole("button", { name: "Last 3 months" }));
    expect(screen.getByTestId("report-period")).toHaveTextContent("Jun 11, 2026 – Sep 11, 2026");
    expect(within(sheet()).getByTestId("mix-summary").textContent).not.toBe(all);
  });

  it("reports a closed block through its last day, with nothing after it", () => {
    renderReport();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2025-01-06" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2025-06-30" } });
    const page = within(sheet());
    expect(page.getByTestId("report-period")).toHaveTextContent("Jan 6, 2025 – Jun 30, 2025");
    expect(page.getByText(/Report covers through Jun 30, 2025\./)).toBeInTheDocument();
  });

  it("says so, and draws nothing, for a period with no workouts", () => {
    renderReport();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2020-01-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2020-12-31" } });
    expect(within(sheet()).getByTestId("mix-empty")).toHaveTextContent("No workouts were logged in this period.");
    expect(within(sheet()).queryByTestId("mix-days")).toBeNull();
  });
});

describe("the coach's report and printing", () => {
  it("prints the coach note at the end, only for a coach", () => {
    renderReport();
    expect(screen.queryByLabelText(/^Coach note/)).toBeNull();
    localStorage.setItem("swift.audience", "coach");
    renderReport();
    fireEvent.change(screen.getByLabelText(/^Coach note/), { target: { value: "Good volume this block." } });
    const note = within(screen.getAllByRole("article", { name: "Training mix report" })[1]!).getByTestId("report-note");
    expect(note).toHaveTextContent("Good volume this block.");
  });

  it("reports only that a Training mix report was generated, and for whom", () => {
    localStorage.setItem("swift.audience", "coach");
    renderReport();
    fireEvent.change(screen.getByLabelText(/^Coach note/), { target: { value: "A private note" } });
    fireEvent.click(screen.getByRole("button", { name: /Print or save as PDF/ }));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith({ name: "report_generated", props: { report_kind: "training-mix", audience: "coach" } });
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/private|Squat|Fran/i);
  });

  it("keeps the controls out of print, so the sheet is all that prints", () => {
    renderReport();
    expect(screen.getByRole("button", { name: /Print or save as PDF/ }).closest(".print\\:hidden")).not.toBeNull();
    expect(sheet().closest(".print\\:hidden")).toBeNull();
  });
});
