import { describe, expect, it } from "vitest";
import { displayPrTitle } from "@/lib/analytics/insights/display";

describe("displayPrTitle", () => {
  it("sets a title with no lowercase letter in title case", () => {
    expect(displayPrTitle("GRACE")).toBe("Grace");
    expect(displayPrTitle("PULL & PRESS")).toBe("Pull & Press");
    expect(displayPrTitle("SANDBAG SHUFFLE")).toBe("Sandbag Shuffle");
    expect(displayPrTitle("HANG POWER CLEAN")).toBe("Hang Power Clean");
  });

  it("keeps a number-by-number x: the font draws it as a times sign, so it is not a lowercase letter", () => {
    expect(displayPrTitle("SNATCH BALANCE 5 x 3")).toBe("Snatch Balance 5 x 3");
    expect(displayPrTitle("CLEAN & JERK 3x5")).toBe("Clean & Jerk 3x5");
  });

  it("leaves a title the athlete typed with any lowercase exactly as logged", () => {
    expect(displayPrTitle("Clean & Jerk 7×1")).toBe("Clean & Jerk 7×1");
    expect(displayPrTitle("Run 800m")).toBe("Run 800m");
    expect(displayPrTitle("FRAN (Scaled)")).toBe("FRAN (Scaled)");
  });

  it("leaves a title with no letters alone", () => {
    expect(displayPrTitle("5x5")).toBe("5x5");
    expect(displayPrTitle("")).toBe("");
  });
});
