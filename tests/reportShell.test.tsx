import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { BodyTrainingTab } from "@/components/reports/BodyTrainingTab";
import { ReportsTab } from "@/components/reports/ReportsTab";
import { SkillsTab } from "@/components/reports/SkillsTab";
import { TrainingMixTab } from "@/components/reports/TrainingMixTab";
import { ReportSessionProvider } from "@/components/reports/reportSession";
import type { TimelineEntry } from "@/types/timeline";
import { buildInsights } from "@/lib/analytics/buildInsights";
import { scanRow } from "./fixtures/rows";
import { loadSampleRows } from "./fixtures/sampleRows";

/**
 * What the four reports share (docs/reports.md, R-2, R-32 to R-34): one period and one athlete name inside the dashboard, a controls panel that
 * is a landmark of its own, switches that cannot apply showing unticked, and a headline band on each report. Each report's own content is in its
 * own test file; this one is the shell around them.
 */
const capture = vi.fn();
vi.mock("@/lib/posthog", () => ({ capture: (e: unknown) => capture(e) }));

const workouts = await loadSampleRows();
const insights = buildInsights(workouts);
const AS_OF = "2026-09-11";
const scans = [scanRow("2025-01-10", { "Weight(lb)": "190.0", "Soft Lean Mass(lb)": "150.0", "Body Fat Mass(lb)": "30.0" }), scanRow("2025-05-10", { "Weight(lb)": "184.0", "Soft Lean Mass(lb)": "152.0", "Body Fat Mass(lb)": "23.0" })];

function renderAll(resetKey: unknown = "athlete-a") {
  const tree = (key: unknown) => (
    <ThemeProvider>
      <ReportSessionProvider resetKey={key}>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
        <SkillsTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ReportSessionProvider>
    </ThemeProvider>
  );
  const view = render(tree(resetKey));
  return { ...view, again: (key: unknown) => view.rerender(tree(key)) };
}

const periodButtons = (name: string): HTMLElement[] => screen.getAllByRole("button", { name });
const sheets = (): [HTMLElement, HTMLElement] => [screen.getByRole("article", { name: "Progress report" }), screen.getByRole("article", { name: "Skills report" })];

beforeEach(() => {
  capture.mockClear();
  window.print = vi.fn();
  localStorage.clear();
});
afterEach(() => localStorage.clear());

describe("one period and one athlete for all four reports", () => {
  it("carries a period chosen in one report to the others", () => {
    renderAll();
    // Two reports are on the page at once here; each has its own Period control, and they read as one.
    const [progress, skills] = sheets();
    expect(within(progress).getByTestId("report-period")).toHaveTextContent(/^All time/);
    fireEvent.click(periodButtons("Last 6 months")[0]!);
    expect(within(progress).getByTestId("report-period")).toHaveTextContent("Mar 11, 2026 – Sep 11, 2026");
    expect(within(skills).getByTestId("report-period")).toHaveTextContent("Mar 11, 2026 – Sep 11, 2026");
    for (const b of periodButtons("Last 6 months")) expect(b).toHaveAttribute("aria-pressed", "true");
  });

  it("carries the athlete's name to every sheet, and prints it under the title", () => {
    renderAll();
    fireEvent.change(screen.getAllByLabelText(/^Athlete name/)[0]!, { target: { value: "  Jordan Lee " } });
    for (const sheet of sheets()) expect(within(sheet).getByTestId("report-athlete")).toHaveTextContent(/^Jordan Lee$/);
  });

  it("starts both over when the log is replaced, so one athlete's period and name never ride onto the next file", () => {
    const { again } = renderAll("athlete-a");
    fireEvent.click(periodButtons("Last year")[0]!);
    fireEvent.change(screen.getAllByLabelText(/^Athlete name/)[0]!, { target: { value: "Jordan Lee" } });
    again("athlete-b");
    for (const sheet of sheets()) {
      expect(within(sheet).getByTestId("report-period")).toHaveTextContent(/^All time/);
      expect(within(sheet).queryByTestId("report-athlete")).toBeNull();
    }
  });

  it("keeps each report's own period when a report is rendered on its own", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
        <SkillsTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ThemeProvider>
    );
    fireEvent.click(periodButtons("Last 6 months")[0]!);
    const [progress, skills] = sheets();
    expect(within(progress).getByTestId("report-period")).toHaveTextContent("Mar 11, 2026 – Sep 11, 2026");
    expect(within(skills).getByTestId("report-period")).toHaveTextContent(/^All time/);
  });
});

describe("what all four reports share sits above the panel (R-65)", () => {
  it("draws the period and the athlete's name once, above the controls, and leaves only what the period means for this report in the panel", () => {
    render(
      <ThemeProvider>
        <ReportSessionProvider resetKey="a">
          <ReportsTab workouts={workouts} asOf={AS_OF} />
        </ReportSessionProvider>
      </ThemeProvider>
    );
    const scope = screen.getByTestId("report-scope");
    expect(within(scope).getByRole("group", { name: "Period, for all four reports" })).toBeInTheDocument();
    // On a phone the period's seven buttons are a grid of equal cells, not a ragged 3, 3 and 1 (R-71).
    expect(within(scope).getByRole("group", { name: "Period, for all four reports" }).className).toMatch(/max-sm:grid-cols-3/);
    // ...across the full width: the block holding it is a shrink-to-fit item in the scope row, so it takes the width itself (measured: 279px at every phone width without it).
    expect(within(scope).getByRole("group", { name: "Period, for all four reports" }).parentElement!.parentElement).toHaveClass("max-sm:w-full");
    expect(within(scope).getByLabelText(/^Athlete name/)).toBeInTheDocument();
    const panel = screen.getByRole("region", { name: "Report settings" });
    expect(within(panel).queryByRole("group", { name: /^Period/ })).toBeNull();
    expect(within(panel).queryByLabelText(/^Athlete name/)).toBeNull();
    expect(within(panel).getByTestId("report-period-note")).toHaveTextContent(/^Period in this report/);
    // The row is not part of the report: it never prints, and it follows the panel in the same order a reader works (settings, then sheet).
    expect(scope).toHaveClass("print:hidden");
    expect(scope.compareDocumentPosition(panel) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("keeps the period and the name in the panel when a report is rendered on its own", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.queryByTestId("report-scope")).toBeNull();
    const panel = screen.getByRole("region", { name: "Report settings" });
    expect(within(panel).getByRole("group", { name: "Period, for all four reports" })).toBeInTheDocument();
    expect(within(panel).getByLabelText(/^Athlete name/)).toBeInTheDocument();
  });
});

describe("the settings fold away on a phone (R-66)", () => {
  const renderOne = () =>
    render(
      <ThemeProvider>
        <ReportSessionProvider resetKey="a">
          <ReportsTab workouts={workouts} asOf={AS_OF} />
        </ReportSessionProvider>
      </ThemeProvider>
    );

  it("offers one button that names what is set, closed on arrival, and folds the scope row and the panel's settings but never Print", () => {
    renderOne();
    const toggle = screen.getByTestId("report-settings-toggle");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveTextContent("Report settings");
    expect(toggle).toHaveTextContent("All time");
    // From `lg` the toggle is not shown, and the folded parts are shown whatever the state (the classes are `max-lg:`, so only a phone folds).
    expect(toggle.className).toMatch(/lg:hidden/);
    const scope = screen.getByTestId("report-scope");
    const panel = screen.getByTestId("report-controls");
    const settings = panel.lastElementChild as HTMLElement;
    expect(scope.className).toMatch(/max-lg:hidden/);
    expect(settings.className).toMatch(/max-lg:hidden/);
    expect(screen.getByTestId("report-print").className).not.toMatch(/(^|\s)(max-lg:)?hidden/);
    // The button controls exactly the two parts that fold.
    expect(toggle.getAttribute("aria-controls")?.split(" ")).toEqual([scope.id, settings.id]);

    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(scope.className).not.toMatch(/max-lg:hidden/);
    expect(settings.className).not.toMatch(/max-lg:hidden/);
  });

  it("keeps the chosen period in view on the button while the settings are folded", () => {
    renderOne();
    fireEvent.click(screen.getByTestId("report-settings-toggle"));
    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    fireEvent.change(screen.getByLabelText(/^Athlete name/), { target: { value: "Jordan Lee" } });
    fireEvent.click(screen.getByTestId("report-settings-toggle"));
    expect(screen.getByTestId("report-settings-toggle")).toHaveTextContent("Last 6 months, Jordan Lee");
  });
});

describe("the athlete's name", () => {
  it("is optional, plain text, limited in length, and never reaches analytics or storage", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.queryByTestId("report-athlete")).toBeNull();
    const field = screen.getByLabelText(/^Athlete name/);
    expect(field).toHaveAttribute("maxlength", "80");
    fireEvent.change(field, { target: { value: "<b>Jordan</b> Lee" } });
    // Text, not markup.
    expect(screen.getByTestId("report-athlete").innerHTML).toBe("&lt;b&gt;Jordan&lt;/b&gt; Lee");
    fireEvent.click(screen.getByRole("button", { name: /Print or save as PDF/ }));
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/Jordan/);
    expect(JSON.stringify({ ...localStorage })).not.toMatch(/Jordan/);
  });
});

describe("the controls panel", () => {
  it("is a named landmark that does not print, and holds Print", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
      </ThemeProvider>
    );
    const controls = screen.getByRole("region", { name: "Report settings" });
    expect(controls).toHaveClass("print:hidden");
    expect(within(controls).getByRole("button", { name: /Print or save as PDF/ })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Progress report" }).closest(".print\\:hidden")).toBeNull();
  });

  it("shows a switch that cannot apply unticked as well as disabled, because a grayed tick reads as on", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
      </ThemeProvider>
    );
    for (const name of [/^What changed in the period/, /^PRs in the period/]) {
      const box = screen.getByRole("checkbox", { name });
      expect(box).toBeDisabled();
      expect(box).not.toBeChecked();
    }
    // Choosing a period brings back what was on.
    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    expect(screen.getByRole("checkbox", { name: /^PRs in the period/ })).toBeChecked();
  });
});

describe("a period that is not finished", () => {
  it("says what an unfinished Custom does, and stops saying it once both dates are in", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.queryByTestId("period-incomplete")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Custom" }));
    expect(screen.getByTestId("period-incomplete")).toHaveTextContent("Choose both dates. Until then the report covers all time.");
    expect(screen.getByTestId("report-period")).toHaveTextContent(/^All time/);
    fireEvent.change(screen.getByLabelText("From"), { target: { value: "2026-01-01" } });
    expect(screen.getByTestId("period-incomplete")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("To"), { target: { value: "2026-03-01" } });
    expect(screen.queryByTestId("period-incomplete")).toBeNull();
  });

  it("tells a comparing report what All time leaves out, and stops once a period is chosen", () => {
    render(
      <ThemeProvider>
        <SkillsTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.getByTestId("period-prompt")).toHaveTextContent(/no skill is marked New/);
    expect(screen.getByTestId("period-prompt")).toHaveClass("print:hidden");
    fireEvent.click(screen.getByRole("button", { name: "Last 6 months" }));
    expect(screen.queryByTestId("period-prompt")).toBeNull();
  });

  it("does not nag the reports that have nothing to compare", () => {
    render(
      <ThemeProvider>
        <TrainingMixTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.queryByTestId("period-prompt")).toBeNull();
  });
});

describe("a headline band on every report", () => {
  it("opens the Progress report with its headline word, as the figure", () => {
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} asOf={AS_OF} />
      </ThemeProvider>
    );
    const band = within(screen.getByRole("article", { name: "Progress report" })).getByTestId("report-headline");
    expect(band).toHaveTextContent(/^(Improving|Steady|Declining)/);
    expect(band.className).toMatch(/border-b/);
  });

  it("opens the Training mix report with its workouts, with a space between the figure and its words", () => {
    render(
      <ThemeProvider>
        <TrainingMixTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.getByTestId("mix-summary")).toHaveTextContent(/^\d[\d,]* workouts on \d[\d,]* training days/);
  });

  it("opens the Body and training report with the latest weight, and drops the weight from the band when the Body weight section is off", () => {
    render(
      <ThemeProvider>
        <BodyTrainingTab parsedRows={insights.allRows} scans={scans} weighIns={[]} timeline={[]} asOf={AS_OF} />
      </ThemeProvider>
    );
    const sheet = screen.getByRole("article", { name: "Body and training report" });
    expect(within(sheet).getByTestId("body-band")).toHaveTextContent("184 lb latest body weight");
    fireEvent.click(screen.getByRole("checkbox", { name: "Body weight" }));
    // Switching the section off takes the weight out of the whole sheet, the band included.
    expect(within(sheet).getByTestId("body-band")).toHaveTextContent(/days trained/);
    expect(sheet).not.toHaveTextContent("184 lb");
  });

  it("opens the Skills report with its count", () => {
    render(
      <ThemeProvider>
        <SkillsTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ThemeProvider>
    );
    expect(screen.getByTestId("skills-headline-number")).toBeInTheDocument();
  });
});

describe("a Skills group that runs onto a second printed page", () => {
  it("names itself in its table's header rows, which repeat on every page", () => {
    render(
      <ThemeProvider>
        <SkillsTab parsedRows={insights.allRows} asOf={AS_OF} />
      </ThemeProvider>
    );
    for (const modality of ["M", "W", "G"]) {
      const table = within(screen.getByTestId(`skills-${modality}`)).getByRole("table");
      const head = table.querySelector("thead")!;
      expect(within(head).getByRole("heading", { level: 3 })).toHaveTextContent(new RegExp(`^${modality} · `));
      expect(head).toHaveTextContent(/done as prescribed/);
      // The column names follow the group's name in the same header, so both repeat together.
      expect(within(head).getAllByRole("columnheader").map((c) => c.textContent)).toEqual(["Done", "Skill", "Movement level", "First done"]);
    }
  });
});

describe("a heading that stays with what follows it on a printed page", () => {
  // Measured in a Letter PDF of the sample: a bare `break-after: avoid` on the heading and its lead-in did not hold, and "Changes made" and its
  // intro were left at the foot of page 2 with the entries on page 3. An unbreakable group that is itself kept with the next block did hold.
  // jsdom cannot paginate, so this pins the structure that was measured; check a change here in Chromium (see "Print prototype findings" in docs/reports.md).
  it("wraps the Progress report's list headings, and the lead-in under one, in an unbreakable group kept with the next block", () => {
    const entry: TimelineEntry = { id: "c", initiation: "changed", area: "training", name: "Strength block", startDate: "2026-01-06", endDate: "2026-06-30" };
    render(
      <ThemeProvider>
        <ReportsTab workouts={workouts} timeline={[entry]} asOf={AS_OF} />
      </ThemeProvider>
    );
    fireEvent.click(screen.getByRole("button", { name: "Last year" }));
    const sheet = screen.getByRole("article", { name: "Progress report" });
    for (const name of ["Lifts and benchmarks", /^Changes made$/, "PRs in the period"]) {
      const group = within(sheet).getByRole("heading", { name }).parentElement!;
      expect(group).toHaveClass("report-card", "report-keep-next");
    }
    // The lead-in line is inside the group with its heading, not a loose sibling after it.
    const changes = within(sheet).getByRole("heading", { name: /^Changes made$/ }).parentElement!;
    expect(changes).toHaveTextContent(/Entries from the Timeline/);
  });
});
