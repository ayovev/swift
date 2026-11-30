import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import App from "@/App";
import { ThemeProvider } from "@/components/theme/ThemeProvider";
import { capture } from "@/lib/posthog";
import { idbClearAll } from "@/lib/storage/idbStore";
import { saveWorkoutRows } from "@/lib/storage/workoutStorage";
import { loadSampleCsvText, loadSampleRows } from "./fixtures/sampleRows";

/**
 * Which way into sample mode the analytics event names (lib/demoLink.ts): the landing button says "button", the demo link says
 * "link", and a demo link ignored over a stored log sends no sample event at all. Only `capture` is replaced; App runs for real.
 */
vi.mock("@/lib/posthog", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/posthog")>()),
  capture: vi.fn(),
}));

const sampleEvents = () =>
  vi.mocked(capture).mock.calls.map((c) => c[0]).filter((e) => e.name === "sample_data_used");

beforeAll(async () => {
  await import("@/components/dashboard/Dashboard");
}, 60_000);

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.mocked(capture).mockClear();
  window.history.replaceState(null, "", "/");
  await idbClearAll();
});

function renderApp() {
  return render(
    <ThemeProvider>
      <App />
    </ThemeProvider>
  );
}

function stubSampleFetch() {
  const csvText = loadSampleCsvText();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok: true, text: async () => csvText }))
  );
}

describe("sample mode's analytics event", () => {
  it("says link when the demo link opened it", { timeout: 15000 }, async () => {
    stubSampleFetch();
    window.history.replaceState(null, "", "/?demo");
    renderApp();
    await waitFor(() => expect(sampleEvents()).toEqual([{ name: "sample_data_used", props: { via: "link" } }]));
  });

  it("says button when the landing page's button opened it", { timeout: 15000 }, async () => {
    stubSampleFetch();
    renderApp();
    const button = await screen.findByRole("button", { name: /sample data/i });
    await waitFor(() => expect(button).toBeEnabled());
    fireEvent.click(button);
    await waitFor(() => expect(sampleEvents()).toEqual([{ name: "sample_data_used", props: { via: "button" } }]));
  });

  it("sends nothing about the sample when the link is ignored over a stored log", async () => {
    await saveWorkoutRows((await loadSampleRows()).slice(0, 5));
    window.history.replaceState(null, "", "/?demo");
    renderApp();
    await screen.findByRole("button", { name: "Settings" }, { timeout: 3000 });
    expect(sampleEvents()).toEqual([]);
  });
});
