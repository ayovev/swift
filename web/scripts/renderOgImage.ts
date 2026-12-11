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
 * like the site, with one exception: the decimal point is the mark's own point (a circle 8 units across, in the mark's LED
 * red), so the one dot in the figures is the logo's dot. It is the only red in the band, and the site itself still uses none.
 *
 * One texture, between the light and dark halves in place of a hard edge: round dots on a diamond lattice, the app's knurling in
 * halftone. Above the middle, ink dots grow on white; below it, white dots shrink on ink. The two halves are mirror images (one
 * is the other turned upside down and inverted: ink dots sit on one lattice, white dots on the half-shifted one, and the rows
 * straddle the middle line), so the fade reads the same from white to black as from black to white. The dots are circles all the
 * way: they never square off into a checker, because the swap from ink-on-white to white-on-ink happens where both kinds are the
 * same size. It is centred on the band's top edge and kept to TRANSITION_HEIGHT so the dark end stops well above the labels. The
 * dark band below it is left plain on purpose, so the digits keep their clock look. Two scattered knurled hexagon segments in the
 * top right were tried alongside it and dropped: next to the halftone they read as out of place. The texture is ink and white, so
 * the mark's red point stays the only colour on the card.
 *
 * All three figures are what the app shows for the bundled sample in the README's screenshots (clock pinned to Nov 30,
 * 2026): days trained and body weight on Overview, the average counted day on Nutrition. The sample's body weight and
 * diary are generated (`generateSampleBodyComp.ts`, `generateSampleNutrition.ts`) and were set to land on 185.4 lb and
 * 2,645 kcal, so changing either generator moves the figures (tests/linkPreviewFigures.test.ts in the app's suite fails when they no longer match).
 * None of them is anyone's log. Re-read all three from the app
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

/** Keep in step with TAGLINE and OG_IMAGE_ALT (which repeats the subtitle) in src/site.ts. */
const TAGLINE = "Athlete insights, no strings attached.";
const LEAD = "Your training log, food diary, and body scans, side by side.";

// In the order the subtitle names them: training log, food diary, body scans.
const FIGURES = [
  { label: "Training", value: "753", unit: "days" },
  { label: "Food", value: "2,645", unit: "kcal" },
  { label: "Body", value: "185.4", unit: "lb" },
] as const;

const WIDTH = 1200;
const HEIGHT = 630;
const PAD = 72;
const TAGLINE_TOP = 64;
const MARK_TOP = 72;
const BAND_HEIGHT = 236;
const DIGITS_HEIGHT = 84;
/** The halftone between the halves, centred on the band's top edge. Its dark end must stay above the labels. */
const TRANSITION_HEIGHT = 60;
/** The halftone's dot spacing in px: the distance between neighbouring dots of one colour, along the diagonal. */
const TRANSITION_PITCH = 7;
const BAND_INK = "#161413";

const LIT = "#f5f5f4";
/** The mark's decimal point, fixed in the mark's own files (never a token): the same `#EB3B2B`. */
const POINT = "#EB3B2B";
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
      shapes += `<circle cx="${x + 4}" cy="60" r="4" fill="${POINT}"/>`;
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

/**
 * The halftone, drawn on a canvas in the page. Ink dots (lattice L) and white dots (lattice D, L shifted by half a cell) are circles
 * whose radius is set at their own centre by the tone ramp: ink dots grow from nothing to the radius that covers half the area at
 * the middle, white dots then shrink from that same radius to nothing. The background is white above the middle line and ink below
 * it, and where an ink and a white dot overlap the nearer centre wins. Dot rows sit at the middle line plus or minus half a row, so
 * reflecting the picture top to bottom maps L onto D, and the whole thing is its own inverse. A smoothstep ramp keeps both ends
 * gentle, and the ends are held flat for a few rows so no stray specks touch the edge of the canvas.
 */
const TRANSITION_TOP = HEIGHT - BAND_HEIGHT - TRANSITION_HEIGHT / 2;
const halftone = `<canvas id="halftone" width="${WIDTH}" height="${TRANSITION_HEIGHT}" style="position:absolute;left:0;top:${TRANSITION_TOP}px"></canvas>
<script>
(() => {
  const W = ${WIDTH}, H = ${TRANSITION_HEIGHT}, P = ${TRANSITION_PITCH}, A = P / Math.SQRT2, MIN_RADIUS = 0.3;
  const ink = [${BAND_INK.slice(1)
    .match(/../g)!
    .map((h) => parseInt(h, 16))
    .join(", ")}];
  const clamp = (v) => Math.max(0, Math.min(1, v));
  const smooth = (t) => t * t * (3 - 2 * t);
  const MIDDLE = H / 2;
  const HALF_AREA_RADIUS = P * Math.sqrt(0.5 / Math.PI);
  const tone = (cy) => smooth(clamp((cy - 0.03 * H) / (0.94 * H)));
  const inkRadius = (cy) => { const k = tone(cy); return k >= 0.5 ? HALF_AREA_RADIUS : HALF_AREA_RADIUS * Math.sqrt(k / 0.5); };
  const whiteRadius = (cy) => { const k = tone(cy); return k <= 0.5 ? HALF_AREA_RADIUS : HALF_AREA_RADIUS * Math.sqrt((1 - k) / 0.5); };
  // The nearest dot of one lattice: rows A apart, rows alternating between the two lattices along x.
  const nearest = (x, y, isInk) => {
    let best = null, bestDistance = Infinity;
    const row0 = Math.round((y - MIDDLE) / A - 0.5);
    for (let row = row0 - 1; row <= row0 + 2; row++) {
      const cy = MIDDLE + (row + 0.5) * A;
      const shift = (isInk ? ((row % 2) + 2) % 2 : 1 - (((row % 2) + 2) % 2)) * A;
      const j0 = Math.round((x - shift) / (2 * A));
      for (let j = j0 - 1; j <= j0 + 1; j++) {
        const cx = shift + 2 * j * A, d = Math.hypot(x - cx, y - cy);
        if (d < bestDistance) { bestDistance = d; best = [cx, cy, d]; }
      }
    }
    return best;
  };
  const ctx = document.getElementById("halftone").getContext("2d");
  const image = ctx.createImageData(W, H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const X = x + 0.5, Y = y + 0.5;
      let inkness = clamp((Y - MIDDLE) / 1.5 + 0.5);
      const L = nearest(X, Y, true), D = nearest(X, Y, false);
      const rInk = inkRadius(L[1]), rWhite = whiteRadius(D[1]);
      const aInk = rInk >= MIN_RADIUS ? clamp(rInk - L[2] + 0.5) : 0;
      const aWhite = rWhite >= MIN_RADIUS ? clamp(rWhite - D[2] + 0.5) : 0;
      let wInk = 1, wWhite = 1;
      if (aInk > 0 && aWhite > 0) { wInk = clamp(D[2] - L[2] + 0.5); wWhite = 1 - wInk; }
      inkness += (0 - inkness) * aWhite * wWhite;
      inkness += (1 - inkness) * aInk * wInk;
      const o = (y * W + x) * 4;
      for (let k = 0; k < 3; k++) image.data[o + k] = Math.round(255 + (ink[k] - 255) * inkness);
      image.data[o + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
})();
</script>`;

const html = `<!doctype html><html><head><style>
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; background: #fff; overflow: hidden; }
  body { position: relative; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #0a0a0a; }
  .mark { position: absolute; right: ${PAD}px; top: ${MARK_TOP}px; height: 40px; }
  h1 { position: absolute; left: ${PAD - 4}px; top: ${TAGLINE_TOP}px; margin: 0; width: 900px; font-size: 76px; font-weight: 600;
       line-height: 1.02; letter-spacing: -0.035em; }
  .lead { position: absolute; left: ${PAD}px; top: 252px; margin: 0; width: 1000px; font-size: 34px; line-height: 1.22;
          letter-spacing: -0.01em; color: #4a4a4a; }
  .band { position: absolute; left: 0; right: 0; bottom: 0; height: ${BAND_HEIGHT}px; background: ${BAND_INK}; }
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
  ${halftone}
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: here("../src/assets/og-image.png") });
await browser.close();
console.log("Wrote src/assets/og-image.png");
