import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { THEME_SCRIPT } from "../src/themeScript";

/**
 * The marketing site's own CSP (vercel.json in web/). It is separate from the app's on purpose (the decision record at
 * docs/decisions/0001-marketing-site-and-app-split.md): this site may later allow a form host, but whatever it allows,
 * the app's policy is untouched. Today it allows nothing but its own origin.
 */
const vercel = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8")) as {
  headers: { headers: { key: string; value: string }[] }[];
};
const headers = vercel.headers[0]!.headers;
const csp = headers.find((h) => h.key === "Content-Security-Policy")!.value;
const directive = (name: string): string[] => new RegExp(`(?:^|; )${name} ([^;]*)`).exec(csp)![1]!.split(" ").sort();

describe("marketing site headers", () => {
  it("allows the theme script by its hash", () => {
    const hash = createHash("sha256").update(THEME_SCRIPT).digest("base64");
    expect(directive("script-src")).toEqual(["'self'", `'sha256-${hash}'`].sort());
  });

  it("allows styles from our own origin only, with no inline styles", () => {
    expect(directive("style-src")).toEqual(["'self'"]);
  });

  it("sends nothing anywhere but our own origin", () => {
    expect(directive("default-src")).toEqual(["'self'"]);
    expect(directive("connect-src")).toEqual(["'self'"]);
    expect(directive("form-action")).toEqual(["'self'"]);
    expect(directive("frame-ancestors")).toEqual(["'none'"]);
    expect(csp).not.toContain("unsafe-inline");
    expect(csp).not.toContain("unsafe-eval");
  });

  it("sends the same hardening headers as the app", () => {
    const keys = headers.map((h) => h.key).sort();
    expect(keys).toEqual(
      [
        "Content-Security-Policy",
        "Permissions-Policy",
        "Referrer-Policy",
        "Strict-Transport-Security",
        "X-Content-Type-Options",
      ].sort()
    );
  });
});
