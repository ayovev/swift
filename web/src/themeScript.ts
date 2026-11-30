/**
 * The site's one inline script, run before first paint so a dark-mode visitor never sees a flash of the light page.
 * It follows the system setting only: the app's stored theme preference belongs to the app's origin.
 *
 * The CSP allows it by hash (vercel.json). Change a character here and `tests/headers.test.ts` fails until the hash
 * in vercel.json is updated to match. Without JavaScript the page renders in light mode.
 */
export const THEME_SCRIPT =
  '(function(){try{var m=window.matchMedia("(prefers-color-scheme: dark)");var a=function(){document.documentElement.classList.toggle("dark",m.matches)};a();m.addEventListener("change",a)}catch(e){}})();';
