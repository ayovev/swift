import { describe, expect, it } from "vitest";
import { bodyCompStaleness, logStaleness } from "@/lib/analytics/staleness";
import { staleBodyCompSentence, staleLogSentence } from "@/components/dashboard/StaleLogNudge";
import { STALE_BODY_COMP_DAYS, STALE_BODY_COMP_SNOOZE_DAYS, STALE_LOG_DAYS, STALE_LOG_SNOOZE_DAYS } from "@/lib/analytics/insightConfig";

const TODAY = "2026-11-10";
const NOW = "2026-11-10T12:00:00.000Z";
const base = { uploadedAt: null, snoozedUntil: null, lastWorkoutOn: "2026-10-01", today: TODAY, now: NOW };

describe("logStaleness", () => {
  it("is stale once the upload is STALE_LOG_DAYS old, measured from the upload", () => {
    const r = logStaleness({ ...base, uploadedAt: "2026-10-11T09:00:00" });
    expect(r).toMatchObject({ basis: "upload", days: STALE_LOG_DAYS, uploadedOn: "2026-10-11" });
  });

  it("is not stale one day short of the threshold", () => {
    expect(logStaleness({ ...base, uploadedAt: "2026-10-12T09:00:00" })).toBeNull();
  });

  it("ignores an old last workout when the upload is fresh (a layoff is not a stale file)", () => {
    expect(logStaleness({ ...base, uploadedAt: "2026-11-09T09:00:00", lastWorkoutOn: "2026-08-01" })).toBeNull();
  });

  it("falls back to the last workout for a cache with no upload date", () => {
    expect(logStaleness({ ...base, lastWorkoutOn: "2026-10-01" })).toMatchObject({
      basis: "last-workout",
      days: 40,
      uploadedOn: null,
    });
    expect(logStaleness({ ...base, lastWorkoutOn: "2026-11-01" })).toBeNull();
  });

  it("is null when there is nothing to measure from", () => {
    expect(logStaleness({ ...base, lastWorkoutOn: null })).toBeNull();
  });

  it("never fires for an upload dated in the future (clock skew)", () => {
    expect(logStaleness({ ...base, uploadedAt: "2026-12-25T09:00:00" })).toBeNull();
  });

  it("stays quiet while snoozed and returns once the snooze passes", () => {
    const stale = { ...base, uploadedAt: "2026-09-01T09:00:00" };
    expect(logStaleness({ ...stale, snoozedUntil: "2026-11-15T00:00:00.000Z" })).toBeNull();
    expect(logStaleness({ ...stale, snoozedUntil: "2026-11-09T00:00:00.000Z" })).not.toBeNull();
  });
});

describe("staleLogSentence", () => {
  const known = () => logStaleness({ ...base, uploadedAt: "2026-09-01T09:00:00", lastWorkoutOn: "2026-08-28" })!;

  it("leads with the age and names the last workout where the page does not already", () => {
    expect(staleLogSentence(known(), TODAY)).toBe(
      "Uploaded 70 days ago (Sep 1), last workout logged Aug 28. Upload a newer export."
    );
  });

  it("leaves the last workout out where the page already shows it (Overview)", () => {
    expect(staleLogSentence(known(), TODAY, false)).toBe("Uploaded 70 days ago (Sep 1). Upload a newer export.");
  });

  it("states the age of the last workout when only that is known", () => {
    const s = logStaleness(base)!;
    expect(staleLogSentence(s, TODAY)).toBe("Last workout logged Oct 1, 40 days ago. Upload a newer export.");
    expect(staleLogSentence(s, TODAY, false)).toBe("Last workout logged 40 days ago. Upload a newer export.");
  });
});

describe("the two thresholds", () => {
  it("are 30 days for the workout log and 90 for InBody, with a longer snooze for the file that is scanned less often", () => {
    // Pinned on purpose: these are judgments (see insightConfig.ts), and changing one is a decision, not a tidy-up.
    expect(STALE_LOG_DAYS).toBe(30);
    expect(STALE_BODY_COMP_DAYS).toBe(90);
    expect(STALE_LOG_SNOOZE_DAYS).toBe(7);
    expect(STALE_BODY_COMP_SNOOZE_DAYS).toBe(30);
  });
});

describe("bodyCompStaleness", () => {
  const input = { uploadedAt: null, snoozedUntil: null, today: TODAY, now: NOW };

  it("is stale once the upload is STALE_BODY_COMP_DAYS old, and not a day sooner", () => {
    const day = (n: number) => `${new Date(Date.UTC(2026, 10, 10) - n * 86_400_000).toISOString().slice(0, 10)}T09:00:00`;
    expect(bodyCompStaleness({ ...input, uploadedAt: day(STALE_BODY_COMP_DAYS) })).toMatchObject({ days: STALE_BODY_COMP_DAYS });
    expect(bodyCompStaleness({ ...input, uploadedAt: day(STALE_BODY_COMP_DAYS - 1) })).toBeNull();
    // 45 days is stale for the workout log and not for a file scanned about quarterly.
    expect(bodyCompStaleness({ ...input, uploadedAt: day(45) })).toBeNull();
  });

  it("never fires without an upload date: a last scan date would nag a quarterly scanner forever", () => {
    expect(bodyCompStaleness(input)).toBeNull();
  });

  it("never fires for an upload dated in the future (clock skew)", () => {
    expect(bodyCompStaleness({ ...input, uploadedAt: "2027-01-01T00:00:00" })).toBeNull();
  });

  it("stays quiet while snoozed and returns once the snooze passes", () => {
    const old = { ...input, uploadedAt: "2026-06-01T09:00:00" };
    expect(bodyCompStaleness({ ...old, snoozedUntil: "2026-11-11T00:00:00.000Z" })).toBeNull();
    expect(bodyCompStaleness({ ...old, snoozedUntil: "2026-11-09T00:00:00.000Z" })).not.toBeNull();
  });

  it("states the age first, then the way out", () => {
    expect(staleBodyCompSentence({ days: 112, uploadedOn: "2026-07-21" }, TODAY)).toBe(
      "InBody file uploaded 112 days ago (Jul 21). Upload a newer export."
    );
  });
});
