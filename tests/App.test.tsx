import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { loadBodyCompMeta, loadBodyCompRows, saveBodyCompMeta, saveBodyCompRows } from "@/lib/storage/bodyCompStorage";
import { scanRow } from "./fixtures/rows";
import { idbClearAll } from "@/lib/storage/idbStore";
import { loadWeighIns, saveWeighIns } from "@/lib/storage/weighInsStorage";
import { loadNutritionDays, loadNutritionMeta, saveNutritionDays, saveNutritionMeta } from "@/lib/storage/nutritionStorage";
import { nutritionCsv } from "./fixtures/nutritionCsv";
import { loadTimeline } from "@/lib/storage/timelineStorage";
import { loadViewPreferences, saveViewPreferences } from "@/lib/storage/viewPreferencesStorage";
import { loadWorkoutMeta, loadWorkoutRows, saveWorkoutMeta, saveWorkoutRows } from "@/lib/storage/workoutStorage";
import { loadSampleInBodyCsvText, loadSampleInBodyRows } from "./fixtures/sampleInBodyRows";
import { loadSampleCsvText, loadSampleRows } from "./fixtures/sampleRows";

// pdf.js needs a real browser worker; the Cal AI parser itself is tested over a real PDF in calAiReport.test.ts. Here only the
// lines it would read are stubbed, so the app's handling of a PDF upload is what is tested.
vi.mock("@/lib/nutrition/readPdfText", () => ({
  readPdfLines: async () => [
    "March 2, 2026",
    "Foods Calories Protein Carbs Fat Fiber Sugar Sodium Time",
    "Oatmeal 310 9g 54g 6g 4g 8g 0mg 7:05am",
    "TOTAL Calories eaten: 310 Calories burned: 0 Net (eaten-burned): 310",
  ],
}));
import { logRow } from "./fixtures/rows";

/** A GRACE with a score; the App tests only need a dated, classifiable row. */
const graceRow = (date: string) =>
  logRow(date, "GRACE", "30 clean and jerks for time Rx (95/135 lb)", { best_result_raw: "180", best_result_display: "3:00" });

function renderApp() {
  return render(
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}

// The dashboard is a lazy chunk (CLAUDE.md, "Architecture: the bundle split"). In the browser that is a network fetch; here the first
// import transforms the whole dashboard module graph, which on a slow CI runner took longer than findBy's one second and failed the first test
// that waited for it. Warm it once, with a generous hook timeout, so each test measures the app and not the cold transform.
beforeAll(async () => {
  await import("@/components/dashboard/Dashboard");
}, 60_000);

afterEach(async () => {
  await idbClearAll();
});

/** The dashboard's header always has exactly one Settings button once it's rendered. */
function findDashboard(timeout = 3000) {
  return screen.findByRole("button", { name: "Settings" }, { timeout });
}

/**
 * The dashboard opens on Overview, which reads the full history and has no
 * date range or grouping control (docs/overview.md); Training has both.
 */
async function findRangeView() {
  await findDashboard();
  fireEvent.click(screen.getByRole("button", { name: "Training" }));
}

/** Start over, the file pickers and sync live in the Settings view (SettingsPage.tsx). */
async function openSettings() {
  fireEvent.click(await findDashboard());
  return screen.findByRole("heading", { level: 1, name: "Settings" });
}

/** The grouping control is a Radix dropdown in ScopeLine, which opens on pointerdown, not click. */
async function chooseGrouping(name: RegExp) {
  fireEvent.pointerDown(screen.getByRole("button", { name: /^Grouped by/ }), { button: 0 });
  const item = await screen.findByRole("menuitemradio", { name });
  fireEvent.click(item);
}

async function openGroupingMenu() {
  fireEvent.pointerDown(screen.getByRole("button", { name: /^Grouped by/ }), { button: 0 });
  return screen.findByRole("menu");
}

describe("App — local persistence", () => {
  it("shows the upload screen when nothing is stored", async () => {
    renderApp();
    await screen.findByRole("button", { name: /upload your sugarwod csv export/i });
  });

  it("restores persisted workout and body composition rows on mount, skipping straight to the dashboard", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    const bodyRows = await loadSampleInBodyRows();
    await saveWorkoutRows(rows);
    await saveBodyCompRows(bodyRows);

    renderApp();

    await findDashboard();
  });

  // Parses and renders the real 1,209-row sample export twice over (once on
  // upload, once again from storage after remount), on top of the two
  // MIN_LOADING_MS/REVEAL_HOLD_MS floors — comfortably over vitest's default
  // 5000ms test timeout on a loaded CI runner even though nothing is hung,
  // hence the explicit budget below rather than the suite default.
  it(
    "persists an uploaded file so a fresh mount restores it without re-uploading",
    async () => {
      const { container, unmount } = renderApp();
      await screen.findByRole("button", { name: /upload your sugarwod csv export/i });

      const input = container.querySelector('input[type="file"]');
      if (!input) throw new Error("expected the upload dropzone to render a file input");
      const file = new File([loadSampleCsvText()], "export.csv", { type: "text/csv" });
      fireEvent.change(input, { target: { files: [file] } });

      // The loading state is floored to MIN_LOADING_MS (see App.tsx) so the
      // loading bar is actually visible, which pushes this past the default
      // findByRole timeout.
      await findDashboard(3000);
      await waitFor(
        async () => {
          expect(await loadWorkoutRows()).toHaveLength(1209);
        },
        { timeout: 3000 }
      );

      unmount();
      renderApp();

      // The second mount restores from storage rather than showing the upload
      // screen — no re-upload needed for data that's already there.
      await findDashboard(3000);
    },
    15000
  );

  it("chalks in a workout/PR summary right after upload, then hands off to the dashboard", async () => {
    const { container } = renderApp();
    await screen.findByRole("button", { name: /upload your sugarwod csv export/i });

    const input = container.querySelector('input[type="file"]');
    if (!input) throw new Error("expected the upload dropzone to render a file input");
    const file = new File([loadSampleCsvText()], "export.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });

    // Numbers count up, so match the shape rather than a settled value —
    // this is a beat, not a stop, and it hands off to the dashboard next.
    await screen.findByText(/[\d,]+ workouts logged · [\d,]+ personal records/i, undefined, {
      timeout: 3000,
    });
    await findDashboard(3000);
  });

  it("'Start over' clears persisted data, not just the in-memory view", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    const bodyRows = await loadSampleInBodyRows();
    await saveWorkoutRows(rows);
    await saveBodyCompRows(bodyRows);
    await saveBodyCompMeta({ uploadedAt: "2026-11-02T12:00:00.000Z" });
    await saveViewPreferences({
      granularity: "weekly",
      rangePreset: "last_3_months",
      customRange: null,
    });

    renderApp();
    await openSettings();
    const startOver = await screen.findByRole("button", { name: /start over/i });
    fireEvent.click(startOver);
    const confirmReset = await screen.findByRole("button", { name: /^reset$/i });
    fireEvent.click(confirmReset);

    await waitFor(async () => {
      expect(await loadWorkoutRows()).toBeUndefined();
      expect(await loadBodyCompRows()).toBeUndefined();
      expect(await loadBodyCompMeta()).toBeUndefined();
      expect(await loadViewPreferences()).toBeUndefined();
    });
  });

  it("'Remove' on one dataset clears only that dataset, from the page and from storage", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    await saveWorkoutRows(rows);
    await saveBodyCompRows([scanRow("2026-11-05")]);
    await saveWeighIns([{ date: "2026-11-01", weightLb: 190, source: "manual" }]);

    renderApp();
    await openSettings();
    fireEvent.click(await screen.findByRole("button", { name: "Remove, weigh-ins" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove weigh-ins" }));

    await waitFor(async () => expect(await loadWeighIns()).toBeUndefined());
    expect(await screen.findByText("No weigh-ins yet")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remove, weigh-ins" })).toBeNull();
    // Everything else is where it was.
    expect(await loadWorkoutRows()).toEqual(rows);
    expect((await loadBodyCompRows())?.length).toBe(1);
    expect(await loadTimeline()).toBeUndefined();

    fireEvent.click(screen.getByRole("button", { name: "Remove, body composition" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove body composition" }));
    await waitFor(async () => expect(await loadBodyCompRows()).toBeUndefined());
    expect(await screen.findByText("No InBody file yet")).toBeInTheDocument();
    expect(await loadWorkoutRows()).toEqual(rows);
  });

  it("dates the InBody file: restored from storage, shown to an athlete, and removed with it", async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    await saveBodyCompRows(await loadSampleInBodyRows());
    await saveBodyCompMeta({ uploadedAt: "2026-11-02T12:00:00.000Z" });

    renderApp();
    await openSettings();
    expect(await screen.findByRole("region", { name: "Your data" })).toHaveTextContent("added Nov 2, 2026");

    fireEvent.click(screen.getByRole("button", { name: "Remove, body composition" }));
    fireEvent.click(await screen.findByRole("button", { name: "Remove body composition" }));
    await waitFor(async () => expect(await loadBodyCompMeta()).toBeUndefined());
    expect(await screen.findByText("No InBody file yet")).toBeInTheDocument();
  });

  it("stamps a new InBody upload and keeps the stamp across a reload", { timeout: 20000 }, async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    const before = Date.now();
    const { container } = renderApp();
    await openSettings();
    // Settings' hidden file inputs, in page order: workout log, InBody, nutrition, backup restore.
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[1]!, {
      target: { files: [new File([loadSampleInBodyCsvText()], "inbody.csv", { type: "text/csv" })] },
    });
    await waitFor(async () => expect(await loadBodyCompMeta()).toBeDefined(), { timeout: 8000 });
    const meta = (await loadBodyCompMeta())!;
    expect(Date.parse(meta.uploadedAt)).toBeGreaterThanOrEqual(before);
    expect(await loadBodyCompRows()).toBeDefined();
  });

  it("stores a MyFitnessPal file as daily totals only, restores it on reload, and Remove clears it alone", { timeout: 20000 }, async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    await saveWorkoutRows(rows);
    await saveWeighIns([{ date: "2026-11-01", weightLb: 190, source: "manual" }]);
    const { container, unmount } = renderApp();
    await openSettings();
    expect(await screen.findByText("No food diary yet")).toBeInTheDocument();
    const inputs = container.querySelectorAll('input[type="file"]');
    const csv = nutritionCsv([
      { date: "2026-11-02", meal: "Breakfast", kcal: 600, fat: 20, carbs: 60, protein: 45, note: "private" },
      { date: "2026-11-02", meal: "Pre-Workout", kcal: 420, fat: 17.5, carbs: 0, protein: 70 },
      { date: "2026-11-03", meal: "Lunch", kcal: 900, fat: 30, carbs: 90, protein: 60 },
    ]);
    fireEvent.change(inputs[2]!, { target: { files: [new File([csv], "Nutrition-Summary.csv", { type: "text/csv" })] } });
    await waitFor(async () => expect(await loadNutritionDays()).toHaveLength(2), { timeout: 8000 });
    expect(await loadNutritionDays()).toEqual([
      { date: "2026-11-02", kcal: 1020, proteinG: 115, carbsG: 60, fatG: 37.5 },
      { date: "2026-11-03", kcal: 900, proteinG: 60, carbsG: 90, fatG: 30 },
    ]);
    expect(await loadNutritionMeta()).toBeDefined();
    expect(await screen.findByRole("region", { name: "Your data" })).toHaveTextContent("MyFitnessPal · 2 days · last Nov 3, 2026");

    unmount();
    renderApp();
    await openSettings();
    expect(await screen.findByRole("region", { name: "Your data" })).toHaveTextContent("MyFitnessPal · 2 days");
    fireEvent.click(screen.getByRole("button", { name: "Remove, nutrition log" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Remove nutrition log?" });
    expect(dialog).toHaveTextContent("workout log, InBody scans, weigh-ins and timeline entries stay");
    fireEvent.click(within(dialog).getByRole("button", { name: "Remove nutrition log" }));
    await waitFor(async () => expect(await loadNutritionDays()).toBeUndefined());
    expect(await loadNutritionMeta()).toBeUndefined();
    expect(await screen.findByText("No food diary yet")).toBeInTheDocument();
    expect(await loadWorkoutRows()).toEqual(rows);
    expect(await loadWeighIns()).toHaveLength(1);
  });

  it("reads a Cal AI report PDF into the same nutrition log, and names the app in Settings", { timeout: 20000 }, async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    const { container } = renderApp();
    await openSettings();
    expect(await screen.findByText("No food diary yet")).toBeInTheDocument();
    const input = container.querySelectorAll('input[type="file"]')[2]!;
    expect(input).toHaveAttribute("accept", ".csv,text/csv,.pdf,application/pdf");
    fireEvent.change(input, { target: { files: [new File(["%PDF-1.7 ..."], "Cal AI Report.pdf", { type: "application/pdf" })] } });
    await waitFor(async () => expect(await loadNutritionDays()).toHaveLength(1), { timeout: 8000 });
    expect(await loadNutritionDays()).toEqual([{ date: "2026-03-02", kcal: 310, proteinG: 9, carbsG: 54, fatG: 6 }]);
    expect((await loadNutritionMeta())?.source).toBe("cal-ai");
    expect(await screen.findByRole("region", { name: "Your data" })).toHaveTextContent("Cal AI · 1 day · last Mar 2, 2026");
  });

  it("says plainly why a nutrition file was refused, and stores nothing", { timeout: 20000 }, async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    const { container } = renderApp();
    await openSettings();
    const inputs = container.querySelectorAll('input[type="file"]');
    fireEvent.change(inputs[2]!, { target: { files: [new File([loadSampleCsvText()], "export.csv", { type: "text/csv" })] } });
    expect(await screen.findByRole("alert", {}, { timeout: 8000 })).toHaveTextContent(/doesn't look like a MyFitnessPal Nutrition Summary/);
    expect(await loadNutritionDays()).toBeUndefined();
  });

  it("'Start over' clears the nutrition log with everything else", async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    await saveNutritionDays([{ date: "2026-11-02", kcal: 2500, proteinG: 180, carbsG: 250, fatG: 80 }]);
    await saveNutritionMeta({ uploadedAt: "2026-11-02T12:00:00.000Z" });
    renderApp();
    await openSettings();
    fireEvent.click(await screen.findByRole("button", { name: /start over/i }));
    fireEvent.click(await screen.findByRole("button", { name: /^reset$/i }));
    await waitFor(async () => {
      expect(await loadNutritionDays()).toBeUndefined();
      expect(await loadNutritionMeta()).toBeUndefined();
    });
  });

  it("Settings is a view: it marks no section, and Back returns to the view it was opened from", async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    renderApp();
    await findRangeView();
    fireEvent.click(screen.getByRole("button", { name: "Movements" }));
    const settings = await findDashboard();

    fireEvent.click(settings);
    await screen.findByRole("heading", { level: 1, name: "Settings" });
    expect(settings).toHaveAttribute("aria-current", "page");
    const sections = within(screen.getByRole("navigation", { name: "Sections" }));
    for (const name of ["Overview", "Training", "Nutrition", "Body", "Insights", "Reports"]) {
      expect(sections.getByRole("button", { name })).not.toHaveAttribute("aria-current");
    }

    fireEvent.click(screen.getByRole("button", { name: "Back to Training" }));
    await screen.findByRole("heading", { level: 1, name: "Movements" });
    expect(settings).not.toHaveAttribute("aria-current");
  });

  it("'Start over' on real uploaded data requires confirming a destructive dialog first", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    await saveWorkoutRows(rows);

    renderApp();
    await openSettings();
    const startOver = await screen.findByRole("button", { name: /start over/i });
    fireEvent.click(startOver);

    await screen.findByText(/this can't be undone/i);
    expect(await loadWorkoutRows()).toEqual(rows);

    fireEvent.click(screen.getByRole("button", { name: /cancel/i }));
    await waitFor(() => {
      expect(screen.queryByText(/this can't be undone/i)).not.toBeInTheDocument();
    });
    expect(await loadWorkoutRows()).toEqual(rows);
  });

  // Loads and parses the full sample export, then waits out the reveal's
  // MIN_LOADING_MS/REVEAL_HOLD_MS floors before Settings is reachable — the
  // same work as the upload tests above, so the same explicit budget rather
  // than vitest's 5000ms default (CI measured it at 5.8s).
  it(
    "'Start over' on sample data resets immediately, with no confirmation dialog",
    async () => {
      const csvText = loadSampleCsvText();
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({ ok: true, text: async () => csvText }))
      );

      try {
        renderApp();
        const sampleButton = await screen.findByRole("button", { name: /sample data/i });
        // The button is disabled while App's own mount-restore effect is still
        // resolving (loading={state.status === "loading"}) — wait for it to be
        // enabled, not just present, or a click here silently no-ops on the
        // still-disabled native button.
        await waitFor(() => expect(sampleButton).toBeEnabled());
        fireEvent.click(sampleButton);
        await findDashboard(3000);

        // Sample mode is announced once, by the full-width strip above the
        // header — not by a chip in the header or notes elsewhere on the page.
        const strips = screen.getAllByRole("status").filter((el) => /^Sample data/.test(el.textContent ?? ""));
        expect(strips).toHaveLength(1);
        expect(strips[0]).toHaveTextContent("Sample data · Use your own");
        expect(screen.queryByText(/sample data isn't stored/i)).not.toBeInTheDocument();
        expect(screen.queryByText(/stored in this browser only/i)).not.toBeInTheDocument();

        await openSettings();

        const startOver = screen.getByRole("button", { name: /start over/i });
        fireEvent.click(startOver);

        expect(screen.queryByText(/this can't be undone/i)).not.toBeInTheDocument();
        await waitFor(() => {
          expect(screen.getByRole("button", { name: /sample data/i })).toBeInTheDocument();
        });
      } finally {
        vi.unstubAllGlobals();
      }
    },
    15000
  );

  // Same sample-load cost as the test above, so the same explicit budget.
  it(
    "the sample strip's 'Use your own' goes straight back to the upload screen",
    async () => {
      const csvText = loadSampleCsvText();
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({ ok: true, text: async () => csvText }))
      );

      try {
        renderApp();
        const sampleButton = await screen.findByRole("button", { name: /sample data/i });
        await waitFor(() => expect(sampleButton).toBeEnabled());
        fireEvent.click(sampleButton);
        await findDashboard(3000);

        fireEvent.click(screen.getByRole("button", { name: "Use your own" }));

        expect(await screen.findByRole("button", { name: /upload your sugarwod csv export/i })).toBeInTheDocument();
        expect(screen.queryByText(/this can't be undone/i)).not.toBeInTheDocument();
      } finally {
        vi.unstubAllGlobals();
      }
    },
    15000
  );

  // The demo link (lib/demoLink.ts). Same sample-load cost as the tests above, so the same explicit budget.
  it(
    "opens sample mode from the demo link when nothing is stored, and clears the link",
    async () => {
      const csvText = loadSampleCsvText();
      vi.stubGlobal(
        "fetch",
        vi.fn(async () => ({ ok: true, text: async () => csvText }))
      );
      window.history.replaceState(null, "", "/?demo");

      try {
        renderApp();
        await findDashboard(5000);
        const strips = screen.getAllByRole("status").filter((el) => /^Sample data/.test(el.textContent ?? ""));
        expect(strips).toHaveLength(1);
        expect(window.location.search).toBe("");
        // Sample mode stores nothing, so the link leaves nothing behind.
        expect(await loadWorkoutRows()).toBeUndefined();
        // Its generated nutrition log is shown in Settings, in memory only.
        await openSettings();
        expect(await screen.findByRole("region", { name: "Your data" })).toHaveTextContent(/Food diary · [\d,]+ days/);
        expect(within(screen.getByRole("region", { name: "Your data" })).queryByRole("button", { name: "Remove, nutrition log" })).toBeNull();
        expect(await loadNutritionDays()).toBeUndefined();
      } finally {
        vi.unstubAllGlobals();
        window.history.replaceState(null, "", "/");
      }
    },
    15000
  );

  it("ignores the demo link over a stored workout log, so the athlete's own data opens and stays", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    await saveWorkoutRows(rows);
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    window.history.replaceState(null, "", "/?demo");

    try {
      renderApp();
      await findDashboard();
      expect(screen.queryAllByRole("status").filter((el) => /^Sample data/.test(el.textContent ?? ""))).toHaveLength(0);
      expect(screen.getByText(/stored in this browser only/i)).toBeInTheDocument();
      expect(fetchSpy).not.toHaveBeenCalled();
      expect(window.location.search).toBe("");
      expect(await loadWorkoutRows()).toEqual(rows);
    } finally {
      vi.unstubAllGlobals();
      window.history.replaceState(null, "", "/");
    }
  });

  // Parses the real 1,209-row export and waits out the upload's
  // MIN_LOADING_MS/REVEAL_HOLD_MS floors — about 4s alone, so it gets the
  // same explicit budget as the persistence test above rather than the
  // suite's 5000ms default, which a loaded runner can tip it over.
  it(
    "Settings' 'Replace file' for the workout log replaces it without touching persisted preferences",
    async () => {
      const rows = (await loadSampleRows()).slice(0, 5);
      await saveWorkoutRows(rows);

      renderApp();
      await openSettings();
      const replace = screen.getByRole("button", { name: "Replace file, workout log" });
      // FilePickerButton renders its hidden input as the button's next sibling.
      const input = replace.nextElementSibling;
      if (!(input instanceof HTMLInputElement)) throw new Error("expected the replace control to render a file input");

      const file = new File([loadSampleCsvText()], "export.csv", { type: "text/csv" });
      fireEvent.change(input, { target: { files: [file] } });

      await screen.findByText(/[\d,]+ workouts logged · [\d,]+ personal records/i, undefined, {
        timeout: 3000,
      });
      await findDashboard(3000);

      const stored = await loadWorkoutRows();
      expect(stored?.length).toBeGreaterThan(rows.length);
    },
    15000
  );

  it("restores the selected granularity and date-range preset on a fresh mount", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    await saveWorkoutRows(rows);
    await saveViewPreferences({
      granularity: "weekly",
      rangePreset: "last_3_months",
      customRange: null,
    });

    renderApp();
    await findRangeView();

    expect(screen.getByRole("button", { name: "Grouped by week" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /last 3 months/i })).toBeInTheDocument();
  });

  it("restores All time when the saved preset is one that no longer exists", async () => {
    // "Last 9 months" was a preset once. A browser that saved it must open on All time, not on a range of nothing.
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    await saveViewPreferences({
      granularity: "weekly",
      rangePreset: "last_9_months" as never,
      customRange: null,
    });

    renderApp();
    await findRangeView();

    expect(screen.getByRole("button", { name: "Grouped by week" })).toBeInTheDocument();
    // The trigger reads "all time" for an unknown id either way, so the proof is the menu: All time is the marked option.
    fireEvent.click(screen.getByRole("button", { name: /all time/i }));
    expect(await screen.findByRole("button", { name: "All time" })).toHaveClass("bg-accent-subtle");
  });

  it("persists granularity and date-range changes made in the UI across a remount", async () => {
    // Two entries a couple of years apart, as in the daily-gating tests below —
    // "Last month" narrows the effective range enough for Daily to be selectable.
    const rows = [graceRow("01/01/2022"), graceRow("06/01/2024")];
    await saveWorkoutRows(rows);

    const { unmount } = renderApp();
    await findRangeView();

    fireEvent.click(screen.getByRole("button", { name: /all time/i }));
    fireEvent.click(await screen.findByRole("button", { name: /last month/i }));
    await chooseGrouping(/^Daily/);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Grouped by day" })).toBeInTheDocument();
    });

    unmount();
    renderApp();

    await findRangeView();
    expect(await screen.findByRole("button", { name: /last month/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grouped by day" })).toBeInTheDocument();
  });
});

describe("App — page footer", () => {
  // The classification note explains views built from classified workouts (Training, and Overview's M/W/G chart);
  // on Body, Insights, Reports and Settings it was noise on every page. There is no footer privacy line: the scope row's
  // "Stored in this browser only" says it on every view.
  it("shows the classification note on Overview and Training only, and no footer elsewhere", async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    renderApp();
    await findDashboard();
    const note = () => screen.queryByText(/^Workouts are classified automatically/);
    expect(note()).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Training" }));
    expect(note()).toBeInTheDocument();
    for (const section of ["Nutrition", "Body", "Insights", "Reports"]) {
      fireEvent.click(screen.getByRole("button", { name: section }));
      await screen.findByRole("heading", { level: 1 });
      expect(note()).not.toBeInTheDocument();
      expect(screen.queryByText(/never left this browser/)).not.toBeInTheDocument();
      expect(screen.getByText("Stored in this browser only")).toBeInTheDocument();
    }
    await openSettings();
    expect(note()).not.toBeInTheDocument();
    expect(screen.queryByText(/never left this browser/)).not.toBeInTheDocument();
  });
});

describe("App — view scope", () => {
  it("shows the date range and grouping on range-driven views, and says so where they don't apply", async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    renderApp();
    await findDashboard();

    // Overview is where things stand now: full history as of today, with the
    // last logged date and no range or grouping control (docs/overview.md).
    expect(screen.getByText(/^Uses your full history, as of today\. Last workout logged /)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^all time/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Grouped by/ })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Training" }));
    expect(screen.getByRole("button", { name: /^all time/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Grouped by month" })).toBeInTheDocument();

    // A domain page carries CrossFit's definition of the skill under its heading.
    fireEvent.click(screen.getByRole("button", { name: "Training" }));
    const domains = await screen.findByRole("group", { name: "Domains" });
    fireEvent.click(within(domains).getByRole("button", { name: "Cardio" }));
    const heading = await screen.findByRole("heading", { level: 1, name: "Cardiovascular/Respiratory Endurance" });
    expect(heading.nextElementSibling).toHaveTextContent(
      "The ability of the body’s systems to gather, process, and deliver oxygen."
    );

    // Progress and the Timeline are computed from the full
    // history as of today (App.tsx), never the selected range.
    fireEvent.click(screen.getByRole("button", { name: "Insights" }));
    expect(await screen.findByText(/^Verdicts use your full history, as of today\. The Training date range doesn.t apply here\.$/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^Grouped by/ })).not.toBeInTheDocument();
    // The Training range's inline trigger reads "all time" mid-sentence. Progress's own "last logged in" filter now offers the same
    // presets in the same words (tests/presets.test.ts), so its "All time" segment is there, and is a different control.
    expect(screen.queryByRole("button", { name: "all time" })).not.toBeInTheDocument();
    expect(screen.getByRole("group", { name: "Show lifts and benchmarks last logged in" })).toBeInTheDocument();
  });
});

describe("App — daily granularity gating", () => {
  // Two entries, a bit over two years apart — enough to make "All time"
  // outgrow MAX_DAILY_SPAN_DAYS without needing the real (and expensive to
  // parse) sample export.
  const rows = [graceRow("01/01/2022"), graceRow("06/01/2024")];

  it("disables Daily at a multi-year all-time range, and enables it once the range narrows", async () => {
    await saveWorkoutRows(rows);
    renderApp();
    await findRangeView();

    const menu = await openGroupingMenu();
    expect(within(menu).getByRole("menuitemradio", { name: /^Daily/ })).toHaveAttribute("aria-disabled", "true");
    // The reason is shown in the menu itself, not left for a hover tooltip.
    expect(within(menu).getByRole("menuitemradio", { name: /^Daily/ })).toHaveTextContent(/ranges under 1 year/i);
    fireEvent.keyDown(menu, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("menu")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /all time/i }));
    fireEvent.click(await screen.findByRole("button", { name: /last month/i }));

    await waitFor(() => expect(screen.getByRole("button", { name: /last month/i })).toBeInTheDocument());
    const narrowed = await openGroupingMenu();
    expect(within(narrowed).getByRole("menuitemradio", { name: /^Daily/ })).not.toHaveAttribute("aria-disabled");
  });

  it("falls back to Weekly when the range widens back out from under an active Daily view", async () => {
    await saveWorkoutRows(rows);
    renderApp();
    await findRangeView();

    // Narrow first so Daily is selectable, then select it.
    fireEvent.click(screen.getByRole("button", { name: /all time/i }));
    fireEvent.click(await screen.findByRole("button", { name: /last month/i }));
    await chooseGrouping(/^Daily/);
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Grouped by day" })).toBeInTheDocument();
    });

    // Widen back out to all time.
    fireEvent.click(screen.getByRole("button", { name: /last month/i }));
    fireEvent.click(await screen.findByRole("button", { name: /all time/i }));

    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Grouped by week" })).toBeInTheDocument();
    });
  });
});

describe("App — stale workout log nudge", () => {
  it("names the last workout on Insights, where nothing above it does, but not on Overview", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    await saveWorkoutMeta({ uploadedAt: new Date(Date.now() - 45 * 86_400_000).toISOString() });
    renderApp();
    await findDashboard();
    expect(screen.getByRole("complementary", { name: /out of date/i }).textContent).not.toMatch(/last workout logged/i);
    fireEvent.click(screen.getByRole("button", { name: "Insights" }));
    expect(screen.getByRole("complementary", { name: /out of date/i }).textContent).toMatch(/last workout logged/i);
  });

  it("says what a replacement added once it has loaded", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    await saveWorkoutMeta({ uploadedAt: new Date(Date.now() - 45 * 86_400_000).toISOString() });
    renderApp();
    await findDashboard();
    const input = document.querySelector('aside input[type="file"]');
    if (!input) throw new Error("expected the nudge's file input");
    const file = new File([loadSampleCsvText()], "export.csv", { type: "text/csv" });
    fireEvent.change(input, { target: { files: [file] } });
    await screen.findByText(/new workouts since your last upload/i, undefined, { timeout: 3000 });
  }, 15000);

  const staleLine = () => screen.queryByRole("complementary", { name: "Workout log may be out of date" });

  it("shows on Overview for an old upload and not for a fresh one", async () => {
    const rows = (await loadSampleRows()).slice(0, 5);
    await saveWorkoutRows(rows);
    await saveWorkoutMeta({ uploadedAt: new Date(Date.now() - 45 * 86_400_000).toISOString() });
    const first = renderApp();
    await findDashboard();
    expect(staleLine()).not.toBeNull();
    first.unmount();

    await saveWorkoutMeta({ uploadedAt: new Date().toISOString() });
    renderApp();
    await findDashboard();
    expect(staleLine()).toBeNull();
  });

  it("falls back to the last workout for a cache with no upload date", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    renderApp();
    await findDashboard();
    expect(staleLine()).not.toBeNull();
  });

  it("'Remind me later' hides it and persists the snooze", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    await saveWorkoutMeta({ uploadedAt: new Date(Date.now() - 45 * 86_400_000).toISOString() });
    renderApp();
    await findDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Remind me later" }));
    expect(staleLine()).toBeNull();
    await waitFor(async () => expect((await loadWorkoutMeta())?.staleSnoozedUntil).toBeTruthy());
  });

  it("does not show on a Training view, where the date range applies", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    renderApp();
    await findRangeView();
    expect(staleLine()).toBeNull();
  });
});

describe("App — stale nudges are for the athlete role", () => {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
  const workoutLine = () => screen.queryByRole("complementary", { name: "Workout log may be out of date" });
  const bodyLine = () => screen.queryByRole("complementary", { name: "InBody file may be out of date" });
  afterEach(() => localStorage.removeItem("swift.audience"));

  async function seed(bodyDays: number | null, workoutDays = 45) {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    await saveWorkoutMeta({ uploadedAt: daysAgo(workoutDays) });
    await saveBodyCompRows(await loadSampleInBodyRows());
    if (bodyDays !== null) await saveBodyCompMeta({ uploadedAt: daysAgo(bodyDays) });
  }

  it("does not show the workout line to a coach, and does to an athlete", async () => {
    await seed(null);
    localStorage.setItem("swift.audience", "coach");
    const coach = renderApp();
    await findDashboard();
    expect(workoutLine()).toBeNull();
    coach.unmount();
    localStorage.setItem("swift.audience", "athlete");
    renderApp();
    await findDashboard();
    expect(workoutLine()).not.toBeNull();
  });

  it("shows the InBody line on Body composition only, once the upload is 90 days old", async () => {
    await seed(95, 1);
    renderApp();
    await findDashboard();
    expect(bodyLine()).toBeNull(); // not on Overview
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    expect(bodyLine()).not.toBeNull();
    expect(bodyLine()).toHaveTextContent(/InBody file uploaded 95 days ago/);
  });

  it("stays quiet for a younger InBody upload, a cache with no upload date, and a coach", async () => {
    await seed(60, 1);
    const young = renderApp();
    await findDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    expect(bodyLine()).toBeNull();
    young.unmount();
    await idbClearAll();

    await seed(null, 1);
    const old = renderApp();
    await findDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    expect(bodyLine()).toBeNull();
    old.unmount();
    await idbClearAll();

    await seed(200, 1);
    localStorage.setItem("swift.audience", "coach");
    renderApp();
    await findDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    expect(bodyLine()).toBeNull();
  });

  it("'Remind me later' hides the InBody line for 30 days and persists it, leaving the workout log's alone", async () => {
    await seed(120, 1);
    renderApp();
    await findDashboard();
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    fireEvent.click(within(bodyLine()!).getByRole("button", { name: "Remind me later" }));
    expect(bodyLine()).toBeNull();
    await waitFor(async () => {
      const until = (await loadBodyCompMeta())?.staleSnoozedUntil;
      expect(until).toBeTruthy();
      const days = (Date.parse(until!) - Date.now()) / 86_400_000;
      expect(days).toBeGreaterThan(29);
      expect(days).toBeLessThanOrEqual(30);
    });
    expect((await loadWorkoutMeta())?.staleSnoozedUntil).toBeUndefined();
  });
});

describe("App — keyboard entry", () => {
  it("starts at a skip link to the page, and keeps the view panels out of the tab order", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    renderApp();
    await findDashboard();
    const skip = screen.getByRole("link", { name: "Skip to content" });
    expect(skip).toHaveAttribute("href", "#content");
    const main = document.getElementById("content") as HTMLElement;
    expect(main.tagName).toBe("MAIN");
    expect(main).toHaveAttribute("tabindex", "-1");
    // The skip link comes before every other focusable control on the page.
    const focusable = [...document.querySelectorAll<HTMLElement>("a[href], button:not([disabled]), [tabindex]:not([tabindex='-1'])")];
    expect(focusable[0]).toBe(skip);
    // Radix makes a tab panel a focus stop; here it was an invisible one between the header and the page.
    for (const panel of document.querySelectorAll('[data-slot="tabs-content"]')) expect(panel).toHaveAttribute("tabindex", "-1");
  });

  it("names every view panel by the page heading, never by a tab trigger that does not exist", async () => {
    await saveWorkoutRows([graceRow("01/05/2020")]);
    renderApp();
    await findDashboard();
    const check = () => {
      const panels = document.querySelectorAll('[role="tabpanel"]');
      expect(panels.length).toBeGreaterThan(0);
      for (const panel of panels) {
        const id = panel.getAttribute("aria-labelledby");
        expect(id).toBe("view-title");
        expect(document.getElementById(id!)?.tagName).toBe("H1");
      }
    };
    check(); // Overview
    fireEvent.click(screen.getByRole("button", { name: "Body" }));
    check();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    check();
    expect(screen.getByRole("tabpanel", { name: "Settings" })).toBeInTheDocument();
  });
});
