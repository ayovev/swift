import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Forced colors (Windows High Contrast) drops fills, box-shadows and the page's colors, so anything that says "selected", "pressed"
 * or "focused" with one of those disappears. jsdom has no forced-colors mode, so this pins the rules that were measured in Chromium
 * with `forcedColors: "active"` (tab underlines, toggles, Timeline's bars, swatches, focus). If one of these is removed, check the
 * view again in forced colors rather than just updating the string.
 */
const read = (p: string) => readFileSync(join(process.cwd(), p), "utf8");

describe("forced colors", () => {
  const css = read("src/index.css");
  const block = css.slice(css.indexOf("@media (forced-colors: active)"));

  it("shows a pressed toggle and a keyboard focus with system colors", () => {
    expect(block).toMatch(/\[aria-pressed="true"\]\s*\{[^}]*forced-color-adjust:\s*none[^}]*background-color:\s*Highlight[^}]*color:\s*HighlightText/s);
    expect(block).toMatch(/:focus-visible\s*\{[^}]*outline:\s*2px solid Highlight/s);
  });

  it("marks the selected tab with a thicker Highlight underline, and lets an unselected sub-tab's transparent border vanish", () => {
    const nav = read("src/components/dashboard/SectionNav.tsx");
    expect(nav.match(/forced-colors:border-\[Highlight\] forced-colors:border-b-4/g)).toHaveLength(2);
    expect(nav).toContain("forced-colors:border-[Canvas]");
  });

  it("keeps a Timeline entry's span visible when its fill is dropped", () => {
    expect(read("src/components/dashboard/timeline/TimelineChart.tsx")).toContain("forced-colors:border-[CanvasText]");
  });

  it("keeps every filled button a button: default, secondary and destructive carry a border, ghost and link stay text", () => {
    const button = read("src/components/ui/button.tsx");
    const variants = button.slice(button.indexOf("variant: {"), button.indexOf("size: {"));
    const line = (name: string) => variants.split("\n").filter((l) => !l.trim().startsWith("//")).join("\n").match(new RegExp(`${name}:\\s*"[^"]*"`, "s"))?.[0] ?? "";
    for (const filled of ["default", "destructive", "secondary"]) {
      expect(line(filled), filled).toContain("forced-colors:border forced-colors:border-[ButtonText]");
    }
    for (const text of ["ghost", "link"]) expect(line(text), text).not.toContain("forced-colors:");
  });

  it("keeps the Settings switch readable: a border, and a knob that is a system color, so on and off differ by position", () => {
    const page = read("src/components/dashboard/SettingsPage.tsx");
    const sw = page.slice(page.indexOf("function Switch("), page.indexOf("function DatasetRow("));
    expect(sw).toContain("forced-colors:border-[ButtonText]");
    expect(sw).toContain("forced-colors:bg-[Highlight]");
    expect(sw).toContain("forced-colors:bg-[ButtonText]");
  });

  it("keeps the checkbox a drawn box with a tick, and leaves its focus outline to the root", () => {
    const box = read("src/components/ui/checkbox.tsx");
    // The box keeps a real border (forced colors draws it) and the tick is an icon in currentColor, so "checked" never rests on a fill.
    expect(box).toContain("border border-input");
    expect(box).toContain("<Check ");
    // Focus is the global forced-colors `:focus-visible` outline on the 24px root; the box's ring is a box-shadow, which forced colors drops.
    expect(box).toContain("group-focus-visible:ring-");
  });

  it("keeps the accent swatches visible", () => {
    for (const f of ["src/components/theme/ThemeControls.tsx", "src/components/dashboard/SettingsPage.tsx"]) {
      expect(read(f)).toContain("forced-colors:forced-color-adjust-none");
    }
  });
});
