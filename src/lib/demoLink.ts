/**
 * The demo link: `?demo` on the app's URL opens sample mode on load, so the marketing site's "See it with sample data"
 * lands in a working dashboard (docs/decisions/0001-marketing-site-and-app-split.md). Any value counts (`?demo`, `?demo=1`).
 *
 * `App.tsx` reads it once and honors it only when this browser has no stored workout log. Over a stored log it is ignored
 * and the athlete's own dashboard opens: sample mode's "Use your own" runs Start over without a confirmation, so a demo
 * opened on top of real data would put a one-click wipe of that data in front of someone who only meant to look.
 *
 * Sample mode stores nothing, so following the link never leaves anything behind. It is removed from the address bar
 * either way, so a reload or a bookmark does not reopen the demo.
 *
 * Analytics: the sample it opens sends `sample_data_used` with `via: "link"` (the button sends `"button"`), and nothing about
 * the link itself: no other parameter, referrer or page.
 */
export const DEMO_PARAM = "demo";

export function hasDemoParam(search: string): boolean {
  return new URLSearchParams(search).has(DEMO_PARAM);
}

/** The same URL without the demo parameter; every other parameter and the hash are kept. */
export function withoutDemoParam(href: string): string {
  const url = new URL(href);
  url.searchParams.delete(DEMO_PARAM);
  return url.pathname + url.search + url.hash;
}

/** Removes the demo parameter from the address bar without a navigation. Safe to call more than once. */
export function clearDemoParam(): void {
  if (!hasDemoParam(window.location.search)) return;
  try {
    window.history.replaceState(window.history.state, "", withoutDemoParam(window.location.href));
  } catch {
    /* A sandboxed frame can refuse replaceState; the demo still opens, the URL just keeps its parameter. */
  }
}
