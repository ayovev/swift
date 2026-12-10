import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { NOT_AFFILIATED } from "../src/site";
import { SOURCES, sourceNames } from "../src/sources";

/**
 * The catalog of apps Swift reads (src/sources.ts) is one list, and four places must agree with it: the footer's
 * not-affiliated line, the FAQ's answer about other apps, the Export page's sections, and the "Reads the files" line on the
 * home and Athletes pages. Adding an app fails here until all four do. Checked on the built pages, which `npm test` builds.
 */
const DIST = fileURLToPath(new URL("../dist", import.meta.url));
if (!existsSync(DIST)) throw new Error("dist/ is missing: run `npm test`, which builds the site first.");
const page = (route: string) =>
  readFileSync(`${DIST}/${route === "/" ? "" : route + "/"}index.html`, "utf8").replace(/&#39;/g, "'").replace(/&amp;/g, "&");

describe("the apps Swift reads", () => {
  it("has unique ids and names, and exactly one required file: the workout log", () => {
    expect(new Set(SOURCES.map((s) => s.id)).size).toBe(SOURCES.length);
    expect(new Set(SOURCES.map((s) => s.name)).size).toBe(SOURCES.length);
    expect(SOURCES.filter((s) => s.required).map((s) => s.id)).toEqual(["sugarwod"]);
  });

  it("joins the names as a sentence", () => {
    expect(sourceNames()).toBe(SOURCES.map((s) => s.name).slice(0, -1).join(", ") + " and " + SOURCES.at(-1)!.name);
    expect(sourceNames([SOURCES[0]!])).toBe(SOURCES[0]!.name);
  });

  it.each(SOURCES)("names $name in the footer's not-affiliated line", ({ name }) => {
    expect(NOT_AFFILIATED).toContain(name);
  });

  it.each(SOURCES)("names $name in the FAQ's answer about other apps", ({ name }) => {
    const faq = page("faq");
    const answer = faq.slice(faq.indexOf('id="other-apps"'), faq.indexOf('id="other-apps"') + 1500);
    expect(answer).toContain(name);
  });

  it.each(SOURCES)("gives $name a row in the catalog and a section on the Export page", ({ id, name, keeps, stepsVerified }) => {
    const exp = page("export");
    expect(exp).toContain(`id="${id}"`);
    expect(exp).toContain(`href="#${id}"`);
    expect(exp).toContain(keeps);
    // Unverified steps are never printed: the row offers the file to use, not instructions.
    expect(exp).toMatch(new RegExp(`href="#${id}"[^>]*>${stepsVerified ? "How to export" : "Which file to use"}</a>`));
    expect(exp).toContain(name);
  });

  it.each(["/", "athletes"])("lists every app on %s, by name and never by logo", (route) => {
    const html = page(route);
    const start = html.indexOf("data-works-with");
    const strip = html.slice(start, html.indexOf("What each one adds", start));
    for (const s of SOURCES) expect(strip).toContain(s.name);
    expect(strip).toContain('href="/export#apps"');
    expect(strip).not.toMatch(/<img\b/);
  });

  it("never says Swift integrates with an app", () => {
    for (const route of ["/", "athletes", "export", "faq"]) expect(page(route)).not.toMatch(/integrat/i);
  });
});
