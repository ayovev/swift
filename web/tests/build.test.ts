import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONTACT_EMAIL, NOT_AFFILIATED } from "../src/site";
import { SOURCE_NOTE } from "../src/sourceNote";
import { THEME_SCRIPT } from "../src/themeScript";
import { WORDMARK_TRACE } from "../src/wordmarkTrace";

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
      "/brand",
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
    for (const property of ["og:title", "og:description", "og:image", "og:image:alt", "og:url"]) {
      expect(html).toContain(`property="${property}"`);
    }
  });

  it.each(pages)("$path has one h1 and says Swift is not affiliated", ({ html }) => {
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(decode(html)).toContain(NOT_AFFILIATED);
  });

  it.each(pages)("$path links only to pages and files that exist", ({ html }) => {
    const internal = [...html.matchAll(/<a\b[^>]*\shref="(\/[^"#?]*)/g)].map((m) => m[1]!.replace(/\/$/, "") || "/");
    // A download (the Brand page's files) is a built file, not a page.
    const exists = (href: string): boolean => routes.has(href) || (/\.\w+$/.test(href) && existsSync(join(DIST, href)));
    expect(internal.filter((href) => !exists(href))).toEqual([]);
  });

  it("gives the contact address on the Contact and Privacy pages", () => {
    for (const route of ["/contact", "/privacy"]) {
      const page = pages.find((p) => routeOf(p.path) === route)!;
      expect(page.html).toContain(`href="mailto:${CONTACT_EMAIL}`);
    }
  });

  it.each(pages)("$path opens its source with the drawn mark, straight after the doctype", ({ html }) => {
    expect(html.startsWith(`<!DOCTYPE html><!--${SOURCE_NOTE}-->`)).toBe(true);
  });

  it("keeps the source note a valid comment that names where to check", () => {
    // "--" inside a comment ends or breaks it; the note would then spill onto the page as text.
    expect(SOURCE_NOTE).not.toContain("--");
    expect(SOURCE_NOTE).toContain("https://github.com/ayovev/swift");
  });

  it("draws 404 on a seven-segment display, hidden from assistive technology, and still links home", () => {
    const page = pages.find((p) => routeOf(p.path) === "/404")!;
    const svg = page.html.match(/<svg[^>]*aria-hidden="true"[^>]*>[\s\S]*?<\/svg>/)?.[0] ?? "";
    // 4, 0, 4: seven segments each, lit 4 + 6 + 4.
    expect(svg.match(/<polygon/g)).toHaveLength(21);
    expect(svg.match(/data-lit/g)).toHaveLength(14);
    expect(decode(page.html)).toContain("Page not found");
    expect(page.html).toMatch(/<a\b[^>]*href="\/"[^>]*>Go to the home page/);
  });

  it("draws every segment of the source wordmark's 5 the same shape", () => {
    // The trace is half blocks: each character is one pixel wide and two tall. Unpack it into pixels.
    const pixel = (x: number, y: number): boolean => {
      const ch = [...(WORDMARK_TRACE[Math.floor(y / 2)] ?? "")][x] ?? " ";
      return ch === "█" || (y % 2 === 0 ? ch === "▀" : ch === "▄");
    };
    // Each segment's 12 by 4 box, flat ones read across and upright ones read down, so all five should match.
    const box = (left: number, top: number, upright: boolean): string =>
      Array.from({ length: 4 }, (_, j) =>
        Array.from({ length: 12 }, (_, i) => (upright ? pixel(left + j, top + i) : pixel(left + i, top + j)) ? "#" : " ").join(""),
      ).join("|");
    const segments = [box(3, 0, false), box(0, 3, true), box(3, 14, false), box(14, 17, true), box(3, 28, false)];
    expect(segments[0]).toMatch(/#/);
    for (const segment of segments) expect(segment).toBe(segments[0]);
  });

  it("links every page from the footer, which is the site map", () => {
    const home = pages.find((p) => routeOf(p.path) === "/")!;
    const footer = /<footer[\s\S]*<\/footer>/.exec(home.html)![0];
    const linked = new Set([...footer.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]!.replace(/\/$/, "") || "/"));
    for (const route of routes) if (route !== "/" && route !== "/404") expect(linked, route).toContain(route);
  });

  it("marks the footer site map's link to the page being read, and no other", () => {
    for (const page of pages) {
      const route = routeOf(page.path);
      const footer = /<nav aria-label="Footer"[\s\S]*?<\/nav>/.exec(page.html)![0];
      const marked = [...footer.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]).filter((a) => a.includes('aria-current="page"'));
      const linked = [...footer.matchAll(/<a\b[^>]*href="([^"]*)"/g)].some((m) => m[1] === route);
      expect(marked.map((a) => /href="([^"]*)"/.exec(a)![1]), route).toEqual(linked ? [route] : []);
    }
  });

  it("animates the 404 only for a reader who has not asked for reduced motion", () => {
    const css = walk(DIST).filter((p) => p.endsWith(".css")).map((p) => readFileSync(p, "utf8")).join("\n");
    expect(css).toMatch(/animation:[^;}]*segment-on/);
    // Remove every prefers-reduced-motion: no-preference block (braces balanced); no use of the animation may remain.
    let outside = "";
    let i = 0;
    for (const m of css.matchAll(/@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{/g)) {
      outside += css.slice(i, m.index);
      let depth = 1;
      let j = m.index + m[0].length;
      for (; depth > 0 && j < css.length; j++) depth += css[j] === "{" ? 1 : css[j] === "}" ? -1 : 0;
      i = j;
    }
    outside += css.slice(i);
    expect(outside).not.toMatch(/animation:[^;}]*segment-on/);
  });

  it("is monotone: no page loads an accent stylesheet, and none is built", () => {
    for (const { html } of pages) expect(html).not.toContain("accent.css");
    expect(existsSync(join(DIST, "accent.css"))).toBe(false);
  });

  it("keeps every asset a file: no data URLs in the built CSS", () => {
    const css = walk(DIST).filter((p) => p.endsWith(".css"));
    expect(css.length).toBeGreaterThan(0);
    for (const file of css) expect(readFileSync(file, "utf8")).not.toContain("url(data:");
  });
});
