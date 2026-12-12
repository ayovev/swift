import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { oklabDistance } from "@/lib/brand/color";
import { CONTRAST_UI, contrastRatio, isOutOfGamut, type Oklch } from "@/lib/theme/contrast";
import { ACCENT_SWATCHES, accentRoles } from "@/lib/theme/palette";

/**
 * The fixed amber (--partial, index.css) marks a "Not used" claim in the Skills report's Manually added list. It is not the accent, so a
 * brand color never makes it read as done. (It once also drew a dashed "Partly done" box on a skill with variants; that box is gone, the
 * skill is a sub-header with its count, docs/reports.md R-23 and R-46.) It is a graphical mark, so it needs 3:1 on the page (WCAG 1.4.11),
 * and it is never the only cue (the icon shape and the words stay). These read the real tokens.
 */

const CSS = readFileSync(join(process.cwd(), "src/index.css"), "utf8");
const found = [...CSS.matchAll(/--partial:\s*oklch\(([\d.]+)\s+([\d.]+)\s+([\d.]+)\)/g)].map((m): Oklch => ({ l: Number(m[1]), c: Number(m[2]), h: Number(m[3]) }));
const PAGE: Oklch = { l: 1, c: 0, h: 0 };

describe("the partly done amber", () => {
  it("is defined once, for both modes: a report is always the light page, so there is no dark value to keep in step", () => {
    expect(found).toHaveLength(1);
  });

  it("is in gamut and reads as a graphic on the white page", () => {
    const color = found[0]!;
    expect(isOutOfGamut(color)).toBe(false);
    expect(contrastRatio(color, PAGE)).toBeGreaterThanOrEqual(CONTRAST_UI);
  });

  it("is the class the \"Not used\" alert uses, never the accent", () => {
    const field = readFileSync(join(process.cwd(), "src/components/reports/SkillOverridesField.tsx"), "utf8");
    expect(field).toMatch(/CircleAlert[^>]*text-partial/);
    expect(CSS).toContain("--color-partial: var(--partial);");
  });

  it("stays clear of the stock accents' button colors, except the amber one, a known overlap", () => {
    // Measured in OKLab x100, as brand.test.ts measures the destructive red. A coach whose brand color is amber gets a "Not used" icon that is
    // near their checked one; the shape and the words ("Not used") are what still tell them apart. A redesign of the swatches should
    // keep every other accent at least 8 away, and move this list rather than loosen the number.
    const color = found[0]!;
    const near = ACCENT_SWATCHES.filter((s) => oklabDistance(accentRoles(s, "light").primary, color) < 8).map((s) => s.id);
    expect(near).toEqual(["amber"]);
  });
});
