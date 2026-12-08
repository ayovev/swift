/**
 * Traces the app's wordmark (src/assets/wordmark-dark.svg at the repo root) into text for the comment at the top of every
 * page's HTML source, and writes it to src/wordmarkTrace.ts. Run it again whenever the wordmark is redrawn:
 *
 *   npm run trace:wordmark   (from web/; it runs node scripts/traceWordmark.ts, and Node 22 runs TypeScript directly)
 *
 * It renders the SVG in Chromium through Playwright, which this repo's dev machines and CI images already carry, so it is
 * not a dependency of the site; it is resolved with createRequire, the way `require("playwright")` finds it anywhere.
 *
 * Each character is one pixel wide and two tall (█ ▀ ▄ or a space), which keeps the drawing's proportions in a monospace
 * font, whose cells are about twice as tall as wide. A pixel is 2 logo units, so the drawing is 150 columns wide: at 84 to
 * 112 columns the 5's segments ran together. The letters are sampled 16 × 16 times a pixel and drawn when at least half
 * covered; the 5 and its point are stamped from fixed bitmaps (SEGMENT, POINT) so every segment is exactly the same shape.
 * The half-block glyphs are in every common monospace font, where finer quadrant glyphs are not. The point is drawn in
 * ink: a comment has no color.
 */
import { createRequire } from "node:module";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

/** Logo units per pixel. The mark is drawn on a 64-unit grid; 2 units a pixel makes it 32 pixels (16 rows) tall. */
const UNITS_PER_PIXEL = 2;
const THRESHOLD = 0.5;
const SUPERSAMPLE = 16;

/**
 * One segment of the 5, lying flat, in pixels: 24 units tip to tip and 8 thick is a 12 by 4 box, and the 45-degree cut
 * ends step in two pixels on the outer rows and one on the inner. A one-pixel cut left neighbouring segments touching
 * corner to corner; this one leaves the gap between them that the mark has. Every segment of the digit is this bitmap, flat or turned upright, so all five come out
 * identical. Sampling the polygons instead gave each one a slightly different outline, depending on where its edges fell
 * on the character grid.
 */
const SEGMENT = ["  ########  ", " ########## ", " ########## ", "  ########  "].map((row) =>
  [...row].map((c) => c === "#"),
);
/** The decimal point, 8 units across: 4 by 4 pixels with the corners off, so it is as round as 4 pixels allow. */
const POINT = [" ## ", "####", "####", " ## "].map((row) => [...row].map((c) => c === "#"));

/**
 * Where each segment and the point sit, as the top-left of their box in logo units, read from the wordmark's own
 * polygons (a, g and d flat; f and c upright). The script checks these against the SVG and stops if they drift.
 */
const PARTS: { x: number; y: number; upright?: boolean; bitmap?: boolean[][] }[] = [
  { x: 6, y: 0 }, // a
  { x: 0, y: 6, upright: true }, // f
  { x: 6, y: 28 }, // g
  { x: 28, y: 34, upright: true }, // c
  { x: 6, y: 56 }, // d
  { x: 40, y: 56, bitmap: POINT }, // the point
];

const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");

const svgPath = fileURLToPath(new URL("../../src/assets/wordmark-dark.svg", import.meta.url));
const outPath = fileURLToPath(new URL("../src/wordmarkTrace.ts", import.meta.url));
const source = readFileSync(svgPath, "utf8");

// Check the placements against the drawing: each polygon's bounding box must be one of PARTS.
const boxes = [...source.matchAll(/<polygon points="([^"]+)"/g)].map((m) => {
  const pts = m[1]!.split(" ").map((p) => p.split(",").map(Number) as [number, number]);
  return `${Math.min(...pts.map((p) => p[0]))},${Math.min(...pts.map((p) => p[1]))}`;
});
const expected = PARTS.filter((p) => !p.bitmap).map((p) => `${p.x},${p.y}`);
if (boxes.length !== expected.length || boxes.some((b) => !expected.includes(b)))
  throw new Error(`The 5's segments moved (${boxes.join(" ")}); update PARTS.`);
if (!/<circle cx="44" cy="60" r="4"/.test(source)) throw new Error("The point moved; update PARTS.");

// Trace only the letters; the 5 and its point are stamped from SEGMENT and POINT.
const svg = source.replace(/<polygon[^>]*\/>|<circle[^>]*\/>/g, "");

const browser = await chromium.launch();
const page = await browser.newPage();
const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(svg);
if (!box) throw new Error("The wordmark has no viewBox.");
const width = Math.ceil(Number(box[1]) / UNITS_PER_PIXEL);
const height = Math.ceil(Number(box[2]) / UNITS_PER_PIXEL);

const pixels: boolean[][] = await page.evaluate(
  async ({ svg, width, height, viewWidth, viewHeight, unitsPerPixel, threshold, ss }) => {
    const img = new Image();
    img.src = "data:image/svg+xml;base64," + btoa(svg);
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = width * ss;
    canvas.height = height * ss;
    const g = canvas.getContext("2d")!;
    g.fillStyle = "#fff";
    g.fillRect(0, 0, canvas.width, canvas.height);
    const scale = ss / unitsPerPixel;
    g.drawImage(img, 0, 0, viewWidth * scale, viewHeight * scale);
    const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
    const out: boolean[][] = [];
    for (let y = 0; y < height; y++) {
      const row: boolean[] = [];
      for (let x = 0; x < width; x++) {
        let sum = 0;
        for (let j = 0; j < ss; j++)
          for (let i = 0; i < ss; i++) sum += 1 - data[((y * ss + j) * canvas.width + x * ss + i) * 4]! / 255;
        row.push(sum / (ss * ss) >= threshold);
      }
      out.push(row);
    }
    return out;
  },
  { svg, width, height, viewWidth: Number(box[1]), viewHeight: Number(box[2]), unitsPerPixel: UNITS_PER_PIXEL, threshold: THRESHOLD, ss: SUPERSAMPLE },
);
await browser.close();

for (const part of PARTS) {
  const flat = part.bitmap ?? SEGMENT;
  const bitmap = part.upright ? flat[0]!.map((_, i) => flat.map((row) => row[i]!)) : flat;
  const left = part.x / UNITS_PER_PIXEL;
  const top = part.y / UNITS_PER_PIXEL;
  bitmap.forEach((row, j) => row.forEach((on, i) => {
    if (on) pixels[top + j]![left + i] = true;
  }));
}

const rows: string[] = [];
for (let y = 0; y < height; y += 2) {
  let line = "";
  for (let x = 0; x < width; x++) {
    const top = pixels[y]?.[x] ?? false;
    const bottom = pixels[y + 1]?.[x] ?? false;
    line += top && bottom ? "█" : top ? "▀" : bottom ? "▄" : " ";
  }
  rows.push(line.trimEnd());
}

writeFileSync(
  outPath,
  `/**\n * GENERATED by scripts/traceWordmark.ts from src/assets/wordmark-dark.svg (repo root). Do not edit by hand: redraw the\n * wordmark, then run the script again. ${width} columns, half-block characters, every segment of the 5 the same bitmap.\n */\nexport const WORDMARK_TRACE: readonly string[] = ${JSON.stringify(rows, null, 2)};\n`,
);
console.log(rows.join("\n"));
