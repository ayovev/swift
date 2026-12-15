import dayjs from "dayjs";
import { describe, expect, it } from "vitest";
import { parseRows } from "@/lib/analytics/buildDashboardData";
import {
  computePresetRange,
  filterParsedRowsByRange,
  getDateBounds,
  presetFitsDataSpan,
  PRESET_OPTIONS,
  restorePreset,
} from "@/lib/analytics/dateRange";
import { logRow } from "./fixtures/rows";

/** A dated ROW workout; only the date matters to the range helpers. */
const row = (date: string) => logRow(date, "ROW", "2000m row");

describe("computePresetRange", () => {
  const today = dayjs("2026-09-16", "YYYY-MM-DD");

  it("returns null for all_time (no filter)", () => {
    expect(computePresetRange("all_time", today)).toBeNull();
  });

  it("anchors last_3_months to three calendar months back from today", () => {
    const range = computePresetRange("last_3_months", today);
    expect(range?.start.format("YYYY-MM-DD")).toBe("2026-06-16");
    expect(range?.end.format("YYYY-MM-DD")).toBe("2026-09-16");
  });

  it("anchors last_1_month the same way", () => {
    expect(computePresetRange("last_1_month", today)?.start.format("YYYY-MM-DD")).toBe(
      "2026-08-16"
    );
  });

  it("anchors last_6_months and last_year the same way", () => {
    expect(computePresetRange("last_6_months", today)?.start.format("YYYY-MM-DD")).toBe(
      "2026-03-16"
    );
    expect(computePresetRange("last_year", today)?.start.format("YYYY-MM-DD")).toBe("2025-09-16");
  });
});

describe("getDateBounds", () => {
  it("returns the first and last dates of an already-sorted parse", () => {
    const rows = parseRows([row("01/05/2025"), row("06/10/2025"), row("12/20/2025")]);
    const bounds = getDateBounds(rows);
    expect(bounds?.start.format("YYYY-MM-DD")).toBe("2025-01-05");
    expect(bounds?.end.format("YYYY-MM-DD")).toBe("2025-12-20");
  });

  it("returns null for an empty parse", () => {
    expect(getDateBounds([])).toBeNull();
  });
});

describe("filterParsedRowsByRange", () => {
  const rows = parseRows([row("01/05/2025"), row("06/10/2025"), row("12/20/2025")]);

  it("passes every row through unfiltered when range is null", () => {
    expect(filterParsedRowsByRange(rows, null)).toHaveLength(3);
  });

  it("is inclusive of both the start and end day", () => {
    const filtered = filterParsedRowsByRange(rows, {
      start: dayjs("2025-01-05", "YYYY-MM-DD"),
      end: dayjs("2025-06-10", "YYYY-MM-DD"),
    });
    expect(filtered.map((r) => r.dateParsed.format("YYYY-MM-DD"))).toEqual([
      "2025-01-05",
      "2025-06-10",
    ]);
  });

  it("returns an empty array when nothing falls in range", () => {
    const filtered = filterParsedRowsByRange(rows, {
      start: dayjs("2030-01-01", "YYYY-MM-DD"),
      end: dayjs("2030-12-31", "YYYY-MM-DD"),
    });
    expect(filtered).toEqual([]);
  });
});

describe("PRESET_OPTIONS", () => {
  it("leads with all_time — the only preset always available regardless of data span", () => {
    expect(PRESET_OPTIONS[0]?.id).toBe("all_time");
  });
});

describe("presetFitsDataSpan", () => {
  const allTime = PRESET_OPTIONS.find((o) => o.id === "all_time")!;
  const last6Months = PRESET_OPTIONS.find((o) => o.id === "last_6_months")!;
  const last1Month = PRESET_OPTIONS.find((o) => o.id === "last_1_month")!;

  it("all_time always fits, regardless of how little data there is", () => {
    const bounds = {
      start: dayjs("2026-09-01", "YYYY-MM-DD"),
      end: dayjs("2026-09-05", "YYYY-MM-DD"),
    };
    expect(presetFitsDataSpan(allTime, bounds)).toBe(true);
  });

  it("disables a preset longer than the uploaded log's own span", () => {
    // A 4-month-old log can't meaningfully offer "Last 6 months".
    const bounds = {
      start: dayjs("2026-05-01", "YYYY-MM-DD"),
      end: dayjs("2026-09-01", "YYYY-MM-DD"),
    };
    expect(presetFitsDataSpan(last6Months, bounds)).toBe(false);
    expect(presetFitsDataSpan(last1Month, bounds)).toBe(true);
  });
});

describe("restorePreset", () => {
  it("keeps a preset that exists, and custom", () => {
    for (const o of PRESET_OPTIONS) expect(restorePreset(o.id)).toBe(o.id);
    expect(restorePreset("custom")).toBe("custom");
  });

  it("reads a preset an earlier build saved and this one removed as All time", () => {
    // "Last 9 months" was a preset once. A browser that saved it must not restore a range of nothing under a button that is gone.
    expect(restorePreset("last_9_months")).toBe("all_time");
    expect(restorePreset("")).toBe("all_time");
  });
});
