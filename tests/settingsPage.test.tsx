import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsButton, SettingsPage } from "@/components/dashboard/SettingsPage";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import type { ComponentProps } from "react";
import type { DataSource } from "@/App";
import type { WeighIn } from "@/types/weighIn";
import type { TimelineEntry } from "@/types/timeline";
import { scanRow } from "./fixtures/rows";
import { resetAnalyticsMemory } from "@/lib/analyticsPreference";

afterEach(() => {
  localStorage.removeItem("swift.theme");
  localStorage.removeItem("swift.analytics");
  resetAnalyticsMemory();
  vi.unstubAllGlobals();
  Object.defineProperty(navigator, "doNotTrack", { value: null, configurable: true });
});

const weighIns: WeighIn[] = [
  { date: "2026-11-01", weightLb: 190, source: "manual" },
  { date: "2026-11-21", weightLb: 188, source: "manual" },
];
const entry: TimelineEntry = { id: "e1", initiation: "changed", area: "training", startDate: "2026-09-01", endDate: null };

function renderSheet(source: DataSource, onReset = vi.fn(), extra: Partial<ComponentProps<typeof SettingsPage>> = {}) {
  render(
    <ThemeProvider>
      <SettingsPage
        source={source}
        workoutRows={[]}
        onWorkoutFile={vi.fn()}
        bodyComp={{ status: "idle" }}
        onBodyCompFile={vi.fn()}
        timeline={[]}
        weighIns={[]}
        syncOutgoing={[]}
        onSyncedWorkoutData={vi.fn()}
        onSyncedBodyCompData={vi.fn()}
        onSyncedTimeline={vi.fn()}
        onSyncedWeighIns={vi.fn()}
        nutrition={{ status: "idle" }}
        onNutritionFile={vi.fn()}
        onSyncedNutrition={vi.fn()}
        nutritionUploadedAt={null}
        nutritionSource={null}
        onReset={onReset}
        onRemoveDataset={vi.fn()}
        uploadedAt={null}
        bodyCompUploadedAt={null}
        onBack={vi.fn()}
        backLabel="Overview"
        {...extra}
      />
    </ThemeProvider>
  );
  return onReset;
}

describe("SettingsPage", () => {
  it("shows the stored role and switches it only after a confirmation", async () => {
    localStorage.setItem("swift.audience", "coach");
    renderSheet("upload");
    const section = await screen.findByRole("region", { name: "Role" });
    expect(section).toHaveTextContent("Coach");
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    await screen.findByRole("alertdialog", { name: "Switch to athlete?" });
    expect(localStorage.getItem("swift.audience")).toBe("coach");
    fireEvent.click(screen.getByRole("button", { name: "Switch to athlete" }));
    expect(localStorage.getItem("swift.audience")).toBe("athlete");
    expect(section).toHaveTextContent("Athlete");
  });

  it("says what the role changes beyond the upload page's wording, before and in the switch", async () => {
    localStorage.setItem("swift.audience", "athlete");
    renderSheet("upload");
    const section = await screen.findByRole("region", { name: "Role" });
    expect(section).toHaveTextContent("As an athlete you also get a reminder when a file gets old.");
    fireEvent.click(screen.getByRole("button", { name: "Change" }));
    const dialog = await screen.findByRole("alertdialog", { name: "Switch to coach?" });
    expect(dialog).toHaveTextContent("Settings gains Branding for reports, and reminders about old files stop.");
    fireEvent.click(screen.getByRole("button", { name: "Switch to coach" }));
    expect(section).toHaveTextContent("As a coach you also get Branding for reports.");
  });

  it("leaves the role alone when the change is canceled", async () => {
    localStorage.setItem("swift.audience", "athlete");
    renderSheet("upload");
    fireEvent.click(await screen.findByRole("button", { name: "Change" }));
    fireEvent.click(await screen.findByRole("button", { name: "Cancel" }));
    expect(localStorage.getItem("swift.audience")).toBe("athlete");
  });

  it("groups data, devices, appearance and start over on one page", async () => {
    renderSheet("upload");
    for (const name of ["Your data", "Backup", "Other devices", "Appearance", "Start over"]) {
      expect(screen.getByRole("region", { name })).toBeInTheDocument();
    }
    expect(screen.getByRole("button", { name: "Replace file, workout log" })).toBeInTheDocument();
    // No InBody data loaded yet, so the same slot offers to add one.
    expect(screen.getByRole("button", { name: "Add file, InBody" })).toBeInTheDocument();
  });

  it("offers backup download and restore, and disables download on sample data", async () => {
    renderSheet("upload");
    expect(await screen.findByRole("button", { name: "Download" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Restore from backup" })).toBeEnabled();
    cleanup();
    renderSheet("sample");
    expect(await screen.findByRole("button", { name: "Download" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Restore from backup" })).toBeEnabled();
    expect(screen.getByText(/sample data can't be backed up/i)).toBeInTheDocument();
  });

  it("offers sync on uploaded data", async () => {
    renderSheet("upload");
    expect(await screen.findByRole("button", { name: /send to a device/i })).toBeEnabled();
    expect(screen.getByRole("button", { name: /receive from a device/i })).toBeEnabled();
  });

  it("shows sync disabled, with the reason, on sample data", async () => {
    renderSheet("sample");
    expect(await screen.findByRole("button", { name: /send to a device/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /receive from a device/i })).toBeDisabled();
    expect(screen.getByText(/available once you've uploaded your own log/i)).toBeInTheDocument();
  });

  it("changes accent and mode from the Appearance section", async () => {
    renderSheet("upload");
    fireEvent.click(await screen.findByRole("radio", { name: "Dark" }));
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
    fireEvent.click(screen.getByRole("radio", { name: "Amber" }));
    expect(screen.getByRole("radio", { name: "Amber" })).toHaveAttribute("aria-checked", "true");
    expect(localStorage.getItem("swift.theme")).toContain("amber");
  });

  it("resets sample data immediately, with no confirmation", async () => {
    const onReset = renderSheet("sample");
    fireEvent.click(await screen.findByRole("button", { name: /start over/i }));
    expect(onReset).toHaveBeenCalledOnce();
    expect(screen.queryByText(/this can't be undone/i)).not.toBeInTheDocument();
  });

  it("lists its sections in a rail, with Branding only for a coach", async () => {
    localStorage.setItem("swift.audience", "athlete");
    renderSheet("upload");
    const rail = await screen.findByRole("navigation", { name: "Settings sections" });
    const names = () => within(rail).getAllByRole("link").map((b) => b.textContent);
    expect(names()).toEqual(["Your data", "Backup", "Other devices", "Privacy", "Appearance", "Role", "Start over"]);
    expect(within(rail).getByRole("link", { name: "Your data" })).toHaveAttribute("aria-current", "location");
    cleanup();
    localStorage.setItem("swift.audience", "coach");
    renderSheet("upload");
    expect(
      within(await screen.findByRole("navigation", { name: "Settings sections" })).getByRole("link", { name: "Branding" })
    ).toBeInTheDocument();
  });

  it("marks the section a rail link was clicked on", async () => {
    renderSheet("upload");
    const rail = await screen.findByRole("navigation", { name: "Settings sections" });
    fireEvent.click(within(rail).getByRole("link", { name: "Backup" }));
    expect(within(rail).getByRole("link", { name: "Backup" })).toHaveAttribute("aria-current", "location");
    expect(within(rail).getByRole("link", { name: "Your data" })).not.toHaveAttribute("aria-current");
  });

  it("forgets a backup passphrase when the page is left", async () => {
    renderSheet("upload");
    fireEvent.click(await screen.findByRole("checkbox", { name: /protect with a passphrase/i }));
    fireEvent.change(screen.getByLabelText("Passphrase"), { target: { value: "correct horse battery staple" } });
    expect(screen.getByLabelText("Passphrase")).toHaveValue("correct horse battery staple");
    cleanup();
    renderSheet("upload");
    // Back on the page: protection is off again and nothing was kept.
    expect(await screen.findByRole("checkbox", { name: /protect with a passphrase/i })).not.toBeChecked();
    expect(screen.queryByLabelText("Passphrase")).toBeNull();
  });

  describe("Your data", () => {
    it("shows counts and dates, and offers Remove for everything but the workout log", async () => {
      renderSheet("upload", vi.fn(), {
        uploadedAt: "2026-11-06T12:00:00.000Z",
        bodyCompUploadedAt: "2026-11-29T12:00:00.000Z",
        bodyComp: { status: "ready", rows: [scanRow("2026-10-30"), scanRow("2026-11-05")] },
        weighIns,
        timeline: [entry],
      });
      const data = await screen.findByRole("region", { name: "Your data" });
      expect(data).toHaveTextContent("added Nov 6, 2026");
      expect(data).toHaveTextContent("InBody · 2 scans · last Nov 5, 2026 · added Nov 29, 2026");
      expect(data).toHaveTextContent("2 entries · last Nov 21, 2026");
      expect(data).toHaveTextContent("1 entry");
      expect(within(data).getByRole("button", { name: "Remove, body composition" })).toBeInTheDocument();
      expect(within(data).getByRole("button", { name: "Remove, weigh-ins" })).toBeInTheDocument();
      expect(within(data).getByRole("button", { name: "Remove, timeline entries" })).toBeInTheDocument();
      expect(within(data).queryByRole("button", { name: /remove, workout log/i })).toBeNull();
    });

    it("shows when a file was added to an athlete only, since only an athlete gets the nudge", async () => {
      const props: Partial<ComponentProps<typeof SettingsPage>> = {
        uploadedAt: "2026-11-06T12:00:00.000Z",
        bodyCompUploadedAt: "2026-11-29T12:00:00.000Z",
        bodyComp: { status: "ready", rows: [scanRow("2026-11-05")] },
      };
      localStorage.setItem("swift.audience", "coach");
      renderSheet("upload", vi.fn(), props);
      const coach = await screen.findByRole("region", { name: "Your data" });
      expect(coach).not.toHaveTextContent(/added/);
      // The scan date, which a coach does want, stays.
      expect(coach).toHaveTextContent("InBody · 1 scans · last Nov 5, 2026");
      cleanup();
      localStorage.setItem("swift.audience", "athlete");
      renderSheet("upload", vi.fn(), props);
      expect(await screen.findByRole("region", { name: "Your data" })).toHaveTextContent("added Nov 29, 2026");
    });

    it("omits the added date for a cache saved before it was recorded", async () => {
      renderSheet("upload", vi.fn(), { bodyComp: { status: "ready", rows: [scanRow("2026-11-05")] } });
      expect(await screen.findByRole("region", { name: "Your data" })).not.toHaveTextContent(/added/);
    });

    it("offers no Remove for a dataset that is empty, or on sample data", async () => {
      renderSheet("upload");
      const data = await screen.findByRole("region", { name: "Your data" });
      expect(within(data).queryByRole("button", { name: /^remove/i })).toBeNull();
      expect(data).toHaveTextContent("No weigh-ins yet");
      cleanup();
      renderSheet("sample", vi.fn(), { bodyComp: { status: "ready", rows: [scanRow("2026-11-05")] }, weighIns, timeline: [entry] });
      const sample = await screen.findByRole("region", { name: "Your data" });
      expect(within(sample).queryByRole("button", { name: /^remove/i })).toBeNull();
    });

    it("removes a dataset only after a confirmation that names what stays", async () => {
      const onRemoveDataset = vi.fn();
      renderSheet("upload", vi.fn(), { weighIns, onRemoveDataset });
      fireEvent.click(await screen.findByRole("button", { name: "Remove, weigh-ins" }));
      const dialog = await screen.findByRole("alertdialog", { name: "Remove weigh-ins?" });
      expect(dialog).toHaveTextContent("deletes your 2 weigh-ins");
      expect(dialog).toHaveTextContent("workout log, InBody scans, timeline entries and nutrition log stay");
      expect(dialog).toHaveTextContent("A backup you saved earlier is not changed");
      fireEvent.click(within(dialog).getByRole("button", { name: "Cancel" }));
      expect(onRemoveDataset).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole("button", { name: "Remove, weigh-ins" }));
      fireEvent.click(await screen.findByRole("button", { name: "Remove weigh-ins" }));
      expect(onRemoveDataset).toHaveBeenCalledExactlyOnceWith("weighIns");
    });
  });

  describe("Browser storage", () => {
    function stubStorage(persisted: boolean, persist: () => Promise<boolean>) {
      let granted = persisted;
      vi.stubGlobal("navigator", {
        ...navigator,
        storage: {
          persisted: () => Promise.resolve(granted),
          persist: () => persist().then((ok) => ((granted = ok), ok)),
        },
      });
    }

    it("says so when the data is protected, and offers nothing", async () => {
      stubStorage(true, () => Promise.resolve(true));
      renderSheet("upload");
      expect(await screen.findByText("Protected from automatic clearing")).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Request" })).toBeNull();
    });

    it("warns when it is not, and a granted request flips it", async () => {
      stubStorage(false, () => Promise.resolve(true));
      renderSheet("upload");
      expect(await screen.findByText(/Not protected\./)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Request" }));
      expect(await screen.findByText("Protected from automatic clearing")).toBeInTheDocument();
    });

    it("reports a refusal in plain words", async () => {
      stubStorage(false, () => Promise.resolve(false));
      renderSheet("upload");
      fireEvent.click(await screen.findByRole("button", { name: "Request" }));
      expect(await screen.findByRole("status")).toHaveTextContent("The browser didn't allow it.");
    });

    it("is absent on sample data, which stores nothing", async () => {
      stubStorage(false, () => Promise.resolve(true));
      renderSheet("sample");
      await screen.findByRole("region", { name: "Your data" });
      expect(screen.queryByText("Browser storage")).toBeNull();
    });
  });

  describe("Privacy", () => {
    it("is on by default and lists what can be sent", async () => {
      renderSheet("upload");
      const privacy = await screen.findByRole("region", { name: "Privacy" });
      expect(within(privacy).getByRole("switch", { name: "Usage statistics" })).toBeChecked();
      expect(privacy).toHaveTextContent("Everything Swift can send");
      expect(privacy).toHaveTextContent(/never sends your workouts, movement names, notes, file names or exact row counts/i);
    });

    it("turns off and on, stores the choice, and says what each state means", async () => {
      renderSheet("upload");
      const sw = await screen.findByRole("switch", { name: "Usage statistics" });
      fireEvent.click(sw);
      expect(sw).not.toBeChecked();
      expect(localStorage.getItem("swift.analytics")).toBe("off");
      expect(screen.getByText("Swift sends nothing from this browser.")).toBeInTheDocument();
      fireEvent.click(sw);
      expect(sw).toBeChecked();
      expect(localStorage.getItem("swift.analytics")).toBe("on");
    });

    it("starts off, and says why, when the browser asks not to be tracked", async () => {
      Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true });
      renderSheet("upload");
      const sw = await screen.findByRole("switch", { name: "Usage statistics" });
      expect(sw).not.toBeChecked();
      expect(screen.getByText("Off · Do Not Track is on in this browser")).toBeInTheDocument();
      // An explicit choice outranks the signal.
      fireEvent.click(sw);
      expect(sw).toBeChecked();
      expect(localStorage.getItem("swift.analytics")).toBe("on");
    });
  });
});

describe("SettingsButton", () => {
  // Icon-only on a phone, the sliders glyph read as "filters" beside the scope controls, so the word shows at every width.
  it("shows its word at every width, not only from sm", () => {
    render(<SettingsButton active={false} onOpen={vi.fn()} />);
    const word = within(screen.getByRole("button", { name: "Settings" })).getByText("Settings");
    expect(word.className).not.toMatch(/\bhidden\b/);
  });
});

describe("SettingsPage: build source", () => {
  it("says this copy records no commit, and links to the code, outside a Vercel build", async () => {
    renderSheet("upload");
    const privacy = await screen.findByRole("region", { name: "Privacy" });
    expect(privacy).toHaveTextContent("This copy doesn't record which commit it was built from.");
    expect(within(privacy).getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/ayovev/swift");
  });
});
