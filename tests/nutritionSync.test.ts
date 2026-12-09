import { describe, expect, it, vi } from "vitest";
import { readBackup, serializeBackup } from "@/lib/backup/backup";
import { chunkPayload, Reassembler } from "@/lib/sync/chunking";
import { DATASET_LABEL } from "@/lib/sync/datasetLabels";
import { planTransfer } from "@/lib/sync/planTransfer";
import type { ExistingCounts, ReceivedHandlers } from "@/lib/sync/receivedDatasets";
import { validateNutrition } from "@/lib/sync/validateReceived";
import { workoutRow } from "./fixtures/rows";

/** Round-trip through JSON, which is exactly how a dataset crosses the wire or sits in a backup file. */
const wire = <T,>(v: T): unknown => JSON.parse(JSON.stringify(v));

const days = [
  { date: "2026-11-02", kcal: 2550.5, proteinG: 185, carbsG: 260.2, fatG: 84 },
  { date: "2026-11-03", kcal: 2410, proteinG: 172.4, carbsG: 240, fatG: 80.1 },
];
const none: ExistingCounts = { workout: null, bodyComp: null, timeline: null, weighIns: null, nutrition: null };

function handlers() {
  const calls: string[] = [];
  const h: ReceivedHandlers = {
    workout: vi.fn(() => void calls.push("workout")),
    bodyComp: vi.fn(() => void calls.push("bodyComp")),
    timeline: vi.fn(() => void calls.push("timeline")),
    weighIns: vi.fn(() => void calls.push("weighIns")),
    nutrition: vi.fn(() => void calls.push("nutrition")),
  };
  return { h, calls };
}

describe("the nutrition dataset in sync and backup", () => {
  it("is named the nutrition log, and crosses the wire", () => {
    expect(DATASET_LABEL.nutrition).toBe("nutrition log");
    const json = JSON.stringify(days);
    const payload = chunkPayload("nutrition", json, 64);
    const r = new Reassembler();
    r.feed(payload.headerBytes);
    const results = payload.chunks.map((c) => r.feed(c));
    expect(results.at(-1)).toEqual({ done: true, dataset: "nutrition", json });
  });

  it("validates exactly what was sent", () => {
    expect(validateNutrition(wire(days))).toEqual({ status: "ok", value: days });
  });

  it("applies with the others, before the workout log, and asks first over a local copy", () => {
    const { h, calls } = handlers();
    const plan = planTransfer({ workout: [workoutRow({ date: "03/05/2024", title: "FRAN" })], nutrition: wire(days) }, none, h);
    plan.flush();
    expect(calls).toEqual(["nutrition", "workout"]);
    expect(h.nutrition).toHaveBeenCalledWith(days);

    const second = handlers();
    const conflicted = planTransfer({ nutrition: wire(days) }, { ...none, nutrition: 40 }, second.h);
    expect(conflicted.conflicts.map((c) => [c.dataset, c.existingCount, c.incomingCount])).toEqual([["nutrition", 40, 2]]);
    conflicted.flush();
    expect(second.calls).toEqual([]);
  });

  it("one bad day rejects the dataset, naming it, and the transfer applies nothing", () => {
    const { h, calls } = handlers();
    const plan = planTransfer(
      { workout: [workoutRow({ date: "03/05/2024", title: "FRAN" })], nutrition: [days[0], { ...days[1], kcal: "lots" }] },
      none,
      h
    );
    expect(plan.skipped).toEqual([{ dataset: "nutrition", reason: expect.stringMatching(/Day 2 of the nutrition log/) }]);
    // The caller refuses a transfer with anything skipped; planTransfer has queued nothing for the bad dataset either way.
    plan.flush();
    expect(calls).not.toContain("nutrition");
  });

  it("is kept by a backup, and omitted when empty", async () => {
    const workout = [workoutRow({ date: "03/05/2024", title: "FRAN" })];
    const read = await readBackup(serializeBackup({ workout, nutrition: days }, new Date("2026-12-01T00:00:00Z")));
    expect(read.status === "ok" && read.datasets.nutrition).toEqual(days);
    const empty = JSON.parse(serializeBackup({ workout, nutrition: [] }, new Date("2026-12-01T00:00:00Z")));
    expect(Object.keys(empty.datasets)).toEqual(["workout"]);
  });
});
