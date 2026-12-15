import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { SkillsTab } from "@/components/reports/SkillsTab";
import { buildInsights } from "@/lib/analytics/buildInsights";
import { ALL_SKILLS } from "@/lib/analytics/skills";
import { workoutRow } from "./fixtures/rows";

const capture = vi.fn();
vi.mock("@/lib/posthog", () => ({ capture: (e: unknown) => capture(e) }));

const AS_OF = "2026-09-11";
// A skill with variants is its variants for counting: each box on the sheet is one unit.
const boxes = (modality?: string) => ALL_SKILLS.filter((s) => s.children.length === 0 && (modality === undefined || s.modality === modality)).length;
const rows = buildInsights([
  workoutRow({ date: "01/10/2025", title: "Old pull", description: "10 Pull-ups", rx_or_scaled: "RX" }),
  workoutRow({ date: "03/10/2025", title: "Inside T2B", description: "5 Toes-to-bar", rx_or_scaled: "RX" }),
  workoutRow({ date: "03/12/2025", title: "Scaled rope", description: "3 Rope climbs", rx_or_scaled: "SCALED" }),
  workoutRow({ date: "08/10/2025", title: "After", description: "5 Chest-to-bar", rx_or_scaled: "RX" }),
]).allRows;

function renderReport() {
  return render(
    <ThemeProvider>
      <SkillsTab parsedRows={rows} asOf={AS_OF} />
    </ThemeProvider>
  );
}
const sheet = (): HTMLElement => screen.getByRole("article", { name: "Skills report" });
const closedPeriod = (from: string, to: string) => {
  fireEvent.click(screen.getByRole("button", { name: "Custom" }));
  fireEvent.change(screen.getByLabelText("From"), { target: { value: from } });
  fireEvent.change(screen.getByLabelText("To"), { target: { value: to } });
};
const rowOf = (label: string): HTMLElement => within(sheet()).getByRole("rowheader", { name: new RegExp(`^${label}`) }).closest("tr") as HTMLElement;

beforeEach(() => {
  capture.mockClear();
  window.print = vi.fn();
  localStorage.clear();
});
afterEach(() => localStorage.clear());

describe("the Skills report", () => {
  it("groups the list under M, W and G with a count each, and opens with the totals", () => {
    renderReport();
    const page = within(sheet());
    expect(page.getByTestId("skills-summary")).toHaveTextContent(`of ${boxes()} skills done as prescribed`);
    expect(page.getByTestId("skills-summary")).toHaveTextContent("Through Sep 11, 2026.");
    // All time has no before and after: the number is the total done, in the accent, and nothing is called new.
    expect(page.getByTestId("skills-headline-number").className).toMatch(/text-accent-link/);
    expect(page.queryByTestId("skills-newest")).toBeNull();
    for (const m of ["M", "W", "G"]) expect(page.getByTestId(`skills-${m}`)).toBeInTheDocument();
    expect(within(page.getByTestId("skills-G")).getByRole("heading", { name: "G · Gymnastics" })).toBeInTheDocument();
    expect(page.getByTestId("skills-G")).toHaveTextContent(/\d+ of \d+ done as prescribed\./);
  });

  it("names the three levels Beginner, Intermediate and Advanced", () => {
    renderReport();
    const levels = new Set(within(sheet()).getAllByRole("cell").map((c) => c.textContent).filter((t) => /^(Beginner|Intermediate|Advanced|Foundation)$/.test(t ?? "")));
    expect([...levels].sort()).toEqual(["Advanced", "Beginner", "Intermediate"]);
  });

  it("says what a check means under the headline, before any table, and labels the column as the movement's level", () => {
    renderReport();
    const page = within(sheet());
    const note = page.getByTestId("skills-note");
    expect(page.getByTestId("skills-summary").contains(note)).toBe(true);
    expect(note.compareDocumentPosition(page.getByTestId("skills-M")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(note).toHaveTextContent("a check can be wrong either way");
    expect(note).toHaveTextContent("Movement level is the movement's, not the athlete's.");
    expect(page.getAllByRole("columnheader", { name: "Movement level" })).toHaveLength(3);
    expect(page.queryByRole("columnheader", { name: "Level" })).toBeNull();
  });

  it("checks a skill for an RX workout only, with the date of the first workout behind it (not its title), and not a scaled one", () => {
    renderReport();
    // The bare pull-up is read as kipping, so Pull-ups is partly done (one of its three variants) and Kipping pull-ups is done.
    const pull = rowOf("Pull-ups");
    expect(pull).toHaveTextContent("1 of 3 variants");
    expect(within(pull).queryByText(/^(Done|Partly done|Not yet)$/)).toBeNull();
    const kipping = rowOf("Kipping pull-ups");
    expect(kipping).toHaveTextContent("Jan 10, 2025");
    expect(kipping).not.toHaveTextContent("Old pull");
    expect(within(kipping).getByText("Done")).toBeInTheDocument();
    expect(within(rowOf("Strict pull-ups")).getByText("Not yet")).toBeInTheDocument();
    const rope = rowOf("Rope climbs");
    expect(within(rope).getByText("Not yet")).toBeInTheDocument();
    expect(rope).not.toHaveTextContent("Scaled rope");
  });

  it("leads each row with its mark, as on a checklist, before the skill's name", () => {
    renderReport();
    const cells = Array.from(rowOf("Rope climbs").children);
    expect(cells[0]!.tagName).toBe("TD");
    expect(cells[0]).toHaveTextContent("Not yet");
    expect(cells[1]!.tagName).toBe("TH");
    expect(cells[1]).toHaveTextContent("Rope climbs");
  });

  it("has one mark for all time, and no 'new'", () => {
    renderReport();
    // One table per group, so one such header each for M, W and G.
    expect(within(sheet()).getAllByRole("columnheader", { name: "Done" })).toHaveLength(3);
    expect(within(sheet()).queryByRole("columnheader", { name: /^Before / })).toBeNull();
    expect(within(sheet()).queryByTestId("skill-new")).toBeNull();
  });

  it("shows one mark through the period's end, and marks what is new in it with a chip, not a second box", () => {
    renderReport();
    closedPeriod("2025-02-01", "2025-06-30");
    const page = within(sheet());
    // The same single "Done" column as All time: checked without the chip is done before the start, with it is new.
    expect(page.getAllByRole("columnheader", { name: "Done" })).toHaveLength(3);
    expect(page.queryByRole("columnheader", { name: /^(Before|Through) / })).toBeNull();

    const pull = rowOf("Pull-ups");
    expect(within(pull).queryByTestId("skill-new")).toBeNull();

    // The new chip sits on the variant that is new, never on the sub-header over it.
    const t2b = rowOf("Kipping toes-to-bar");
    expect(within(t2b).getAllByText(/^(Done|Partly done|Not yet)$/).map((e) => e.textContent)).toEqual(["Done"]);
    expect(within(rowOf("Toes-to-bar")).queryByTestId("skill-new")).toBeNull();
    const chip = within(t2b).getByTestId("skill-new");
    // A terse chip: "New" is what shows, the rest is for a screen reader, and it takes the sheet's accent.
    expect(chip).toHaveTextContent("New in this period");
    expect(chip.querySelector(".sr-only")).toHaveTextContent("in this period");
    expect(chip.className).toMatch(/bg-accent-subtle/);
    expect(chip.className).toMatch(/text-accent-link/);

    // Done after the end, so not counted.
    expect(within(rowOf("Kipping chest-to-bar")).getAllByText("Not yet")).toHaveLength(1);
    const summary = page.getByTestId("skills-summary");
    // The change leads, as a large accent number; the total follows in words, then the bar's key, a row per modality and the highest new level.
    expect(page.getByTestId("skills-headline-number")).toHaveTextContent("1");
    expect(page.getByTestId("skills-headline-number").className).toMatch(/text-accent-link/);
    expect(summary).toHaveTextContent("new skill since Feb 1, 2025");
    expect(summary).toHaveTextContent(/2 of \d+ skills done as prescribed through Jun 30, 2025\./);
    expect(page.getByTestId("skills-bar-key")).toHaveTextContent(/1 new/);
    expect(page.getByTestId("skills-bar-key")).toHaveTextContent(/1 done before/);
    expect(page.getByTestId("skills-by-modality")).toHaveTextContent(/1 new/);
    // The accent marks a count above zero; a modality with nothing new reads as a plain, muted 0 (R-69).
    const counts = page.getAllByTestId("skills-modality-new");
    expect(counts.length).toBeGreaterThan(1);
    for (const c of counts) {
      if (c.textContent === "0") {
        expect(c.className).toMatch(/text-muted-foreground/);
        expect(c.className).not.toMatch(/accent/);
      } else expect(c.className).toMatch(/text-accent-link/);
    }
    expect(counts.some((c) => c.textContent === "0")).toBe(true);
    expect(counts.some((c) => c.textContent !== "0")).toBe(true);
    expect(page.getByTestId("skills-newest")).toHaveTextContent("Newest Intermediate movements: Kipping toes-to-bar");
    expect(page.getByText(/Report covers through Jun 30, 2025\./)).toBeInTheDocument();
  });

  it("names no new mark when nothing is new: the key drops its entry and every modality's 0 is plain (R-69)", () => {
    renderReport();
    // Everything checked here was done before April, so the period adds nothing.
    closedPeriod("2025-04-01", "2025-06-30");
    const page = within(sheet());
    expect(page.getByTestId("skills-headline-number")).toHaveTextContent("No new skills in this period");
    // A key names a mark that is drawn, and the bar has no new segment, so the key has no "new" entry.
    const key = page.getByTestId("skills-bar-key");
    expect(key).not.toHaveTextContent(/new/);
    expect(key).toHaveTextContent(/done before/);
    expect(key).toHaveTextContent(/not yet/);
    for (const c of page.getAllByTestId("skills-modality-new")) expect(c).toHaveTextContent("0");
  });

  it("prints only what was done when 'Show skills not yet done' is off, and leaves out an empty group", () => {
    renderReport();
    fireEvent.click(screen.getByRole("checkbox", { name: "Show skills not yet done" }));
    expect(within(sheet()).queryByRole("rowheader", { name: /^Rope climbs/ })).toBeNull();
    expect(within(sheet()).getByRole("rowheader", { name: /^Pull-ups/ })).toBeInTheDocument();
    // Nothing in M or W was logged, so those groups are gone.
    expect(within(sheet()).queryByTestId("skills-M")).toBeNull();
    expect(within(sheet()).queryByTestId("skills-W")).toBeNull();
    expect(within(sheet()).getByTestId("skills-G")).toBeInTheDocument();
  });

  it("gives a mark as a shape and words, never color alone, and keeps the one note on what a check means", () => {
    renderReport();
    const marks = within(sheet()).getAllByText(/^(Done|Not yet)$/).filter((m) => !m.closest("thead"));
    expect(marks.length).toBeGreaterThan(0);
    for (const m of marks) expect(m.parentElement!.querySelector("svg")).not.toBeNull();
    expect(within(sheet()).getByTestId("skills-note")).toHaveTextContent("No check means none was logged RX, not that the athlete cannot do it.");
    // No score, grade or badge.
    expect(sheet()).not.toHaveTextContent(/score|grade|badge|streak|mastered|unlocked/i);
  });
});

describe("the coach's report and printing", () => {
  it("has a coach note only for a coach, printed at the end", () => {
    renderReport();
    expect(screen.queryByLabelText(/^Coach note/)).toBeNull();
    localStorage.setItem("swift.audience", "coach");
    renderReport();
    fireEvent.change(screen.getByLabelText(/^Coach note/), { target: { value: "First toes-to-bar this block." } });
    const articles = screen.getAllByRole("article", { name: "Skills report" });
    expect(within(articles[1]!).getByTestId("report-note")).toHaveTextContent("First toes-to-bar this block.");
  });

  it("reports only that a Skills report was generated, and for whom", () => {
    localStorage.setItem("swift.audience", "coach");
    renderReport();
    fireEvent.change(screen.getByLabelText(/^Coach note/), { target: { value: "A private note" } });
    fireEvent.click(screen.getByRole("button", { name: /Print or save as PDF/ }));
    expect(window.print).toHaveBeenCalledTimes(1);
    expect(capture).toHaveBeenCalledWith({ name: "report_generated", props: { report_kind: "skills", audience: "coach" } });
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/private|pull|toes|rope/i);
  });

  it("keeps the controls out of print, so the sheet is all that prints", () => {
    renderReport();
    expect(screen.getByRole("button", { name: /Print or save as PDF/ }).closest(".print\\:hidden")).not.toBeNull();
    expect(sheet().closest(".print\\:hidden")).toBeNull();
  });
});

describe("variants under a skill", () => {
  const withVariants = () => {
    const r = buildInsights([
      workoutRow({ date: "02/10/2025", title: "K", description: "5 Kipping pull-ups", rx_or_scaled: "RX" }),
      workoutRow({ date: "03/10/2025", title: "B", description: "5 Butterfly pull-ups", rx_or_scaled: "RX" }),
    ]).allRows;
    render(
      <ThemeProvider>
        <SkillsTab parsedRows={r} asOf={AS_OF} />
      </ThemeProvider>
    );
  };

  const pullUpVariants = () => within(sheet()).getAllByTestId("skill-variant").filter((v) => /pull-ups/.test(v.textContent ?? ""));

  it("shows each variant as its own check under Pull-ups, with how many are done, and the family counted once", () => {
    withVariants();
    const page = within(sheet());
    const variants = pullUpVariants();
    expect(variants.map((v) => within(v).getByRole("rowheader").childNodes[0]!.textContent)).toEqual(["Kipping pull-ups", "Strict pull-ups", "Butterfly pull-ups"]);
    expect(within(variants[1]!).getByText("Not yet")).toBeInTheDocument();
    expect(within(variants[0]!).getByText("Done")).toBeInTheDocument();
    expect(variants[0]).toHaveTextContent("Feb 10, 2025");
    expect(rowOf("Pull-ups")).toHaveTextContent("2 of 3 variants");
    // G counts the two boxes that are checked (kipping and butterfly), not the parent's summary box.
    expect(page.getByTestId("skills-G")).toHaveTextContent(new RegExp(`2 of ${boxes("G")} done as prescribed`));
  });

  it("keeps a skill and its variants in one row group that does not break across a printed page", () => {
    withVariants();
    const group = rowOf("Pull-ups").closest("tbody")!;
    expect(group.className).toContain("report-family");
    expect(within(group as HTMLElement).getAllByTestId("skill-variant")).toHaveLength(3);
    expect(rowOf("Strict pull-ups").closest("tbody")).toBe(group);
  });

  it("draws a skill with variants as a sub-header with a count, not a box, so every box is one unit in the counts", () => {
    withVariants();
    const pull = rowOf("Pull-ups");
    expect(pull.getAttribute("data-testid")).toBe("skill-parent");
    expect(pull).toHaveTextContent("2 of 3 variants");
    // No box, no mark words, no amber: only a variant or a skill without variants is checkable.
    expect(pull.querySelector("svg")).toBeNull();
    expect(within(pull).queryByText(/^(Done|Partly done|Not yet)$/)).toBeNull();
    expect(within(rowOf("Kipping pull-ups")).getByText("Done").parentElement!.className).toMatch(/text-accent-link/);
    expect(within(rowOf("Strict pull-ups")).getByText("Not yet").parentElement!.className).toMatch(/text-muted-foreground/);
    expect(within(rowOf("Chest-to-bar pull-ups")).queryByText("Not yet")).toBeNull();
    expect(rowOf("Kipping chest-to-bar")).toHaveTextContent("Not yet");
  });

  it("reconciles the header's count with the boxes on the page", () => {
    withVariants();
    const page = within(sheet());
    const marks = page.getAllByText(/^(Done|Not yet)$/).filter((m) => !m.closest("thead"));
    expect(marks).toHaveLength(boxes());
    expect(marks.filter((m) => m.textContent === "Done")).toHaveLength(2);
    expect(page.getByTestId("skills-summary")).toHaveTextContent(new RegExp(`2 of ${boxes()} skills done as prescribed`));
  });

  it("prints only the variants done when 'Show skills not yet done' is off", () => {
    withVariants();
    fireEvent.click(screen.getByRole("checkbox", { name: "Show skills not yet done" }));
    expect(pullUpVariants().map((v) => within(v).getByRole("rowheader").childNodes[0]!.textContent)).toEqual(["Kipping pull-ups", "Butterfly pull-ups"]);
  });

  it("lets the coach claim a variant, which makes the parent done and shows as added", () => {
    localStorage.setItem("swift.audience", "coach");
    renderReport();
    const field = screen.getByTestId("skill-overrides");
    fireEvent.change(within(field).getByLabelText("Skill"), { target: { value: "butterfly-pull-ups" } });
    fireEvent.click(within(field).getByRole("button", { name: "Add skill" }));
    expect(within(rowOf("Butterfly pull-ups")).getByTestId("skill-added")).toBeInTheDocument();
    expect(within(sheet()).getByTestId("skills-added-count")).toHaveTextContent("Includes 1 added manually");
    expect(within(sheet()).getByTestId("skills-footnote")).toHaveTextContent("Skills marked Manually added were not read from the log.");
  });
});

describe("overrides on the coach's report", () => {
  const coach = () => {
    localStorage.setItem("swift.audience", "coach");
    renderReport();
  };
  const field = () => screen.getByTestId("skill-overrides");
  const add = (label: string, date?: string) => {
    fireEvent.change(within(field()).getByLabelText("Skill"), { target: { value: ALL_SKILLS.find((s) => s.label === label)!.key } });
    if (date) {
      fireEvent.click(within(field()).getByRole("button", { name: "Set a date" }));
      fireEvent.change(within(field()).getByLabelText("Date done"), { target: { value: date } });
    }
    fireEvent.click(within(field()).getByRole("button", { name: "Add skill" }));
  };

  it("is for the coach only", () => {
    renderReport();
    expect(screen.queryByTestId("skill-overrides")).toBeNull();
  });

  it("offers only skills the log does not show, and marks an added one in the report and in the totals", () => {
    coach();
    const options = within(within(field()).getByLabelText("Skill")).getAllByRole("option").map((o) => o.textContent);
    expect(options).not.toContain("Pull-ups");
    expect(options).toContain("Pistols");

    const before = within(sheet()).getByTestId("skills-summary").textContent;
    add("Pistols");
    const row = rowOf("Pistols");
    expect(within(row).getByText("Done")).toBeInTheDocument();
    expect(within(row).getByTestId("skill-added")).toHaveTextContent("Manually added, Sep 11, 2026");
    expect(within(sheet()).getByTestId("skills-added-count")).toHaveTextContent("Includes 1 added manually, not read from the log.");
    expect(within(sheet()).getByTestId("skills-summary").textContent).not.toBe(before);
    expect(within(sheet()).getByTestId("skills-footnote")).toHaveTextContent("Skills marked Manually added were not read from the log.");
    // Added, so it is no longer offered.
    expect(within(within(field()).getByLabelText("Skill")).queryByRole("option", { name: "Pistols" })).toBeNull();
  });

  it("takes a date, refuses one after the end, removes a claim, and follows the period when it has no date", () => {
    coach();
    add("Snatch", "2025-01-05");
    expect(within(sheet()).getByTestId("skill-added")).toHaveTextContent("Manually added, Jan 5, 2025");
    fireEvent.click(within(field()).getByRole("button", { name: "Remove Snatch" }));
    expect(within(sheet()).queryByTestId("skill-added")).toBeNull();

    fireEvent.click(within(field()).getByRole("button", { name: "Set a date" }));
    fireEvent.change(within(field()).getByLabelText("Date done"), { target: { value: "2026-12-01" } });
    expect(within(field()).getByRole("alert")).toHaveTextContent("cannot be after Sep 11, 2026");
    expect(within(field()).getByRole("button", { name: "Add skill" })).toBeDisabled();
    fireEvent.change(within(field()).getByLabelText("Date done"), { target: { value: "" } });

    add("Snatch");
    closedPeriod("2025-02-01", "2025-06-30");
    expect(within(sheet()).getByTestId("skill-added")).toHaveTextContent("Manually added, Jun 30, 2025");
  });

  it("groups the choices and orders them as the report does, previews the claim on its row, and lets the date change there", () => {
    coach();
    const select = within(field()).getByLabelText("Skill");
    expect(within(select).getByRole("group", { name: "W · Weightlifting" })).toContainElement(within(select).getByRole("option", { name: "Snatch" }));
    // Every option, in order, is the report's own order of the skills the picker offers.
    const offered = new Set(within(select).getAllByRole("option").slice(1).map((o) => o.textContent));
    const reportOrder = within(sheet()).getAllByRole("rowheader").map((h) => h.childNodes[0]!.textContent).filter((t) => t !== null && offered.has(t));
    expect(within(select).getAllByRole("option").slice(1).map((o) => o.textContent)).toEqual(reportOrder);

    add("Butterfly pull-ups");
    const list = within(field()).getByRole("list", { name: "Skills added manually" });
    expect(within(field()).getByText("1 added")).toBeInTheDocument();
    expect(within(field()).getByRole("status")).toHaveTextContent("Butterfly pull-ups added");
    expect(list.querySelector("[data-override]")).toBe(document.activeElement);

    fireEvent.change(within(list).getByLabelText("Date done, Butterfly pull-ups"), { target: { value: "2025-03-02" } });
    expect(within(sheet()).getByTestId("skill-added")).toHaveTextContent("Manually added, Mar 2, 2025");
    fireEvent.click(within(field()).getByRole("button", { name: "Remove Butterfly pull-ups" }));
    expect(within(field()).getByRole("status")).toHaveTextContent("Butterfly pull-ups removed");
  });

  it("keeps the date editable on a claim that is dated after the end, so the coach can fix it there", () => {
    coach();
    add("Snatch", "2026-09-01");
    closedPeriod("2025-02-01", "2025-06-30");
    expect(within(field()).getByText("Not used: dated after Jun 30, 2025")).toBeInTheDocument();
    expect(within(sheet()).queryByTestId("skill-added")).toBeNull();
    fireEvent.change(within(field()).getByLabelText("Date done, Snatch"), { target: { value: "2025-05-01" } });
    expect(within(sheet()).getByTestId("skill-added")).toHaveTextContent("Manually added, May 1, 2025");
    expect(within(field()).queryByText(/^Not used/)).toBeNull();
  });

  it("keeps a claim a workout now backs in the list as not used, and sends nothing about it", () => {
    coach();
    // A bare chest-to-bar is logged RX on Aug 10, 2025 and read as kipping: absent from a June period, present once the period reaches it.
    closedPeriod("2025-02-01", "2025-06-30");
    add("Kipping chest-to-bar");
    expect(within(sheet()).getByTestId("skill-added")).toBeInTheDocument();
    closedPeriod("2025-02-01", "2025-12-31");
    expect(within(field()).getByText("Not used: a workout logged RX already shows it")).toBeInTheDocument();
    expect(within(sheet()).queryByTestId("skill-added")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Print or save as PDF/ }));
    expect(capture).toHaveBeenCalledWith({ name: "report_generated", props: { report_kind: "skills", audience: "coach" } });
    expect(JSON.stringify(capture.mock.calls)).not.toMatch(/chest|kipping/i);
  });
});
