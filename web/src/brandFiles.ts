import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import lockupInk from "../../src/assets/wordmark-dark.svg?raw";
import lockupWhite from "../../src/assets/wordmark-light.svg?raw";
import appIcon from "../../public/icon-source.svg?raw";

/**
 * The files the Brand page offers for download, served at stable addresses under /brand/ (src/pages/brand/[file].ts).
 *
 * Every one is the app's own file or is cut from it here, never a copy that could drift: the lockups and the app icon are
 * served as they are, and the mark alone is the lockup with SWIFT taken out. The repo has no mark-only file (the favicons
 * have a larger point, for 16px), and the mark files are drawn by the generator in the Swift Design System, so cutting it
 * here keeps one source. The lockup's mark sits at its left edge, 48 units wide with its point, on the 64-unit grid.
 */

const MARK_WIDTH = 48;
const GRID = 64;

/** The lockup with the wordmark's paths removed and the view cropped to the mark: the seven-segment 5 and its point. */
export function markFromLockup(lockup: string): string {
  const shapes = lockup.match(/<(?:polygon|circle)\b[^>]*\/>/g) ?? [];
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${MARK_WIDTH} ${GRID}" width="${MARK_WIDTH * 4}" height="${GRID * 4}" role="img" aria-label="Swift">` +
    shapes.join("") +
    "</svg>"
  );
}

export interface BrandFile {
  /** The file's name under /brand/, also the name it downloads as. Its extension sets the type it is served as. */
  name: string;
  body: string | Uint8Array<ArrayBuffer>;
}

/** The app icon as a 512px PNG, the app's own file. Read from disk because a binary file has no `?raw` import; the site
 * builds from web/, as `npm run build` and Vercel both run it. */
const appIconPng = (): Uint8Array<ArrayBuffer> => new Uint8Array(readFileSync(resolve(process.cwd(), "../public/icon-512.png")));

export const BRAND_FILES = [
  { name: "swift-lockup-ink.svg", body: lockupInk },
  { name: "swift-lockup-white.svg", body: lockupWhite },
  { name: "swift-mark-ink.svg", body: markFromLockup(lockupInk) },
  { name: "swift-mark-white.svg", body: markFromLockup(lockupWhite) },
  { name: "swift-app-icon.svg", body: appIcon },
  { name: "swift-app-icon-512.png", body: appIconPng() },
] as const satisfies readonly BrandFile[];

export type BrandFileName = (typeof BRAND_FILES)[number]["name"];

export const brandFileHref = (name: BrandFileName): string => `/brand/${name}`;

/**
 * The mark drawn inline for the "Please don't" examples, from the same lockup, so a misuse is shown on the real drawing.
 * `point` recolors the decimal point (the misuse), `stretch` draws it wider than it is.
 */
export function markExample({ point, stretch = false, size }: { point?: string; stretch?: boolean; size: number }): string {
  let svg = markFromLockup(lockupInk)
    .replace(/ width="\d+" height="\d+"/, ` width="${stretch ? Math.round(size * 1.6) : Math.round((size * MARK_WIDTH) / GRID)}" height="${size}"`)
    .replace(' role="img" aria-label="Swift"', ' aria-hidden="true"');
  if (stretch) svg = svg.replace("<svg ", '<svg preserveAspectRatio="none" ');
  if (point) svg = svg.replace(/(<circle\b[^>]*fill=")[^"]*"/, `$1${point}"`);
  return svg;
}
