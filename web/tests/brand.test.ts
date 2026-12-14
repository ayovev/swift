import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BRAND_FILES, markExample, markFromLockup } from "../src/brandFiles";

/**
 * The Brand page's downloads are the app's own files, or cut from them, so they cannot drift from the mark the app shows.
 * These check the cut and that what the build serves is what the app has.
 */
const appFile = (path: string): string => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const file = (name: string) => BRAND_FILES.find((f) => f.name === name)!;

describe("brand files", () => {
  it("serves the lockups and the app icon exactly as the app has them", () => {
    expect(file("swift-lockup-ink.svg").body).toBe(appFile("src/assets/wordmark-dark.svg"));
    expect(file("swift-lockup-white.svg").body).toBe(appFile("src/assets/wordmark-light.svg"));
    expect(file("swift-app-icon.svg").body).toBe(appFile("public/icon-source.svg"));
    const png = file("swift-app-icon-512.png").body as Uint8Array;
    expect(Buffer.from(png).equals(readFileSync(new URL("../../public/icon-512.png", import.meta.url)))).toBe(true);
  });

  it("cuts the mark from the lockup: five segments and the LED red point, 48 by 64, no lettering", () => {
    for (const [name, ink] of [["swift-mark-ink.svg", "#201e1d"], ["swift-mark-white.svg", "#ffffff"]] as const) {
      const svg = file(name).body as string;
      expect(svg).toContain('viewBox="0 0 48 64"');
      expect(svg.match(/<polygon\b/g)).toHaveLength(5);
      expect(svg.match(/<circle\b[^>]*fill="#EB3B2B"/g)).toHaveLength(1);
      expect(svg).not.toContain("<path");
      expect(svg.match(/fill="([^"]*)"/g)!.filter((f) => f !== 'fill="#EB3B2B"')).toEqual(Array(5).fill(`fill="${ink}"`));
    }
  });

  it("keeps every shape of the mark inside the cut", () => {
    const svg = markFromLockup(appFile("src/assets/wordmark-dark.svg"));
    const xs = [...svg.matchAll(/points="([^"]*)"/g)].flatMap((m) => m[1]!.split(" ").map((p) => Number(p.split(",")[0])));
    const circle = /cx="([\d.]+)"[^>]*r="([\d.]+)"/.exec(svg)!;
    expect(Math.min(...xs)).toBe(0);
    expect(Math.max(...xs, Number(circle[1]) + Number(circle[2]))).toBe(48);
  });

  it("draws a misuse on the real mark, hidden from assistive technology", () => {
    const recolored = markExample({ point: "#2563eb", size: 64 });
    expect(recolored).toContain('fill="#2563eb"');
    expect(recolored).not.toContain("#EB3B2B");
    expect(recolored).toContain('aria-hidden="true"');
    expect(markExample({ stretch: true, size: 64 })).toContain('preserveAspectRatio="none"');
  });
});

/**
 * The page itself, as built: it types the colors' codes out and offers each file by hand, so neither can follow a change to the
 * files on its own. `npm test` builds the site before these run.
 */
describe("the built Brand page", () => {
  const pagePath = new URL("../dist/brand/index.html", import.meta.url);
  if (!existsSync(pagePath)) throw new Error("dist/ is missing: run `npm test`, which builds the site first.");
  const page = readFileSync(pagePath, "utf8");

  it("prints exactly the colors the lockup files are drawn in", () => {
    const fills = (svg: string): string[] => [...svg.matchAll(/fill="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1]!.toUpperCase());
    const drawn = new Set([...fills(appFile("src/assets/wordmark-dark.svg")), ...fills(appFile("src/assets/wordmark-light.svg"))]);
    const printed = new Set([...page.matchAll(/>(#[0-9A-F]{6})</g)].map((m) => m[1]!));
    expect(drawn.size).toBe(3);
    expect([...printed].sort()).toEqual([...drawn].sort());
  });

  it("offers every file as a download, once", () => {
    const offered = [...page.matchAll(/<a href="\/brand\/([^"]+)" download\b/g)].map((m) => m[1]!);
    expect(offered.sort()).toEqual(BRAND_FILES.map((f) => f.name).sort());
  });
});
