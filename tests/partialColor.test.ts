import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { oklabDistance } from "@/lib/brand/color";
import { CONTRAST_UI, contrastRatio, isOutOfGamut, type Oklch } from "@/lib/theme/contrast";
import { ACCENT_SWATCHES, accentRoles } from "@/lib/theme/palette";

/**
 * The dashed "Partly done" box on the Skills report is a fixed amber (--partial, index.css), not the accent. It is a graphical mark, so
 * it needs 3:1 on the page (WCAG 1.4.11), and it is never the only cue (the shape and the words stay). These read the real tokens.
 */

const CSS = readFileSync(join(process.cwd(), "src/index.css"), "utf8");
const found = [...CSS.matchAll(/--partial:\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/g)].map((m): Oklch => ({ l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) }));
const PAGE = { light: { l: 1, c: 0, h: 0 }, dark: { l: 0.145, c: 0, h: 0 } };

describe("the partly done amber", () => {
  it("is defined once for each mode", () => {
    expect(found).toHaveLength(2);
  });

  for (const [i, mode] of (["light", "dark"] as const).entries()) {
    it(`is in gamut and reads as a graphic on the page in ${mode} mode`, () => {
      const color = found[i]!;
      expect(isOutOfGamut(color)).toBe(false);
      expect(contrastRatio(color, PAGE[mode])).toBeGreaterThanOrEqual(CONTRAST_UI);
    });
  }

  it("is the class the dashed box uses, never the accent", () => {
    const report = readFileSync(join(process.cwd(), "src/components/reports/SkillsReport.tsx"), "utf8");
    expect(report).toMatch(/text-partial[\s\S]{0,80}SquareMinus/);
    expect(CSS).toContain("--color-partial: var(--partial);");
  });

  it("stays clear of the stock accents' button colors, except the amber one, a known overlap", () => {
    // Measured in OKLab x100, as brand.test.ts measures the destructive red. A coach whose brand color is amber gets a partial box that is
    // near their checked one; the shape and the words ("Partly done") are what still tell them apart. A redesign of the swatches should
    // keep every other accent at least 8 away, and move this list rather than loosen the number.
    const light = found[0]!;
    const near = ACCENT_SWATCHES.filter((s) => oklabDistance(accentRoles(s, "light").primary, light) < 8).map((s) => s.id);
    expect(near).toEqual(["amber"]);
  });
});
