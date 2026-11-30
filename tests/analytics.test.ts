import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import posthog from "posthog-js";
import { loadSampleCsvText } from "./fixtures/sampleRows";
import { resetAnalyticsMemory, setAnalyticsChoice } from "@/lib/analyticsPreference";

vi.mock("posthog-js", () => ({
  default: { init: vi.fn(), capture: vi.fn(), identify: vi.fn(), reset: vi.fn() },
}));

const mocked = vi.mocked(posthog);

/** Re-import with a given env so initAnalytics() sees the right key. */
async function loadAnalytics(key: string) {
  vi.resetModules();
  vi.stubEnv("VITE_PUBLIC_POSTHOG_KEY", key);
  return import("@/lib/posthog");
}

/** PostHog is a separate chunk fetched after the first paint, so `init` runs a moment after initAnalytics(). */
async function started(init: () => void) {
  init();
  await vi.waitFor(() => expect(mocked.init).toHaveBeenCalledOnce());
}

beforeEach(() => {
  vi.clearAllMocks();
});

afterEach(() => {
  vi.unstubAllEnvs();
  localStorage.removeItem("swift.analytics");
  resetAnalyticsMemory();
  Object.defineProperty(navigator, "doNotTrack", { value: null, configurable: true });
});

describe("analytics — disabled without a key (the shipped default)", () => {
  it("never initializes PostHog when the key is empty", async () => {
    const { initAnalytics } = await loadAnalytics("");
    initAnalytics();
    expect(mocked.init).not.toHaveBeenCalled();
  });

  it("makes every capture a no-op, so the app runs normally", async () => {
    const { initAnalytics, capture } = await loadAnalytics("");
    initAnalytics();
    capture({ name: "app_opened" });
    capture({ name: "sample_data_used", props: { via: "button" } });
    expect(mocked.capture).not.toHaveBeenCalled();
  });
});

describe("analytics — privacy-preserving configuration", () => {
  it("disables person profiles, session recording and autocapture", async () => {
    const { initAnalytics } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    expect(mocked.init).toHaveBeenCalledOnce();
    const [key, config] = mocked.init.mock.calls[0]!;
    expect(key).toBe("phc_test");
    // Session recording would capture the athlete's workouts on screen, and
    // autocapture would send the text of whatever they clicked.
    expect(config).toMatchObject({
      person_profiles: "never",
      disable_session_recording: true,
      autocapture: false,
      capture_pageview: false,
      // Remote config could otherwise switch these on and read screen or error text.
      capture_dead_clicks: false,
      capture_heatmaps: false,
      capture_exceptions: false,
      capture_performance: false,
      disable_surveys: true,
      disable_conversations: true,
      disable_web_experiments: true,
      advanced_disable_flags: true,
      api_host: "https://us.i.posthog.com",
    });
  });

  it("never identifies anyone — v1 has no accounts to identify", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "app_opened" });
    capture({ name: "upload_attempted" });
    expect(mocked.identify).not.toHaveBeenCalled();
  });
});

describe("analytics — event payloads carry no workout content", () => {
  it("sends the key lifecycle events named in the acceptance criteria", async () => {
    const { initAnalytics, capture, bucketRowCount, bucketDuration } =
      await loadAnalytics("phc_test");
    await started(initAnalytics);

    capture({ name: "app_opened" });
    capture({ name: "upload_attempted" });
    capture({
      name: "upload_succeeded",
      props: { rows: bucketRowCount(1209), duration_bucket: bucketDuration(50) },
    });
    capture({ name: "upload_failed", props: { reason: "missing_columns" } });
    capture({ name: "sample_data_used", props: { via: "button" } });

    expect(mocked.capture.mock.calls.map((c) => c[0])).toEqual([
      "app_opened",
      "upload_attempted",
      "upload_succeeded",
      "upload_failed",
      "sample_data_used",
    ]);
  });

  it("says only how sample mode was opened: one of two fixed words", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "sample_data_used", props: { via: "link" } });
    capture({ name: "sample_data_used", props: { via: "button" } });
    expect(mocked.capture.mock.calls.map((c) => c[1])).toEqual([{ via: "link" }, { via: "button" }]);
  });

  it("buckets row counts instead of sending an exact, fingerprintable total", async () => {
    const { bucketRowCount } = await loadAnalytics("phc_test");
    expect(bucketRowCount(42)).toBe("under_100");
    expect(bucketRowCount(1209)).toBe("500_1500");
    expect(bucketRowCount(99999)).toBe("over_1500");
    // The real sample has 1,209 rows; the event must not say so.
    expect(JSON.stringify(bucketRowCount(1209))).not.toContain("1209");
  });

  it("sends only a closed-vocabulary failure reason, never file content", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "upload_failed", props: { reason: "malformed" } });
    const [, props] = mocked.capture.mock.calls[0]!;
    expect(props).toEqual({ reason: "malformed" });
  });

  it("leaks no workout text through any event payload", async () => {
    const { initAnalytics, capture, bucketRowCount, bucketDuration } =
      await loadAnalytics("phc_test");
    await started(initAnalytics);

    capture({ name: "app_opened" });
    capture({
      name: "upload_succeeded",
      props: { rows: bucketRowCount(1209), duration_bucket: bucketDuration(2200) },
    });
    capture({ name: "tab_viewed", props: { tab: "Strength", source: "upload" } });
    capture({ name: "theme_changed", props: { mode: "dark", accent: "amber" } });
    capture({ name: "date_range_changed", props: { preset: "last_3_months" } });
    capture({ name: "granularity_changed", props: { granularity: "weekly" } });

    // Cross-check every payload against real content from the sample export:
    // workout titles, descriptions and athlete notes must appear nowhere.
    const sent = JSON.stringify(mocked.capture.mock.calls).toLowerCase();
    const sample = loadSampleCsvText();
    const titles = sample
      .split("\n")
      .slice(1, 400)
      .map((line) => line.split(",")[1]?.replace(/"/g, "").trim())
      .filter((t): t is string => !!t && t.length > 4);

    for (const title of new Set(titles)) {
      expect(sent, `workout title "${title}" leaked into an event`).not.toContain(
        title.toLowerCase()
      );
    }
    for (const forbidden of ["thruster", "snatch", "deadlift", "burpee", "murph", "tamra", ".csv"]) {
      expect(sent, `"${forbidden}" leaked into an event`).not.toContain(forbidden);
    }
  });
});

describe("analytics — backup", () => {
  it("reports export and import as bare interaction names, nothing about the file", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "interaction_used", props: { interaction: "backup_exported" } });
    capture({ name: "interaction_used", props: { interaction: "backup_imported" } });
    const calls = mocked.capture.mock.calls;
    expect(calls.map((c) => c[1])).toEqual([{ interaction: "backup_exported" }, { interaction: "backup_imported" }]);
    // No filename, no counts: the name is the whole payload.
    expect(JSON.stringify(calls)).not.toMatch(/swift-backup|\.json|\d{4}-\d{2}-\d{2}/);
  });
});

describe("analytics — reports", () => {
  it("reports only which report was generated and for whom", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "report_generated", props: { report_kind: "progress", audience: "coach" } });
    const calls = mocked.capture.mock.calls;
    expect(calls).toEqual([["report_generated", { report_kind: "progress", audience: "coach" }]]);
    // No period, section list, note, date or count: the kind and the audience are the whole payload.
    expect(JSON.stringify(calls)).not.toMatch(/\d{4}-\d{2}-\d{2}|note|since/i);
  });
});

describe("analytics — PostHog loads after the first paint", () => {
  it("does not touch PostHog synchronously, and holds events until it is up", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    initAnalytics();
    capture({ name: "app_opened" });
    capture({ name: "sample_data_used", props: { via: "button" } });
    // Nothing has been sent and nothing initialized yet: the library is still a pending chunk.
    expect(mocked.init).not.toHaveBeenCalled();
    expect(mocked.capture).not.toHaveBeenCalled();

    await vi.waitFor(() => expect(mocked.capture).toHaveBeenCalledTimes(2));
    // Initialized before anything is sent, and in the order they happened.
    expect(mocked.init.mock.invocationCallOrder[0]!).toBeLessThan(mocked.capture.mock.invocationCallOrder[0]!);
    expect(mocked.capture.mock.calls.map((c) => c[0])).toEqual(["app_opened", "sample_data_used"]);
  });

  it("keeps the time a held event happened, and sends nothing but the event itself", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    initAnalytics();
    capture({ name: "granularity_changed", props: { granularity: "weekly" } });
    await vi.waitFor(() => expect(mocked.capture).toHaveBeenCalledOnce());
    const [name, props, options] = mocked.capture.mock.calls[0]!;
    expect(name).toBe("granularity_changed");
    expect(props).toEqual({ granularity: "weekly" });
    expect(Object.keys(options as object)).toEqual(["timestamp"]);
    expect((options as { timestamp: Date }).timestamp).toBeInstanceOf(Date);
  });

  it("sends later events straight away, with no extra options", async () => {
    const { initAnalytics, capture } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "upload_attempted" });
    expect(mocked.capture).toHaveBeenCalledWith("upload_attempted", undefined);
  });
});

describe("analytics — the athlete can turn it off", () => {
  it("never loads PostHog when off by choice or by the browser's privacy signal", async () => {
    setAnalyticsChoice("off");
    const off = await loadAnalytics("phc_test");
    off.initAnalytics();
    await new Promise((r) => setTimeout(r, 400));
    expect(mocked.init).not.toHaveBeenCalled();
    off.capture({ name: "app_opened" });
    expect(mocked.capture).not.toHaveBeenCalled();

    resetAnalyticsMemory();
    localStorage.removeItem("swift.analytics");
    Object.defineProperty(navigator, "doNotTrack", { value: "1", configurable: true });
    const dnt = await loadAnalytics("phc_test");
    dnt.initAnalytics();
    await new Promise((r) => setTimeout(r, 400));
    expect(mocked.init).not.toHaveBeenCalled();
  });

  it("stops sending at the next event once switched off, and forgets the browser's id", async () => {
    const { initAnalytics, capture, applyAnalyticsPreference } = await loadAnalytics("phc_test");
    await started(initAnalytics);
    capture({ name: "app_opened" });
    expect(mocked.capture).toHaveBeenCalledTimes(1);
    setAnalyticsChoice("off");
    applyAnalyticsPreference();
    expect(mocked.reset).toHaveBeenCalledOnce();
    capture({ name: "sample_data_used", props: { via: "button" } });
    expect(mocked.capture).toHaveBeenCalledTimes(1);
  });

  it("starts PostHog when switched on after the page loaded with it off", async () => {
    setAnalyticsChoice("off");
    const { initAnalytics, applyAnalyticsPreference, capture } = await loadAnalytics("phc_test");
    initAnalytics();
    setAnalyticsChoice("on");
    applyAnalyticsPreference();
    await vi.waitFor(() => expect(mocked.init).toHaveBeenCalledOnce());
    capture({ name: "app_opened" });
    expect(mocked.capture).toHaveBeenCalledWith("app_opened", undefined);
  });

  it("drops events held for a PostHog that was still loading when it was switched off", async () => {
    const { initAnalytics, capture, applyAnalyticsPreference } = await loadAnalytics("phc_test");
    initAnalytics();
    capture({ name: "app_opened" });
    setAnalyticsChoice("off");
    applyAnalyticsPreference();
    await vi.waitFor(() => expect(mocked.init).toHaveBeenCalledOnce());
    expect(mocked.capture).not.toHaveBeenCalled();
  });
});
