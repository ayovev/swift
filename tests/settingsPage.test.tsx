import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SettingsPage } from "@/components/dashboard/SettingsPage";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import type { DataSource } from "@/App";

afterEach(() => {
  localStorage.removeItem("swift.theme");
});

function renderSheet(source: DataSource, onReset = vi.fn()) {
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
        onReset={onReset}
        onBack={vi.fn()}
        backLabel="Overview"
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
    expect(names()).toEqual(["Your data", "Backup", "Other devices", "Appearance", "Role", "Start over"]);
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
});
