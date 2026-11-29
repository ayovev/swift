/**
 * Whether this browser sends anonymous usage events (see `posthog.ts`, which is the one reader).
 *
 * A per-device preference on its own `localStorage` key, like the theme and the audience: never in IndexedDB, never a
 * `SyncDataset`, never in a backup. Resolution order:
 *   1. an explicit choice made in Settings (on or off) always wins;
 *   2. otherwise a browser privacy signal (Do Not Track, Global Privacy Control) means off;
 *   3. otherwise on, which is how the app behaved before there was a choice.
 *
 * Every storage access is wrapped: private browsing must never break the app, and with no storage the choice
 * lives in memory for the session. The only thing stored is "on" or "off", never anything about the athlete.
 */

const KEY = "swift.analytics";

export type AnalyticsChoice = "on" | "off";

/** Why analytics is on or off: what Settings says next to the switch. */
export type AnalyticsReason = "choice" | "browser-signal" | "default";

export interface AnalyticsPreference {
  enabled: boolean;
  reason: AnalyticsReason;
}

let memory: AnalyticsChoice | null = null;

function readChoice(): AnalyticsChoice | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw === "on" || raw === "off") return raw;
    return memory;
  } catch {
    return memory;
  }
}

/** True when the browser asks sites not to track it. `doNotTrack` is "1" in most browsers, "yes" in some older ones. */
export function browserPrivacySignal(): boolean {
  if (typeof navigator === "undefined") return false;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  const dnt = nav.doNotTrack;
  return dnt === "1" || dnt === "yes" || nav.globalPrivacyControl === true;
}

export function analyticsPreference(): AnalyticsPreference {
  const choice = readChoice();
  if (choice) return { enabled: choice === "on", reason: "choice" };
  if (browserPrivacySignal()) return { enabled: false, reason: "browser-signal" };
  return { enabled: true, reason: "default" };
}

export function setAnalyticsChoice(choice: AnalyticsChoice): void {
  memory = choice;
  try {
    localStorage.setItem(KEY, choice);
  } catch {
    /* in memory for this session */
  }
}

/** Test seam: forget the in-memory fallback. */
export function resetAnalyticsMemory(): void {
  memory = null;
}
