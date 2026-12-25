/**
 * Renders the header of the repo's README (docs/images/header-light.png and header-dark.png at the repo root): the wordmark
 * above the tagline set large. Run it again whenever the tagline or the wordmark changes:
 *
 *   npm run render:readme    (from web/; it runs node scripts/renderReadmeHeader.ts, and Node 22 runs TypeScript directly)
 *
 * Both files are transparent, so they sit on GitHub's own page color in each of its themes. "light" and "dark" name the page
 * each is for: header-dark.png is white artwork. They are trimmed to the artwork, so the README controls the space around it,
 * and the two come out the same size, so nothing moves when the theme changes.
 *
 * The wordmark is the app's own file, unaltered. Like renderOgImage.ts, this renders in Chromium through Playwright, which is
 * not a dependency of the site, and sets the type in Inter where it is installed.
 */
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as typeof import("playwright");

/** Keep in step with TAGLINE in src/site.ts, which only Astro can load (it reads import.meta.env). */
const TAGLINE = "Athlete insights, no strings attached.";

const MARGIN = 40;
/** Kept around the artwork when trimming, so no antialiased edge is cut. */
const TRIM = 4;

/** The wordmark files are named for their artwork's page the other way round: wordmark-light.svg is the white one. */
const VERSIONS = [
  { page: "light", wordmark: "wordmark-dark.svg", ink: "#201e1d" },
  { page: "dark", wordmark: "wordmark-light.svg", ink: "#ffffff" },
] as const;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 640 }, deviceScaleFactor: 2 });
for (const { page: theme, wordmark, ink } of VERSIONS) {
  const src = `data:image/svg+xml;base64,${readFileSync(here(`../../src/assets/${wordmark}`)).toString("base64")}`;
  // The tagline's box starts 6px left of the wordmark's, because a capital A at this size carries that much space of its own.
  await page.setContent(`<!doctype html><style>
    html, body { margin: 0; background: transparent; }
    img { position: absolute; left: ${MARGIN}px; top: ${MARGIN}px; height: 84px; }
    p { position: absolute; left: ${MARGIN - 6}px; top: ${MARGIN + 176}px; margin: 0; white-space: nowrap; color: ${ink};
        font: 600 104px/110px Inter, ui-sans-serif, system-ui, sans-serif; letter-spacing: -0.04em; }
  </style><img src="${src}" alt=""><p>${TAGLINE.replace(", ", ",<br>")}</p>`);
  const shot = (await page.screenshot({ omitBackground: true })).toString("base64");
  const clip = await page.evaluate(
    async ({ shot, trim }) => {
      const image = new Image();
      image.src = `data:image/png;base64,${shot}`;
      await image.decode();
      const { width, height } = image;
      const canvas = Object.assign(document.createElement("canvas"), { width, height });
      const context = canvas.getContext("2d")!;
      context.drawImage(image, 0, 0);
      const { data } = context.getImageData(0, 0, width, height);
      let left = width, top = height, right = 0, bottom = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] === 0) continue;
          left = Math.min(left, x);
          right = Math.max(right, x + 1);
          top = Math.min(top, y);
          bottom = Math.max(bottom, y + 1);
        }
      }
      const x = Math.floor(left / 2) - trim;
      const y = Math.floor(top / 2) - trim;
      return { x, y, width: Math.ceil(right / 2) + trim - x, height: Math.ceil(bottom / 2) + trim - y };
    },
    { shot, trim: TRIM },
  );
  await page.screenshot({ path: here(`../../docs/images/header-${theme}.png`), omitBackground: true, clip });
  console.log(`Wrote docs/images/header-${theme}.png, ${clip.width * 2} by ${clip.height * 2}`);
}
await browser.close();
