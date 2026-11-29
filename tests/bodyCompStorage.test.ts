import { afterEach, describe, expect, it } from "vitest";
import {
  clearBodyCompRows,
  loadBodyCompMeta,
  loadBodyCompRows,
  saveBodyCompMeta,
  saveBodyCompRows,
} from "@/lib/storage/bodyCompStorage";
import { idbClearAll } from "@/lib/storage/idbStore";
import { loadSampleInBodyRows } from "./fixtures/sampleInBodyRows";

afterEach(async () => {
  await idbClearAll();
});

describe("bodyCompStorage", () => {
  it("resolves undefined before anything has been saved", async () => {
    expect(await loadBodyCompRows()).toBeUndefined();
  });

  it("round-trips real parsed rows through save and load", async () => {
    const rows = await loadSampleInBodyRows();
    await saveBodyCompRows(rows);
    expect(await loadBodyCompRows()).toEqual(rows);
  });

  it("is wiped by idbClearAll, which is what Start over calls", async () => {
    const rows = await loadSampleInBodyRows();
    await saveBodyCompRows(rows);
    await idbClearAll();
    expect(await loadBodyCompRows()).toBeUndefined();
  });

  it("round-trips the upload meta, and is undefined for a cache saved before it existed", async () => {
    expect(await loadBodyCompMeta()).toBeUndefined();
    await saveBodyCompMeta({ uploadedAt: "2026-10-01T09:00:00.000Z" });
    expect(await loadBodyCompMeta()).toEqual({ uploadedAt: "2026-10-01T09:00:00.000Z" });
    await idbClearAll();
    expect(await loadBodyCompMeta()).toBeUndefined();
  });

  it("removes the rows and their meta together, so no stamp outlives its file", async () => {
    await saveBodyCompRows(await loadSampleInBodyRows());
    await saveBodyCompMeta({ uploadedAt: "2026-10-01T09:00:00.000Z" });
    await clearBodyCompRows();
    expect(await loadBodyCompRows()).toBeUndefined();
    expect(await loadBodyCompMeta()).toBeUndefined();
  });
});
