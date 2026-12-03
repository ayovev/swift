import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { accentStylesheet } from "../src/accent";
import { CONTACT_EMAIL, NOT_AFFILIATED } from "../src/site";
import { THEME_SCRIPT } from "../src/themeScript";

/**
 * Checks the built site (dist/), which `npm test` builds first. These are the promises the CSP and the decision record
 * depend on: no inline code but the one hashed script, every page readable without JavaScript, and every page carrying
 * what a link preview and a search engine read.
 */
const DIST = fileURLToPath(new URL("../dist", import.meta.url));

function walk(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });
}

if (!existsSync(DIST)) throw new Error("dist/ is missing: run `npm test`, which builds the site first.");

const pages = walk(DIST)
  .filter((p) => p.endsWith(".html"))
  .map((path) => ({ path: relative(DIST, path), html: readFileSync(path, "utf8") }));

/** The URL path a built file answers: index.html is "/", coaches/index.html is "/coaches", 404.html is "/404". */
const routeOf = (file: string): string => "/" + file.replace(/(^|\/)index\.html$/, "").replace(/\.html$/, "");
const routes = new Set(pages.map((p) => routeOf(p.path)));

const decode = (s: string): string =>
  s.replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

describe("built pages", () => {
  it("builds every page", () => {
    expect([...routes].sort()).toEqual([
      "/",
      "/404",
      "/about",
      "/athletes",
      "/coaches",
      "/contact",
      "/export",
      "/faq",
      "/pricing",
      "/privacy",
      "/terms",
      "/trust",
    ]);
  });

  it.each(pages)("$path has no inline script but the theme script, and no inline style", ({ html }) => {
    // Case-insensitive, and tolerant of anything before a closing tag's ">", because HTML is: an uppercase or oddly spaced
    // <script> or style attribute is still one, and would otherwise slip past this check.
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script[^>]*>/gi)];
    expect(scripts.map((m) => m[2])).toEqual([THEME_SCRIPT]);
    expect(html).not.toMatch(/<style\b/i);
    expect(html).not.toMatch(/\sstyle\s*=/i);
  });

  it.each(pages)("$path has a title, description, canonical URL and link preview", ({ html }) => {
    expect(html).toMatch(/<title>[^<]+ · Swift<\/title>|<title>Swift · [^<]+<\/title>/);
    const description = /<meta name="description" content="([^"]*)"/.exec(html)?.[1] ?? "";
    expect(description.length).toBeGreaterThan(40);
    expect(html).toMatch(/<link rel="canonical" href="https:\/\/tryswift\.io\//);
    for (const property of ["og:title", "og:description", "og:image", "og:url"]) {
      expect(html).toContain(`property="${property}"`);
    }
  });

  it.each(pages)("$path has one h1 and says Swift is not affiliated", ({ html }) => {
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(decode(html)).toContain(NOT_AFFILIATED);
  });

  it.each(pages)("$path links only to pages that exist", ({ html }) => {
    const internal = [...html.matchAll(/<a\b[^>]*\shref="(\/[^"#?]*)/g)].map((m) => m[1]!.replace(/\/$/, "") || "/");
    expect(internal.filter((href) => !routes.has(href))).toEqual([]);
  });

  it("gives the contact address on the Contact and Privacy pages", () => {
    for (const route of ["/contact", "/privacy"]) {
      const page = pages.find((p) => routeOf(p.path) === route)!;
      expect(page.html).toContain(`href="mailto:${CONTACT_EMAIL}`);
    }
  });

  it("serves the app's default accent, computed by the app's own palette code", () => {
    expect(readFileSync(join(DIST, "accent.css"), "utf8")).toBe(accentStylesheet());
    expect(accentStylesheet()).toMatch(/html:root \{[\s\S]*--primary: oklch\(/);
    expect(accentStylesheet()).toMatch(/html\.dark \{[\s\S]*--primary: oklch\(/);
  });

  it("keeps every asset a file: no data URLs in the built CSS", () => {
    const css = walk(DIST).filter((p) => p.endsWith(".css"));
    expect(css.length).toBeGreaterThan(0);
    for (const file of css) expect(readFileSync(file, "utf8")).not.toContain("url(data:");
  });
});
