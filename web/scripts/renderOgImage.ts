/**
 * Renders the link-preview image (src/assets/og-image.png, 1200 by 630) that every page names in og:image. Run it again
 * whenever the Overview screenshot or the wordmark changes:
 *
 *   npm run render:og        (from web/; it runs node scripts/renderOgImage.ts, and Node 22 runs TypeScript directly)
 *
 * The preview used to be the Overview screenshot itself (1280 by 1040). Link previews crop to about 1.91:1, which cut it
 * through the middle of the chart and left the app's blue sample-data strip as the most visible thing. This image is the
 * wordmark, the tagline, and the Overview's totals row cropped from the README's screenshot (docs/images/overview-light.png),
 * so it changes when that screenshot is re-shot. It is the light page, like the reports: a preview has no dark mode.
 *
 * Like traceWordmark.ts, it renders in Chromium through Playwright, which this repo's dev machines and CI images already
 * carry, so it is not a dependency of the site. The tagline is set in Inter where it is installed (close to the system sans
 * the site uses on most machines), so the image comes out the same wherever it is rendered with Inter available.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");

const TAGLINE = "Athlete insights, no strings attached."; // keep in step with TAGLINE in src/site.ts
const WIDTH = 1200;
const HEIGHT = 630;
const PAD = 72;

/** The totals row in the 1280 by 1040 Overview screenshot: from its top rule to its bottom rule, inside the page margins. */
const TOTALS = { x: 32, y: 298, width: 1216, height: 164 };

const dataUrl = (path: string, type: string) => `data:${type};base64,${readFileSync(here(path)).toString("base64")}`;
const wordmark = dataUrl("../../src/assets/wordmark-dark.svg", "image/svg+xml");
const overview = dataUrl("../../docs/images/overview-light.png", "image/png");

const scale = (WIDTH - 2 * PAD) / TOTALS.width;
const html = `<!doctype html><html><head><style>
  html, body { margin: 0; width: ${WIDTH}px; height: ${HEIGHT}px; background: #fff; overflow: hidden; }
  body { position: relative; font-family: Inter, ui-sans-serif, system-ui, sans-serif; color: #0a0a0a; }
  .mark { position: absolute; left: ${PAD}px; top: ${PAD}px; height: 40px; }
  h1 { position: absolute; left: ${PAD - 4}px; top: 150px; margin: 0; width: 900px; font-size: 76px; font-weight: 600;
       line-height: 1.02; letter-spacing: -0.035em; }
  .totals { position: absolute; left: ${PAD}px; bottom: ${PAD}px; width: ${TOTALS.width * scale}px;
            height: ${TOTALS.height * scale}px; overflow: hidden; }
  .totals img { position: absolute; width: ${1280 * scale}px; left: ${-TOTALS.x * scale}px; top: ${-TOTALS.y * scale}px; }
</style></head><body>
  <img class="mark" src="${wordmark}" alt="">
  <h1>${TAGLINE.replace(", ", ",<br>")}</h1>
  <div class="totals"><img src="${overview}" alt=""></div>
</body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT }, deviceScaleFactor: 1 });
await page.setContent(html, { waitUntil: "load" });
await page.screenshot({ path: here("../src/assets/og-image.png") });
await browser.close();
console.log("Wrote src/assets/og-image.png");
