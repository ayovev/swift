import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { ReportsTab } from "@/components/reports/ReportsTab";
import { clearBrand, updateBrand } from "@/lib/brand/brandStore";
import type { TimelineEntry } from "@/types/timeline";
import { scanRow } from "./fixtures/rows";
import { loadSampleRows } from "./fixtures/sampleRows";

const capture = vi.fn();
vi.mock("@/lib/posthog", () => ({ capture: (e: unknown) => capture(e) }));

/** The Progress report on the bundled sample, as of the sample's own last day so the figures are fixed. */
const rows = await loadSampleRows();
const AS_OF = "2026-09-11";
// A 1x1 PNG, enough for parseBrand to accept as a logo.
const PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

function renderReport(props: Partial<Parameters<typeof ReportsTab>[0]> = {}) {
  return render(
    <ThemeProvider>
      <ReportsTab workouts={rows} asOf={AS_OF} {...props} />
    </ThemeProvider>
  );
}

const changed: TimelineEntry = { id: "c", initiation: "changed", area: "training", name: "Strength block", startDate: "2025-01-06", endDate: "2025-06-30" };
const happened: TimelineEntry = { id: "h", initiation: "happened", area: "travel", name: "Two weeks abroad", startDate: "2025-03-01", endDate: "2025-03-14" };
const sheet = (): HTMLElement => screen.getByRole("article", { name: "Progress report" });

beforeEach(() => {
  capture.mockClear();
  window.print = vi.fn();
  localStorage.clear();
  clearBrand();
});
afterEach(() => {
  localStorage.clear();
  clearBrand();
});

describe("the Progress report", () => {
  it("prints the headline and each verdict from Progress's own words, with est. 1RM on a lift", () => {
    renderReport();
    const page = within(sheet());
    expect(page.getByText("Improving")).toBeInTheDocument();
    expect(page.getByRole("heading", { name: "Lifts and benchmarks" })).toBeInTheDocument();
    expect(page.getAllByText(/est\. 1RM/).length).toBeGreaterThan(0);
    // A verdict is a glyph and a word, never color alone.
    expect(sheet().querySelector("[data-verdict='up']")).not.toBeNull();
  });

  it("says its basis in the footer (the log's last day) and the report date in the header", () => {
    renderReport();
    expect(within(sheet()).getByText(/^Workout log through /)).toBeInTheDocument();
    expect(within(sheet()).getByTestId("report-prepared")).toHaveTextContent("Prepared Sep 11, 2026");
  });

  it("compares with an earlier date only when a period is chosen, and prints which date it compared from", () => {
    renderReport();
    expect(within(sheet()).queryByTestId("report-since")).toBeNull();
    expect(within(sheet()).queryByText(/^Compared from/)).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    expect(within(sheet()).getByTestId("report-since")).toBeInTheDocument();
    expect(within(sheet()).getByText("Compared since Mar 11, 2026.")).toBeInTheDocument();
  });

  it("offers the app's own presets, the same ones the Training date range and the Progress filter use", () => {
    renderReport();
    const group = screen.getByRole("group", { name: "Period, for all four reports" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "All time", "Last month", "Last 3 months", "Last 6 months", "Last 9 months", "Last year", "Custom",
    ]);
  });

  it("refuses a custom period whose start is not before its end, and prints no comparison for it", () => {
    renderReport();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-06-01" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-03-01" } });
    expect(screen.getByRole("alert")).toHaveTextContent("The start must be before the end");
    expect(within(sheet()).queryByTestId("report-since")).toBeNull();
  });

  it("reports a closed block as it stood on its last day, and says it covers through that day", () => {
    renderReport();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2025-01-06" } });
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2025-06-30" } });
    const page = within(sheet());
    expect(page.getByTestId("report-period")).toHaveTextContent("Jan 6, 2025 – Jun 30, 2025");
    // The full-history caveat lives in the body now, under the headline, not in the header.
    expect(page.getByTestId("report-history-note")).toHaveTextContent("Verdicts use the full history, up to Jun 30, 2025, not only the period.");
    expect(page.getByText("Compared from Jan 6, 2025 to Jun 30, 2025.")).toBeInTheDocument();
    // The date is printed once, in the band: no section repeats it.
    expect(page.getAllByText(/Jan 6, 2025/)).toHaveLength(2);
    expect(page.getByText(/Report covers through Jun 30, 2025\./)).toBeInTheDocument();
    // Nothing logged after the end is in it: the footer's basis is the last workout on or before it.
    expect(page.getByText(/Workout log through (?:Jun \d+|May \d+), 2025\./)).toBeInTheDocument();
    expect(page.getByRole("columnheader", { name: "At the end" })).toBeInTheDocument();
  });

  it("leaves a section out when it is switched off", () => {
    renderReport();
    fireEvent.click(screen.getByRole("checkbox", { name: "Lifts and benchmarks" }));
    expect(within(sheet()).queryByTestId("report-verdicts")).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Not judged/ }));
    expect(within(sheet()).getByTestId("report-not-judged")).toBeInTheDocument();
  });
});

describe("PRs since the comparison date", () => {
  it("lists the PRs flagged in SugarWOD after the chosen date, and only when a date is chosen", () => {
    renderReport();
    expect(within(sheet()).queryByTestId("report-prs")).toBeNull();
    expect(screen.getByRole("checkbox", { name: /^PRs in the period/ })).toBeDisabled();

    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    const prs = within(sheet()).getByTestId("report-prs");
    expect(within(prs).getByRole("heading", { name: "PRs in the period" })).toBeInTheDocument();
    expect(within(prs).getAllByRole("listitem").length).toBeGreaterThan(0);
    expect(within(prs).getByText(/flagged in SugarWOD/)).toBeInTheDocument();
  });

  it("leaves the section out when it is switched off", () => {
    renderReport();
    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /^PRs in the period/ }));
    expect(within(sheet()).queryByTestId("report-prs")).toBeNull();
  });
});

describe("one table for a period's lifts and benchmarks", () => {
  // The comparison and the verdict list used to print every changed lift twice (a "then and now" table, then the same lifts again as
  // verdicts), with the comparison date repeated in each heading. With a period chosen they are one table.
  const lastYear = () => fireEvent.click(screen.getByRole("button", { name: "Last year" }));

  it("lists each lift once, with its then, its now, what changed and its sessions in the period", () => {
    renderReport();
    lastYear();
    const section = within(sheet()).getByTestId("report-verdicts");
    expect(within(section).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Lift or benchmark", "Then", "Now", "What changed", "Sessions in period"]);
    const names = within(section).getAllByRole("rowheader").map((h) => h.textContent);
    expect(new Set(names).size).toBe(names.length);
    // No second section lists the same lifts as "then and now".
    expect(within(sheet()).queryByRole("heading", { name: "What changed in the period" })).toBeNull();
    // A lift that changed carries its est. 1RM change in the same row.
    const row = within(section).getAllByRole("row").find((r) => /Back Squat/.test(r.textContent ?? ""));
    expect(row).toBeDefined();
    expect(row).toHaveTextContent(/est\. 1RM/);
  });

  it("names what the windows and the session count each count, with each window's label and months on one line", () => {
    renderReport();
    lastYear();
    const section = within(sheet()).getByTestId("report-verdicts");
    // The windows are sessions of the whole history; the last column is only what was logged inside the period. Neither is just "Sessions".
    const windows = within(section).getAllByTestId("report-windows");
    expect(windows.length).toBeGreaterThan(0);
    for (const w of windows) {
      const lines = Array.from(w.querySelectorAll("p"));
      expect(lines.map((l) => l.textContent)).toEqual([
        expect.stringMatching(/^Last \d+ sessions: \S/),
        expect.stringMatching(/^Previous \d+ sessions: \S/),
      ]);
      // The label and the months are each unbreakable, so a narrow sheet wraps between them and never inside a date range.
      for (const l of lines) {
        const pieces = Array.from(l.querySelectorAll("span"));
        expect(pieces).toHaveLength(2);
        for (const piece of pieces) expect(piece).toHaveClass("whitespace-nowrap");
      }
    }
    expect(within(section).queryByText(/·\s*Previous \d+:/)).toBeNull();
  });

  it("scrolls a table that is too wide for the screen, in a named region that print leaves alone (R-70)", () => {
    renderReport();
    lastYear();
    // jsdom has no layout, so this pins the classes the Chromium measurement found necessary: at 375 to 1100px the pill columns overran their cells.
    const check = (testId: string, minWidth: string) => {
      const region = within(within(sheet()).getByTestId(testId)).getByTestId("report-scroll");
      expect(region).toHaveAttribute("role", "region");
      expect(region).toHaveAttribute("tabindex", "0");
      expect(region).toHaveAccessibleName(/lift.*benchmark/i);
      expect(region.className).toMatch(/overflow-x-auto/);
      expect(region.className).toMatch(/print:overflow-visible/);
      const table = region.querySelector("table")!;
      expect(table.className).toContain(minWidth);
      expect(table.className).toContain("print:min-w-0");
    };
    // The sheet's own table is fixed-layout, or its one cell grows to the inner table's floor and the whole page scrolls sideways (measured at 375 and 768px).
    expect(sheet().querySelector("table.report-table")).toHaveClass("table-fixed");
    check("report-verdicts", "min-w-[42rem]");
    fireEvent.click(screen.getByRole("checkbox", { name: "Lifts and benchmarks" }));
    check("report-since", "min-w-[34rem]");
  });

  it("leads with the lifts that changed", () => {
    renderReport();
    lastYear();
    const rows = within(within(sheet()).getByTestId("report-verdicts")).getAllByRole("row").slice(1);
    const firstUnchanged = rows.findIndex((r) => {
      const [then, now] = within(r).getAllByRole("cell");
      return then?.textContent === now?.textContent;
    });
    expect(firstUnchanged).toBeGreaterThan(0);
    // After the first row that did not change, no later row changed.
    for (const r of rows.slice(firstUnchanged)) {
      const [then, now] = within(r).getAllByRole("cell");
      expect(then?.textContent).toBe(now?.textContent);
    }
  });

  it("says a move up to RX has aged out, so a lift does not look as if it fell", () => {
    renderReport();
    lastYear();
    // A vote for a move up to RX lasts a year; past it the lift reads as thin, which on a then and now looks like a regression.
    expect(within(sheet()).getAllByText(/Moved up to RX in [A-Z][a-z]{2} \d{4}, after \d+ Scaled sessions?\. That was over 12 months ago, so it no longer counts toward the headline\./).length).toBeGreaterThan(0);
  });

  it("falls back to a then-and-now table, with the date once, when the verdict list is switched off", () => {
    renderReport();
    lastYear();
    fireEvent.click(screen.getByRole("checkbox", { name: "Lifts and benchmarks" }));
    const since = within(sheet()).getByTestId("report-since");
    expect(within(since).getByRole("heading", { name: "What changed in the period" })).toBeInTheDocument();
    expect(within(since).getByRole("columnheader", { name: "Sessions in period" })).toBeInTheDocument();
    expect(sheet().textContent?.match(/Sep 11, 2025/g)).toHaveLength(2); // the header's period and the band's "Compared since"
  });
});

describe("the PR list", () => {
  const lastYear = () => fireEvent.click(screen.getByRole("button", { name: "Last year" }));

  it("says how many PRs there are and how many it lists, newest first", () => {
    renderReport();
    lastYear();
    const prs = within(sheet()).getByTestId("report-prs");
    const total = Number(/(\d+) flagged in SugarWOD/.exec(prs.textContent ?? "")?.[1]);
    expect(total).toBeGreaterThan(20);
    expect(prs).toHaveTextContent(`${total} flagged in SugarWOD. The newest 20 are listed.`);
    expect(within(prs).getAllByRole("listitem")).toHaveLength(20);
  });

  it("leads its controls with Print, and says once, on the control, that the period is shared (R-63)", () => {
    renderReport();
    const panel = screen.getByTestId("report-controls");
    // Print is the panel's first block, so it is in view on arrival and while the panel sticks.
    expect(panel.firstElementChild).toBe(within(panel).getByTestId("report-print"));
    expect(within(panel.firstElementChild as HTMLElement).getByRole("button", { name: /^Print or save as PDF/ })).toBeInTheDocument();
    expect(within(panel).getByText("Period, for all four reports")).toBeInTheDocument();
    // The old per-report wording ("the report's own") contradicted the shared period, and the page no longer repeats it.
    expect(document.body.textContent).not.toMatch(/the report's own|One period covers all four reports|does not follow the Training date range/);
  });

  it("lays the sheet on a surround on screen and takes it away in print, and the sheet's border with it (R-61)", () => {
    renderReport();
    const surround = screen.getByTestId("report-surround");
    expect(surround).toContainElement(sheet());
    expect(surround.className).toMatch(/sm:bg-muted/);
    expect(surround.className).toMatch(/print:bg-transparent/);
    expect(surround.className).toMatch(/print:p-0/);
    expect(sheet().className).toMatch(/print:border-0/);
  });

  it("sets the PR list in two columns with each date under its lift, not at the far edge of the row (R-60)", () => {
    renderReport();
    lastYear();
    const list = within(sheet()).getByTestId("report-pr-list");
    expect(list.className).toMatch(/sm:columns-2/);
    for (const li of within(list).getAllByRole("listitem")) {
      // A row is never split across a column or a page, and its date follows the lift inside the same item.
      expect(li.className).toMatch(/break-inside-avoid/);
      expect(li.textContent).toMatch(/[A-Z][a-z]{2} \d{1,2}, \d{4}$/);
    }
  });

  it("lists every PR when asked, and offers that only when there are more than it lists", () => {
    renderReport();
    expect(screen.queryByRole("checkbox", { name: /^Every PR/ })).toBeNull();
    lastYear();
    const every = screen.getByRole("checkbox", { name: /^Every PR, not only the newest 20/ });
    fireEvent.click(every);
    const prs = within(sheet()).getByTestId("report-prs");
    const total = Number(/(\d+) flagged in SugarWOD/.exec(prs.textContent ?? "")?.[1]);
    expect(within(prs).getAllByRole("listitem")).toHaveLength(total);
    expect(prs).not.toHaveTextContent(/are listed/);
    // With the PR section off the sub-option cannot apply, so it shows unticked as well as disabled.
    fireEvent.click(screen.getByRole("checkbox", { name: /^PRs in the period/ }));
    expect(screen.getByRole("checkbox", { name: /^Every PR/ })).toBeDisabled();
    expect(screen.getByRole("checkbox", { name: /^Every PR/ })).not.toBeChecked();
  });

  it("sets a title SugarWOD holds in capitals the way the other titles read, and leaves a typed title alone", () => {
    renderReport();
    lastYear();
    const text = within(sheet()).getByTestId("report-prs").textContent ?? "";
    expect(text).toMatch(/Hang Power Clean/);
    expect(text).not.toMatch(/HANG POWER CLEAN/);
    expect(text).toMatch(/Snatch Balance 5 x 3/);
    expect(text).toMatch(/Push Press 8x2/);
  });
});

describe("Changes made", () => {
  it("has no section, and a disabled switch that says why, when the Timeline has no entries", () => {
    renderReport();
    expect(within(sheet()).queryByTestId("report-changes")).toBeNull();
    expect(screen.getByRole("checkbox", { name: /^Changes made/ })).toBeDisabled();
  });

  it("gives an entry with no before and after one line, leaving the shortfall's detail to the Timeline", () => {
    const short: TimelineEntry = { id: "s", initiation: "changed", area: "training", name: "Two-week test", startDate: "2025-06-02", endDate: "2025-06-15" };
    renderReport({ timeline: [short] });
    const item = within(within(sheet()).getByTestId("report-changes")).getByTestId("report-change");
    expect(item).toHaveTextContent(/Not enough sessions on both sides to compare: \d+ of the 3 lifts or benchmarks it needs\./);
    expect(item).not.toHaveTextContent(/Closest|sessions before|more$/);
  });

  it("gives an entry with a result a card, and lists the entries without one together, so a line with nothing to say does not sit between results", () => {
    // Fixed from the sample: Mar 2024's 5/3/1 block has enough sessions on both sides for a result; the others here have none to compare.
    const withResult: TimelineEntry = { id: "r", initiation: "changed", area: "training", name: "Started 5/3/1", startDate: "2024-02-21", endDate: "2024-05-14" };
    renderReport({ timeline: [changed, withResult, happened] });
    const section = within(sheet()).getByTestId("report-changes");
    const cards = section.querySelectorAll("li.report-card");
    expect(cards).toHaveLength(1);
    expect(within(cards[0] as HTMLElement).getByRole("heading", { name: "Started 5/3/1" })).toBeInTheDocument();
    expect(cards[0]).toHaveTextContent(/Improving|Steady|Declining/);

    const rest = within(within(section).getByTestId("report-uncompared"));
    expect(rest.getByRole("heading", { name: "No before and after" })).toBeInTheDocument();
    const items = rest.getAllByTestId("report-change");
    expect(items.map((i) => i.querySelector(".font-medium")?.textContent)).toEqual(["Strength block", "Two weeks abroad"]);
    // Something that happened is context only; it carries no shortfall line.
    expect(items[1]).toHaveTextContent("Happened · Travel");
    expect(items[1]).not.toHaveTextContent(/Not enough sessions/);
  });

  it("limits the entries to those that touch the chosen period", () => {
    renderReport({ timeline: [changed, happened] });
    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    // Both entries ended in 2025, before Mar 11, 2026.
    expect(within(sheet()).queryByTestId("report-changes")).toBeNull();
  });

  it("prints body weight over an entry only when that section is on, and offers it only with readings", () => {
    const scans = [scanRow("2025-01-06", { "Weight(lb)": "190.0" }), scanRow("2025-06-30", { "Weight(lb)": "180.0" })];
    renderReport({ timeline: [changed], scans });
    expect(within(sheet()).queryByText(/Body weight over this entry/)).toBeNull();
    fireEvent.click(screen.getByRole("checkbox", { name: /^Body weight over each entry/ }));
    expect(within(sheet()).getByText(/Body weight over this entry: 190 lb to 180 lb, down 10 lb/)).toBeInTheDocument();
  });

  it("disables the body switch and says why when there are no readings", () => {
    renderReport({ timeline: [changed] });
    expect(screen.getByRole("checkbox", { name: /^Body weight over each entry/ })).toBeDisabled();
    expect(screen.getByText(/needs InBody scans or weigh-ins/)).toBeInTheDocument();
  });
});

describe("the coach's report", () => {
  beforeEach(() => localStorage.setItem("swift.audience", "coach"));

  it("prints the coach note at the end, after the report body, and only when there is one", () => {
    renderReport();
    expect(within(sheet()).queryByTestId("report-note")).toBeNull();
    fireEvent.change(screen.getByLabelText(/^Coach note/), { target: { value: "Nice block. Hold the squat work steady." } });
    const note = within(sheet()).getByTestId("report-note");
    expect(note).toHaveTextContent("Hold the squat work steady.");
    // Document order: the verdicts come before the note.
    expect(within(sheet()).getByTestId("report-verdicts").compareDocumentPosition(note) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("limits the note to 500 characters and says it is not saved", () => {
    renderReport();
    const box = screen.getByLabelText(/^Coach note/);
    expect(box).toHaveAttribute("maxlength", "500");
    expect(screen.getByText(/of 500 characters\. Not saved/)).toBeInTheDocument();
  });

  it("shows the gym's logo beside the Swift mark", () => {
    updateBrand({ logo: PNG, name: "Iron Works" });
    renderReport();
    // The gym's logo leads the header row, and there is no separate gym-name label.
    expect(within(sheet()).queryByTestId("report-label")).toBeNull();
    const brand = within(sheet()).getByTestId("report-brand");
    expect(within(brand).getByRole("img", { name: "Iron Works" })).toBeInTheDocument();
    expect(within(sheet()).getAllByAltText("Swift").length).toBeGreaterThan(0);
  });
});

describe("the athlete's report", () => {
  it("has no coach note and no gym brand, only the Swift mark", () => {
    updateBrand({ logo: PNG, name: "Iron Works" });
    renderReport();
    expect(screen.queryByLabelText(/^Coach note/)).toBeNull();
    expect(within(sheet()).queryByTestId("report-brand")).toBeNull();
    expect(within(sheet()).getAllByAltText("Swift").length).toBeGreaterThan(0);
  });
});

describe("printing", () => {
  it("opens the print dialog and reports only which report and for whom", () => {
    localStorage.setItem("swift.audience", "coach");
    renderReport();
    fireEvent.change(screen.getByLabelText(/^Coach note/), { target: { value: "A private note" } });
    fireEvent.click(screen.getByRole("button", { name: /Print or save as PDF/ }));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith({ name: "report_generated", props: { report_kind: "progress", audience: "coach" } });
    // Nothing from the note, the period, the sections or the log rides along.
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/private|Squat|Fran/i);
  });

  it("keeps the controls out of print, so the sheet is all that prints", () => {
    renderReport();
    const controls = screen.getByRole("button", { name: /Print or save as PDF/ }).closest(".print\\:hidden");
    expect(controls).not.toBeNull();
    expect(sheet().closest(".print\\:hidden")).toBeNull();
  });
});
