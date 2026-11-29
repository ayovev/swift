import { afterEach, describe, expect, it, vi } from "vitest";
import {
  analyticsPreference,
  resetAnalyticsMemory,
  setAnalyticsChoice,
} from "@/lib/analyticsPreference";

function signal(dnt: string | null, gpc?: boolean) {
  Object.defineProperty(navigator, "doNotTrack", { value: dnt, configurable: true });
  Object.defineProperty(navigator, "globalPrivacyControl", { value: gpc, configurable: true });
}

afterEach(() => {
  localStorage.removeItem("swift.analytics");
  resetAnalyticsMemory();
  signal(null, undefined);
  vi.restoreAllMocks();
});

describe("analyticsPreference", () => {
  it("is on by default, which is how the app behaved before there was a choice", () => {
    expect(analyticsPreference()).toEqual({ enabled: true, reason: "default" });
  });

  it("is off when the browser sends Do Not Track or Global Privacy Control", () => {
    signal("1");
    expect(analyticsPreference()).toEqual({ enabled: false, reason: "browser-signal" });
    signal(null, true);
    expect(analyticsPreference()).toEqual({ enabled: false, reason: "browser-signal" });
    signal("0", false);
    expect(analyticsPreference().enabled).toBe(true);
  });

  it("lets an explicit choice outrank the browser signal, either way", () => {
    signal("1");
    setAnalyticsChoice("on");
    expect(analyticsPreference()).toEqual({ enabled: true, reason: "choice" });
    signal(null);
    setAnalyticsChoice("off");
    expect(analyticsPreference()).toEqual({ enabled: false, reason: "choice" });
  });

  it("stores only 'on' or 'off', and ignores anything else in storage", () => {
    setAnalyticsChoice("off");
    expect(localStorage.getItem("swift.analytics")).toBe("off");
    localStorage.setItem("swift.analytics", "maybe");
    resetAnalyticsMemory();
    expect(analyticsPreference().reason).toBe("default");
  });

  it("keeps the choice in memory when storage throws", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("blocked");
    });
    setAnalyticsChoice("off");
    expect(analyticsPreference()).toEqual({ enabled: false, reason: "choice" });
  });
});
