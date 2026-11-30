import { afterEach, describe, expect, it } from "vitest";
import { clearDemoParam, hasDemoParam, withoutDemoParam } from "@/lib/demoLink";

afterEach(() => {
  window.history.replaceState(null, "", "/");
});

describe("the demo link", () => {
  it("is present with or without a value, and only under its own name", () => {
    expect(hasDemoParam("?demo")).toBe(true);
    expect(hasDemoParam("?demo=1")).toBe(true);
    expect(hasDemoParam("?utm_source=site&demo")).toBe(true);
    expect(hasDemoParam("")).toBe(false);
    expect(hasDemoParam("?demonstration")).toBe(false);
    expect(hasDemoParam("?x=demo")).toBe(false);
  });

  it("is removed from a URL with every other parameter and the hash kept", () => {
    expect(withoutDemoParam("https://app.tryswift.io/?demo")).toBe("/");
    expect(withoutDemoParam("https://app.tryswift.io/?utm_source=site&demo=1#top")).toBe("/?utm_source=site#top");
  });

  it("is cleared from the address bar, and clearing twice is harmless", () => {
    window.history.replaceState(null, "", "/?demo&ref=home");
    clearDemoParam();
    expect(window.location.search).toBe("?ref=home");
    clearDemoParam();
    expect(window.location.search).toBe("?ref=home");
  });
});
