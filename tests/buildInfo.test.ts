/**
 * The build's commit (src/lib/buildInfo.ts), shown in Settings → Privacy so the live site can be tied to its source.
 * The values come from Vercel's build environment and go into a URL, so anything that doesn't look like a full commit
 * or a repository name is refused rather than linked.
 */
import { describe, expect, it } from "vitest";
import { buildSource, currentBuildSource, SOURCE_URL } from "@/lib/buildInfo";

const SHA = "34a31b5c0ffee0123456789abcdef0123456789a";

describe("buildSource", () => {
  it("links a full commit to its page on GitHub", () => {
    expect(buildSource({ commit: SHA, owner: "ayovev", slug: "swift" })).toEqual({
      commit: SHA,
      short: "34a31b5",
      url: `https://github.com/ayovev/swift/commit/${SHA}`,
    });
  });

  it("uses the repository Vercel built from, so a fork links to its own commits", () => {
    expect(buildSource({ commit: SHA, owner: "someone", slug: "swift-fork" })?.url).toBe(
      `https://github.com/someone/swift-fork/commit/${SHA}`
    );
  });

  it("falls back to the upstream repository when the build names none", () => {
    expect(buildSource({ commit: SHA, owner: "", slug: "" })?.url).toBe(`${SOURCE_URL}/commit/${SHA}`);
  });

  it("refuses anything that is not a full commit", () => {
    for (const commit of ["", "34a31b5", `${SHA}0`, "not-a-commit-not-a-commit-not-a-commit-x", `${SHA.slice(0, 39)}/`]) {
      expect(buildSource({ commit, owner: "ayovev", slug: "swift" })).toBeNull();
    }
  });

  it("never puts a path or a host into the link through the repository name", () => {
    const url = buildSource({ commit: SHA, owner: "../evil", slug: "x/y" })?.url;
    expect(url).toBe(`${SOURCE_URL}/commit/${SHA}`);
  });

  it("has no commit outside a Vercel build, which is how the suite runs", () => {
    expect(currentBuildSource()).toBeNull();
  });
});
