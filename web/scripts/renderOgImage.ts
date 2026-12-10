/**
 * Renders the link-preview image (src/assets/og-image.png, 1200 by 630) that every page names in og:image. Run it again
 * whenever the tagline, the wordmark or the three figures below change:
 *
 *   npm run render:og        (from web/; it runs node scripts/renderOgImage.ts, and Node 22 runs TypeScript directly)
 *
 * The image is the tagline top left and the wordmark top right, level with each other, then a line saying what Swift reads,
 * then a dark band with three figures from the sample data (training, body, food) on a seven-segment display. Link previews
 * show it at about a third of its size, so every piece of type is large and nothing small is left to read. It used to crop
 * Overview's totals row from the README's screenshot, whose fine print was illegible at that size and which showed training
 * alone. It no longer reads any screenshot.
 *
 * The digits are the Swift mark's own hexagons (web/src/components/SegmentDisplay.astro, which draws digits for the 404
 * page); keep the geometry in step with it. Unlit segments stay faintly visible, as on a real display. Ink and white only,
 * like the site: the mark's red point is the logo's alone, so the decimal point here is white.
 *
 * All three figures are what the app shows for the bundled sample in the README's screenshots (clock pinned to Nov 30,
 * 2026): days trained and body weight on Overview, the average counted day on Nutrition. The sample's body weight and
 * diary are generated (`generateSampleBodyComp.ts`, `generateSampleNutrition.ts`) and were set to land on 182.4 lb and
 * 2,645 kcal, so changing either generator moves the figures. None of them is anyone's log. Re-read all three from the app
 * when the sample or those screenshots are re-shot.
 *
 * Like traceWordmark.ts, it renders in Chromium through Playwright, which this repo's dev machines and CI images already
 * carry, so it is not a dependency of the site. The type is set in Inter where it is installed (close to the system sans
 * the site uses on most machines), and TAGLINE_TOP and MARK_TOP below were measured with Inter so that the top of the
 * tagline's capitals and the top of the wordmark both sit 72px from the top. Remeasure them if the font changes.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");

/** Keep in step with TAGLINE in src/site.ts. */
const TAGLINE = "Athlete insights, no strings attached.";
const LEAD = "Your training log, food diary, and body scans, side by side.";

const FIGURES = [
  { label: "Training", value: "753", unit: "days" },
  { label: "Body", value: "182.4", unit: "lb" },
  { label: "Food", value: "2,645", unit: "kcal" },
] as const;

const WIDTH = 1200;
const HEIGHT = 630;
const PAD = 72;
const TAGLINE_TOP = 64;
const MARK_TOP = 72;
const BAND_HEIGHT = 236;
const DIGITS_HEIGHT = 84;

const LIT = "#f5f5f4";
const UNLIT = "rgba(255, 255, 255, 0.065)";

/** The mark's segments on its 64-unit grid, as in SegmentDisplay.astro. */
const SEGMENTS: Record<string, string> = {
  a: "6,4 10,0 26,0 30,4 26,8 10,8",
  b: "32,6 36,10 36,26 32,30 28,26 28,10",
  c: "32,34 36,38 36,54 32,58 28,54 28,38",
  d: "6,60 10,56 26,56 30,60 26,64 10,64",
  e: "4,34 8,38 8,54 4,58 0,54 0,38",
  f: "4,6 8,10 8,26 4,30 0,26 0,10",
  g: "6,32 10,28 26,28 30,32 26,36 10,36",
};
const LIT_SEGMENTS: Record<string, string> = {
  "0": "abcdef",
  "1": "bc",
  "2": "abged",
  "3": "abgcd",
  "4": "fgbc",
  "5": "afgcd",
  "6": "afgecd",
  "7": "abc",
  "8": "abcdefg",
  "9": "abcdfg",
};

/** A number as seven-segment digits. A point or comma sits 4 units from the digit before it, as the mark's point does. */
function segmentNumber(text: string, height: number): string {
  let x = 0;
  let first = true;
  let shapes = "";
  for (const ch of text) {
    const lit = LIT_SEGMENTS[ch];
    if (lit !== undefined) {
      if (!first) x += 14;
      const polygons = Object.entries(SEGMENTS)
        .map(([name, points]) => `<polygon points="${points}" fill="${lit.includes(name) ? LIT : UNLIT}"/>`)
        .join("");
      shapes += `<g transform="translate(${x} 0)">${polygons}</g>`;
      x += 36;
      first = false;
    } else if (ch === ".") {
      x += 4;
      shapes += `<rect x="${x}" y="56" width="8" height="8" fill="${LIT}"/>`;
      x += 8;
    } else if (ch === ",") {
      x += 4;
      shapes += `<polygon points="${x},56 ${x + 8},56 ${x + 8},62 ${x + 3},70 ${x},70 ${x + 3},63 ${x},63" fill="${LIT}"/>`;
      x += 8;
    }
  }
  const scale = height / 64;
  return `<svg viewBox="0 0 ${x} 72" width="${x * scale}" height="${72 * scale}" style="display:block">${shapes}</svg>`;
}

const dataUrl = (path: string, type: string) => `data:${type};base64,${readFileSync(here(path)).toString("base64")}`;
const wordmark = dataUrl("../../src/assets/wordmark-dark.svg", "image/svg+xml");

const html = `<!doctype html><html><head><style>
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; background: #fff; overflow: hidden; }
  body { position: relative; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #0a0a0a; }
  .mark { position: absolute; right: ${PAD}px; top: ${MARK_TOP}px; height: 40px; }
  h1 { position: absolute; left: ${PAD - 4}px; top: ${TAGLINE_TOP}px; margin: 0; width: 900px; font-size: 76px; font-weight: 600;
       line-height: 1.02; letter-spacing: -0.035em; }
  .lead { position: absolute; left: ${PAD}px; top: 252px; margin: 0; width: 1000px; font-size: 34px; line-height: 1.22;
          letter-spacing: -0.01em; color: #4a4a4a; }
  .band { position: absolute; left: 0; right: 0; bottom: 0; height: ${BAND_HEIGHT}px; background: #161413; }
  .row { position: absolute; left: ${PAD}px; right: ${PAD}px; top: 0; bottom: 0; display: grid; grid-template-columns: repeat(3, 1fr);
         gap: 36px; align-content: center; }
  .label { font-size: 24px; font-weight: 500; letter-spacing: 0.01em; color: #a8a29e; }
  .figure { margin-top: 20px; display: flex; align-items: flex-end; }
  .unit { margin: 0 0 4px 10px; font-size: 30px; font-weight: 500; letter-spacing: -0.01em; color: #d6d3d1; }
</style></head><body>
  <h1>${TAGLINE.replace(", ", ",<br>")}</h1>
  <img class="mark" src="${wordmark}" alt="">
  <p class="lead">${LEAD}</p>
  <div class="band"><div class="row">${FIGURES.map(
    (f) =>
      `<div><div class="label">${f.label}</div><div class="figure">${segmentNumber(f.value, DIGITS_HEIGHT)}<span class="unit">${f.unit}</span></div></div>`,
  ).join("")}</div></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: here("../src/assets/og-image.png") });
await browser.close();
console.log("Wrote src/assets/og-image.png");
