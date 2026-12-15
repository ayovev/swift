import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Landing } from "@/components/landing/Landing";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { readAudience } from "@/lib/audience";

function renderLanding(over: { loading?: boolean; error?: string | null } = {}) {
  return render(
    <ThemeProvider>
      <Landing
        loading={over.loading ?? false}
        reveal={null}
        error={over.error ?? null}
        onFile={vi.fn()}
        onSample={vi.fn()}
        onDismissError={vi.fn()}
        onSyncedWorkoutData={vi.fn()}
        onSyncedBodyCompData={vi.fn()}
        onSyncedTimeline={vi.fn()}
        onSyncedWeighIns={vi.fn()}
        onSyncedNutrition={vi.fn()}
      />
    </ThemeProvider>
  );
}

describe("Landing splash", () => {
  // jsdom 31.2 added matchMedia, so the splash no longer treats jsdom as "no animation to wait for".
  // These tests are about the choice itself, so ask for reduced motion, which applies it at once;
  // the takeover's timing has its own block below.
  beforeEach(() => {
    localStorage.removeItem("swift.audience");
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("shows both sides on a first visit", () => {
    renderLanding();
    expect(screen.getByRole("button", { name: /^i'm an athlete\./i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^i'm a coach\./i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /upload your sugarwod csv export/i })).toBeNull();
  });

  it("is a page of its own to a screen reader: one main landmark and one level-one heading (axe: landmark-one-main, page-has-heading-one)", () => {
    renderLanding();
    expect(screen.getAllByRole("main")).toHaveLength(1);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  });

  it("keeps the dropzone's file input out of the accessibility tree and outside the button that opens it", () => {
    renderLanding();
    fireEvent.click(screen.getByRole("button", { name: /^i'm an athlete\./i }));
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    expect(input).toHaveAttribute("aria-hidden", "true");
    expect(input.closest('[role="button"]')).toBeNull();
  });

  it("remembers an athlete choice and shows the upload page", () => {
    renderLanding();
    fireEvent.click(screen.getByRole("button", { name: /^i'm an athlete\./i }));
    expect(readAudience()).toBe("athlete");
    expect(screen.getByRole("button", { name: /upload your sugarwod csv export/i })).toBeInTheDocument();
    expect(screen.getByText(/upload your sugarwod export/i)).toBeInTheDocument();
  });

  it("uses coach copy after choosing coach, and can switch back", () => {
    renderLanding();
    fireEvent.click(screen.getByRole("button", { name: /^i'm a coach\./i }));
    expect(readAudience()).toBe("coach");
    expect(screen.getByText(/an athlete sends you/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "I'm an athlete" }));
    expect(readAudience()).toBe("athlete");
    expect(screen.queryByText(/an athlete sends you/i)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "I'm a coach" }));
    expect(readAudience()).toBe("coach");
  });

  it("keeps the role switch out of the header, which holds only the color mode switch (no accent picker)", () => {
    localStorage.setItem("swift.audience", "athlete");
    renderLanding();
    const header = screen.getByRole("banner");
    expect(header.querySelector("button:not([role=radio])")).toBeNull();
    expect(screen.getByRole("radiogroup", { name: /color mode/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /accent color/i })).toBeNull();
  });

  it("skips the splash once a choice is stored", () => {
    localStorage.setItem("swift.audience", "coach");
    renderLanding();
    expect(screen.queryByRole("button", { name: /^i'm a coach\./i })).toBeNull();
  });

  it("keeps the page it is on while an upload is loading or has failed", () => {
    const { unmount } = renderLanding({ loading: true });
    expect(screen.queryByRole("button", { name: /^i'm an? (athlete|coach)\./i })).toBeNull();
    unmount();
    renderLanding({ error: "bad file" });
    expect(screen.getByText("bad file")).toBeInTheDocument();
  });
});

describe("Landing splash takeover", () => {
  beforeEach(() => localStorage.removeItem("swift.audience"));

  it("lets the chosen side fill the screen before applying the choice, and ignores a second click", () => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
    try {
      renderLanding();
      fireEvent.click(screen.getByRole("button", { name: /^i'm a coach\./i }));
      fireEvent.click(screen.getByRole("button", { name: /^i'm an athlete\./i }));
      expect(readAudience()).toBeNull();
      act(() => void vi.advanceTimersByTime(500));
      expect(readAudience()).toBe("coach");
      expect(screen.getByRole("button", { name: /upload your sugarwod csv export/i })).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});

describe("Landing splash design", () => {
  beforeEach(() => localStorage.removeItem("swift.audience"));

  const halves = () => [
    screen.getByRole("button", { name: /^i'm an athlete\./i }),
    screen.getByRole("button", { name: /^i'm a coach\./i }),
  ];

  it("names each half for the person and says what it is for, with no separate label to click", () => {
    renderLanding();
    const [athlete, coach] = halves();
    expect(athlete).toHaveTextContent("I'm an athlete.");
    expect(athlete).toHaveTextContent(/training history adds up to/i);
    expect(coach).toHaveTextContent("I'm a coach.");
    expect(coach).toHaveTextContent(/report with your name and logo/i);
    expect(coach).toHaveTextContent(/their file stays in your browser/i);
    expect(screen.queryByText(/continue as/i)).toBeNull();
  });

  it("makes each half one control: the whole panel is the button, with nothing interactive inside it", () => {
    renderLanding();
    for (const half of halves()) {
      expect(half.tagName).toBe("BUTTON");
      expect(half.querySelector("button, a, input, [role=button]")).toBeNull();
    }
  });

  it("keeps the texture and the arrow cue out of the accessibility tree and out of the way of a click", () => {
    renderLanding();
    for (const half of halves()) {
      const texture = half.querySelector<HTMLElement>(".pointer-events-none");
      expect(texture).not.toBeNull();
      expect(texture).toHaveAttribute("aria-hidden", "true");
      // Hidden in forced colors, where a texture would only add noise behind the text.
      expect(texture!.className).toContain("forced-colors:hidden");
      const arrow = half.querySelector("svg");
      expect(arrow).toHaveAttribute("aria-hidden", "true");
    }
  });

  it("shows the arrow at rest on a coarse pointer and for the half in use on a fine one", () => {
    renderLanding();
    for (const half of halves()) {
      const cls = half.querySelector("svg")!.getAttribute("class") ?? "";
      expect(cls).toContain("opacity-0");
      for (const state of ["pointer-coarse", "group-hover", "group-focus-visible", "group-active"]) {
        expect(cls, state).toContain(`${state}:opacity-100`);
      }
    }
  });

  it("measures each text block on mount and resize, so the texture dims behind the copy with no pointer event", () => {
    let notify: ResizeObserverCallback = () => {};
    const observed: Element[] = [];
    vi.stubGlobal(
      "ResizeObserver",
      class {
        constructor(cb: ResizeObserverCallback) {
          notify = cb;
        }
        observe(el: Element) {
          observed.push(el);
        }
        disconnect() {}
      },
    );
    try {
      renderLanding();
      expect(observed).toHaveLength(2);
      act(() => notify(observed.map((target) => ({ target }) as ResizeObserverEntry), {} as ResizeObserver));
      for (const half of halves()) {
        // jsdom has no layout, so the block measures 0 by 0 plus 14px of padding each side.
        expect(half.style.getPropertyValue("--cw")).toBe("28px");
        expect(half.style.getPropertyValue("--ch")).toBe("28px");
      }
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("measures the text block on keyboard focus too", () => {
    renderLanding();
    const [athlete] = halves();
    expect(athlete!.style.getPropertyValue("--cw")).toBe("");
    fireEvent.focus(athlete!);
    expect(athlete!.style.getPropertyValue("--cw")).toBe("28px");
  });
});

describe("Landing upload screen", () => {
  beforeEach(() => localStorage.setItem("swift.audience", "athlete"));

  // Not having the export yet is what stops most first visits, so the guide sits right under the dropzone, ahead of the
  // sample, sync, restore and role options; it used to be last.
  it("puts the export guide straight after the dropzone, before the other options", () => {
    renderLanding();
    const guide = screen.getByRole("button", { name: /don't have your export yet/i });
    const sample = screen.getByRole("button", { name: /sample data/i });
    expect(guide.compareDocumentPosition(sample) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});
