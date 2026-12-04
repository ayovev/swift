/**
 * The comment at the top of every page's HTML source, for whoever opens view-source to check the privacy claim. It is
 * Swift's mark drawn in text: a seven-segment 5 (top, upper left, middle, lower right and bottom segments, with gaps at
 * the corners as on a real display) and its decimal point. Not mentioned anywhere on the site, on purpose.
 *
 * Plain text inside an HTML comment, so it needs no script and changes nothing in the CSP. It must never contain "--",
 * which would end or break the comment; tests/build.test.ts checks that, and that every built page starts with it.
 */
export const SOURCE_NOTE = [
  "",
  "     ━━━━━━━━",
  "   ┃",
  "   ┃",
  "   ┃",
  "     ━━━━━━━━",
  "              ┃",
  "              ┃",
  "              ┃",
  "     ━━━━━━━━    ●",
  "",
  "   You opened the source. That's the right instinct.",
  "",
  "   Swift never sends your training data anywhere. Your browser",
  "   enforces that, and the code is open so you can check:",
  "   https://github.com/ayovev/swift",
  "",
].join("\n");
