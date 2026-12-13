import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  SECTIONS,
  SectionLinks,
  SubNav,
  pageTitleOf,
  sectionOf,
} from "@/components/dashboard/SectionNav";
import {
  ALL_TABS,
  SETTINGS_TAB,
  BODY_COMP_TAB,
  BODY_TRAINING_REPORT_TAB,
  LIFT_HISTORY_TAB,
  LIFTS_TAB,
  MOVEMENTS_TAB,
  NUTRITION_TAB,
  OVERVIEW_TAB,
  REPORTS_TAB,
  SKILLS_REPORT_TAB,
  RELATIVE_STRENGTH_TAB,
  TIMELINE_TAB,
  TRAINING_MIX_REPORT_TAB,
  WORKOUTS_TAB,
} from "@/components/dashboard/tabs";
import { DOMAIN_LIST } from "@/types/dashboard";
import { MODALITY_LIST, MODALITY_NAMES } from "@/types/modality";

const strengthTab = ALL_TABS.find((t) => t.group === "Domains" && t.label === "Strength")!;
const gymnasticsTab = ALL_TABS.find((t) => t.group === "Modalities" && t.label === "Gymnastics")!;

describe("ALL_TABS", () => {
  it("has one entry per Overview, Workouts, Lifts, GPP domain, modality, Movements, Nutrition, Body composition, Progress, Timeline, Relative strength, Protein, Intake and weight and the four reports", () => {
    expect(ALL_TABS).toHaveLength(1 + 1 + 1 + DOMAIN_LIST.length + MODALITY_LIST.length + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 1 + 4);
  });

  it("never gives two tabs in one group the same label", () => {
    for (const group of new Set(ALL_TABS.map((t) => t.group))) {
      const labels = ALL_TABS.filter((t) => t.group === group).map((t) => t.label);
      expect(new Set(labels).size, group).toBe(labels.length);
    }
  });

  it("calls both the Cardio domain and the M modality Cardio, under different group headers", () => {
    // Deliberate (see MODALITY_NAMES): "Cardio" is what athletes call both, and the Domains and Modalities headers above Training's
    // row are what tell a tag from a share. Only these two tabs share a label.
    const cardio = ALL_TABS.filter((t) => t.label === "Cardio");
    expect(cardio.map((t) => t.group).sort()).toEqual(["Domains", "Modalities"]);
    const labels = ALL_TABS.map((t) => t.label);
    expect(labels.length - new Set(labels).size).toBe(1);
  });
});

describe("SECTIONS", () => {
  it("places every tab in exactly one section, with nothing extra", () => {
    const placed = SECTIONS.flatMap((s) => s.groups.flatMap((g) => g.values));
    expect([...placed].sort()).toEqual(ALL_TABS.map((t) => t.value).sort());
    expect(new Set(placed).size).toBe(placed.length);
  });

  it("leaves Settings out of the navigation: it is reached from the header button, not a section", () => {
    const placed = SECTIONS.flatMap((s) => s.groups.flatMap((g) => g.values));
    expect(placed).not.toContain(SETTINGS_TAB);
    expect(ALL_TABS.map((t) => t.value)).not.toContain(SETTINGS_TAB);
  });

  it("groups views by what they're about", () => {
    expect(sectionOf(OVERVIEW_TAB)).toBe("Overview");
    expect(sectionOf(WORKOUTS_TAB)).toBe("Training");
    expect(sectionOf(LIFT_HISTORY_TAB)).toBe("Training");
    expect(sectionOf(strengthTab.value)).toBe("Training");
    expect(sectionOf(gymnasticsTab.value)).toBe("Training");
    expect(sectionOf(MOVEMENTS_TAB)).toBe("Training");
    expect(sectionOf("not-a-tab")).toBe("Overview");
    expect(sectionOf(NUTRITION_TAB)).toBe("Nutrition");
    expect(sectionOf(BODY_COMP_TAB)).toBe("Body");
    expect(sectionOf(LIFTS_TAB)).toBe("Insights");
    expect(sectionOf(TIMELINE_TAB)).toBe("Insights");
    expect(sectionOf(RELATIVE_STRENGTH_TAB)).toBe("Insights");
    expect(sectionOf(REPORTS_TAB)).toBe("Reports");
    expect(sectionOf(TRAINING_MIX_REPORT_TAB)).toBe("Reports");
    expect(sectionOf(BODY_TRAINING_REPORT_TAB)).toBe("Reports");
    expect(sectionOf(SKILLS_REPORT_TAB)).toBe("Reports");
  });
});

describe("pageTitleOf", () => {
  it("uses full names where the tab label is a short form", () => {
    expect(pageTitleOf("domain:Cardiovascular/Respiratory Endurance")).toBe(
      "Cardiovascular/Respiratory Endurance"
    );
    expect(pageTitleOf(gymnasticsTab.value)).toBe(MODALITY_NAMES.G);
    expect(pageTitleOf(BODY_COMP_TAB)).toBe("Body composition");
    expect(pageTitleOf(LIFT_HISTORY_TAB)).toBe("Lifts and benchmarks");
    expect(pageTitleOf(OVERVIEW_TAB)).toBe("Overview");
    expect(pageTitleOf(TIMELINE_TAB)).toBe("Timeline");
    expect(pageTitleOf(LIFTS_TAB)).toBe("Progress");
    // The four reports share one heading, so it does not change as the tab does; the tab and the sheet name the report (R-64).
    for (const t of ALL_TABS.filter((t) => t.group === "Reports")) expect(pageTitleOf(t.value)).toBe("Reports");
  });
});

describe("SectionLinks", () => {
  it("marks the current section and opens a section on its first view", () => {
    const onValueChange = vi.fn();
    render(<SectionLinks value={strengthTab.value} onValueChange={onValueChange} />);

    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Overview",
      "Training",
      "Nutrition",
      "Body",
      "Insights",
      "Reports",
    ]);
    expect(screen.getByRole("button", { name: "Training" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("button", { name: "Overview" })).not.toHaveAttribute("aria-current");

    fireEvent.click(screen.getByRole("button", { name: "Training" }));
    expect(onValueChange).toHaveBeenCalledWith(WORKOUTS_TAB);
    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(onValueChange).toHaveBeenCalledWith(OVERVIEW_TAB);

    fireEvent.click(screen.getByRole("button", { name: "Insights" }));
    expect(onValueChange).toHaveBeenCalledWith(LIFTS_TAB);
    fireEvent.click(screen.getByRole("button", { name: "Nutrition" }));
    expect(onValueChange).toHaveBeenCalledWith(NUTRITION_TAB);
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    expect(onValueChange).toHaveBeenCalledWith(BODY_COMP_TAB);
    fireEvent.click(screen.getByRole("button", { name: "Reports" }));
    expect(onValueChange).toHaveBeenCalledWith(REPORTS_TAB);
  });

  it("draws one decorative icon per section without changing its accessible name", () => {
    render(<SectionLinks value={OVERVIEW_TAB} onValueChange={vi.fn()} />);
    for (const name of ["Overview", "Training", "Nutrition", "Body", "Insights", "Reports"]) {
      const button = screen.getByRole("button", { name });
      const icons = button.querySelectorAll("svg");
      expect(icons).toHaveLength(1);
      expect(icons[0]).toHaveAttribute("aria-hidden", "true");
    }
  });
});

describe("SubNav", () => {
  it("shows Workouts, Lifts and Movements first in Training, then every domain and modality at once, as three labeled groups", () => {
    const onValueChange = vi.fn();
    render(<SubNav value={strengthTab.value} onValueChange={onValueChange} />);

    const history = screen.getByRole("group", { name: "History" });
    expect(within(history).getAllByRole("button").map((b) => b.textContent)).toEqual(["Workouts", "Lifts", "Movements"]);
    const domains = screen.getByRole("group", { name: "Domains" });
    const modalities = screen.getByRole("group", { name: "Modalities" });
    expect(within(domains).getAllByRole("button")).toHaveLength(DOMAIN_LIST.length);
    expect(within(modalities).getAllByRole("button")).toHaveLength(MODALITY_LIST.length);
    expect(within(domains).getByRole("button", { name: "Strength" })).toHaveAttribute("aria-current", "page");

    fireEvent.click(within(modalities).getByRole("button", { name: "Gymnastics" }));
    expect(onValueChange).toHaveBeenCalledWith(gymnasticsTab.value);

    const nav = screen.getByRole("navigation", { name: "Training views" });
    const all = within(nav).getAllByRole("button").map((b) => b.textContent);
    expect(all.slice(0, 3)).toEqual(["Workouts", "Lifts", "Movements"]);
    expect(all).toHaveLength(3 + DOMAIN_LIST.length + MODALITY_LIST.length);
  });

  it("puts each group's label above its tabs, not in line with them", () => {
    render(<SubNav value={strengthTab.value} onValueChange={vi.fn()} />);
    for (const name of ["History", "Domains", "Modalities"]) {
      const group = screen.getByRole("group", { name });
      const [label, tabs] = Array.from(group.children);
      expect(label).toHaveTextContent(name);
      expect(label!.tagName).toBe("SPAN");
      // The label is a header, never one of the clickable tabs.
      expect(within(tabs as HTMLElement).getAllByRole("button").every((b) => b.textContent !== name)).toBe(true);
    }
  });

  it("lists the Insights views", () => {
    render(<SubNav value={LIFTS_TAB} onValueChange={vi.fn()} />);
    const nav = screen.getByRole("navigation", { name: "Insights views" });
    expect(within(nav).getAllByRole("button").map((b) => b.textContent)).toEqual([
      "Progress",
      "Timeline",
      "Relative strength",
      "Protein",
      "Intake and weight",
    ]);
  });

  it("renders nothing for a single-view section", () => {
    for (const value of [OVERVIEW_TAB, BODY_COMP_TAB]) {
      const { container, unmount } = render(<SubNav value={value} onValueChange={vi.fn()} />);
      expect(container).toBeEmptyDOMElement();
      unmount();
    }
  });
});

describe("SubNav overflow", () => {
  /** jsdom has no layout, so the row's widths are stubbed: `scrollWidth` wide content in a `clientWidth` row. */
  function stubRow(scrollWidth: number, clientWidth: number) {
    const sw = vi.spyOn(HTMLElement.prototype, "scrollWidth", "get").mockReturnValue(scrollWidth);
    const cw = vi.spyOn(HTMLElement.prototype, "clientWidth", "get").mockReturnValue(clientWidth);
    return () => {
      sw.mockRestore();
      cw.mockRestore();
    };
  }

  it("marks the edge with more tabs past it, and moves the mark as the row scrolls", () => {
    const restore = stubRow(1350, 350);
    try {
      render(<SubNav value={WORKOUTS_TAB} onValueChange={() => {}} />);
      const nav = screen.getByRole("navigation", { name: "Training views" });
      const row = nav.parentElement as HTMLElement;
      expect(row).toHaveAttribute("data-overflow-right", "true");
      expect(row).not.toHaveAttribute("data-overflow-left");

      nav.scrollLeft = 1000;
      fireEvent.scroll(nav);
      expect(row).toHaveAttribute("data-overflow-left", "true");
      expect(row).not.toHaveAttribute("data-overflow-right");
    } finally {
      restore();
    }
  });

  it("puts its scroll buttons beside the row, never over a tab, disabled at the end they can't scroll past", () => {
    const restore = stubRow(1350, 350);
    try {
      render(<SubNav value={WORKOUTS_TAB} onValueChange={() => {}} />);
      const nav = screen.getByRole("navigation", { name: "Training views" });
      const row = nav.parentElement as HTMLElement;
      const left = document.querySelector("[data-scroll-button=left]") as HTMLButtonElement;
      const right = document.querySelector("[data-scroll-button=right]") as HTMLButtonElement;
      // Siblings of the row, not inside it, so neither can sit on top of a tab.
      expect(row.contains(left) || row.contains(right)).toBe(false);
      expect(left.parentElement).toBe(row.parentElement);
      expect(left).toBeDisabled();
      expect(right).toBeEnabled();
      // The fades take no clicks.
      for (const fade of row.querySelectorAll("div[aria-hidden=true]")) expect(fade.className).toMatch(/pointer-events-none/);
    } finally {
      restore();
    }
  });

  it("keeps a group's label in view while its tabs scroll", () => {
    render(<SubNav value={WORKOUTS_TAB} onValueChange={() => {}} />);
    const labels = [...document.querySelectorAll("[data-group-label]")];
    expect(labels.map((l) => l.textContent)).toEqual(["History", "Domains", "Modalities"]);
    for (const l of labels) expect(l.className.split(" ")).toEqual(expect.arrayContaining(["sticky", "left-0", "bg-background"]));
  });

  it("shows no edge when every tab fits", () => {
    const restore = stubRow(1216, 1216);
    try {
      render(<SubNav value={WORKOUTS_TAB} onValueChange={() => {}} />);
      const row = screen.getByRole("navigation", { name: "Training views" }).parentElement as HTMLElement;
      expect(row).not.toHaveAttribute("data-overflow-left");
      expect(row).not.toHaveAttribute("data-overflow-right");
    } finally {
      restore();
    }
  });

  it("scrolls the selected tab into view whenever it changes", () => {
    const scrollIntoView = vi.fn();
    Object.defineProperty(HTMLElement.prototype, "scrollIntoView", { value: scrollIntoView, configurable: true });
    try {
      const { rerender } = render(<SubNav value={WORKOUTS_TAB} onValueChange={() => {}} />);
      rerender(<SubNav value={gymnasticsTab.value} onValueChange={() => {}} />);
      const last = scrollIntoView.mock.contexts.at(-1) as HTMLElement;
      expect(last).toHaveTextContent("Gymnastics");
      expect(scrollIntoView).toHaveBeenLastCalledWith({ inline: "nearest", block: "nearest" });
    } finally {
      delete (HTMLElement.prototype as { scrollIntoView?: unknown }).scrollIntoView;
    }
  });
});
