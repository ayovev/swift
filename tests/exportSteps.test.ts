import { describe, expect, it } from "vitest";
import { INBODY_STEPS, stepParts, sugarwodSteps } from "@/lib/exportSteps";

describe("export steps", () => {
  it("splits a step into plain and bold runs, in order", () => {
    expect(stepParts("Tap **Export Workouts**, then **Export Workouts** again to confirm.")).toEqual([
      { text: "Tap ", bold: false },
      { text: "Export Workouts", bold: true },
      { text: ", then ", bold: false },
      { text: "Export Workouts", bold: true },
      { text: " again to confirm.", bold: false },
    ]);
    expect(stepParts("**Account Settings**")).toEqual([{ text: "Account Settings", bold: true }]);
    expect(stepParts("No labels here.")).toEqual([{ text: "No labels here.", bold: false }]);
  });

  it("ends the SugarWOD steps where the caller says the file goes", () => {
    expect(sugarwodSteps("drop in above").at(-1)).toMatch(/That's the file to drop in above\.$/);
    expect(sugarwodSteps("open in Swift").at(-1)).toMatch(/That's the file to open in Swift\.$/);
  });

  it("leaves no stray asterisks once a step is split", () => {
    for (const step of [...sugarwodSteps("open in Swift"), ...INBODY_STEPS]) {
      expect(stepParts(step).map((p) => p.text).join("")).not.toContain("*");
    }
  });
});
