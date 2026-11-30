import { DEFAULT_ACCENT, accentCssVars, getSwatch } from "../../src/lib/theme/palette";

/**
 * The app's default accent as a stylesheet, for light mode and for dark mode, computed by the app's own palette code.
 * The app writes the athlete's chosen accent to :root at run time; this site has no chooser, so it uses the default.
 *
 * The selectors are one step more specific than index.css's `:root` and `.dark`, so they win whatever order the two
 * stylesheets load in.
 */
export function accentStylesheet(): string {
  const swatch = getSwatch(DEFAULT_ACCENT);
  const block = (selector: string, vars: Record<string, string>) =>
    `${selector} {\n${Object.entries(vars)
      .map(([name, value]) => `  ${name}: ${value};`)
      .join("\n")}\n}\n`;
  return block("html:root", accentCssVars(swatch, "light")) + block("html.dark", accentCssVars(swatch, "dark"));
}
