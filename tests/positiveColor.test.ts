import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { VERDICT_STYLE, headlineLabelClass } from "@/components/dashboard/progress/verdictMark";
import { CONTRAST_TEXT, CONTRAST_UI, contrastRatio, isOutOfGamut, type Oklch } from "@/lib/theme/contrast";

/**
 * A verdict that went the athlete's way is a fixed green (--positive, index.css), not the accent: with the red accent, Up in the
 * accent sat beside Down in red. These read the real tokens in both modes.
 */

const CSS = readFileSync(join(process.cwd(), "src/index.css"), "utf8");
function tokens(name: string): { light: Oklch; dark: Oklch } {
  const found = [...CSS.matchAll(new RegExp(`--${name}:\\s*oklch\\(([\\d.]+)\\s+([\\d.]+)\\s+([\\d.]+)\\)`, "g"))].map((m) => ({ l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) }));
  expect(found).toHaveLength(2);
  return { light: found[0]!, dark: found[1]! };
}
const PAGE = { light: { l: 1, c: 0, h: 0 }, dark: { l: 0.145, c: 0, h: 0 } };
const CARD = { light: { l: 1, c: 0, h: 0 }, dark: { l: 0.205, c: 0, h: 0 } };

describe("the negative red (the Down pill)", () => {
  const text = tokens("negative");
  const subtle = tokens("negative-subtle");

  for (const mode of ["light", "dark"] as const) {
    it(`reads as text on its pill, the page and a card in ${mode} mode`, () => {
      expect(isOutOfGamut(text[mode])).toBe(false);
      expect(isOutOfGamut(subtle[mode])).toBe(false);
      expect(contrastRatio(text[mode], subtle[mode])).toBeGreaterThanOrEqual(CONTRAST_TEXT);
      expect(contrastRatio(text[mode], PAGE[mode])).toBeGreaterThanOrEqual(CONTRAST_TEXT);
      expect(contrastRatio(text[mode], CARD[mode])).toBeGreaterThanOrEqual(CONTRAST_TEXT);
    });
  }
});

describe("the positive green", () => {
  const text = tokens("positive");
  const subtle = tokens("positive-subtle");

  for (const mode of ["light", "dark"] as const) {
    it(`reads as text on its pill, the page and a card in ${mode} mode`, () => {
      expect(isOutOfGamut(text[mode])).toBe(false);
      expect(isOutOfGamut(subtle[mode])).toBe(false);
      expect(contrastRatio(text[mode], subtle[mode])).toBeGreaterThanOrEqual(CONTRAST_TEXT);
      expect(contrastRatio(text[mode], PAGE[mode])).toBeGreaterThanOrEqual(CONTRAST_TEXT);
      expect(contrastRatio(text[mode], CARD[mode])).toBeGreaterThanOrEqual(CONTRAST_TEXT);
    });
  }

  it("colors Up and a move up to RX, never the accent; Down stays red, the neutral verdicts gray", () => {
    expect(VERDICT_STYLE.up.pill).toBe("bg-positive-subtle text-positive");
    expect(VERDICT_STYLE["move-up"].pill).toBe("bg-positive-subtle text-positive");
    for (const k of Object.keys(VERDICT_STYLE) as (keyof typeof VERDICT_STYLE)[]) expect(VERDICT_STYLE[k].pill).not.toMatch(/accent/);
    expect(VERDICT_STYLE.down.pill).toBe("bg-negative-subtle text-negative");
  });

  it("colors the Progress headline the same way", () => {
    expect(headlineLabelClass("Improving")).toBe("text-positive");
    expect(headlineLabelClass("Declining")).toBe("text-destructive");
    expect(headlineLabelClass("Steady")).toBe("text-foreground");
  });
});

/**
 * Relative strength's split bar draws a part that raised the ratio in --positive and one that took change back in --negative, as a fill on
 * the matching half of its track (--positive-subtle on the right, --negative-subtle on the left) and on the card. A fill is a graphical
 * object, so it needs 3:1 (WCAG 1.4.11) against both, in both modes. The text tests above already imply it; this names the rule for the bar.
 */
describe("the split bar's fills (Relative strength)", () => {
  for (const [name, fill, tint] of [
    ["positive", tokens("positive"), tokens("positive-subtle")],
    ["negative", tokens("negative"), tokens("negative-subtle")],
  ] as const) {
    for (const mode of ["light", "dark"] as const) {
      it(`${name} reads as a fill on its half of the track and on the card in ${mode} mode`, () => {
        expect(contrastRatio(fill[mode], tint[mode])).toBeGreaterThanOrEqual(CONTRAST_UI);
        expect(contrastRatio(fill[mode], CARD[mode])).toBeGreaterThanOrEqual(CONTRAST_UI);
      });
    }
  }
});
