/**
 * Site-wide settings and the navigation.
 *
 * APP_URL is where the app lives. The decision record moves it to app.tryswift.io; until that move, set
 * PUBLIC_APP_URL=https://tryswift.io on the Vercel project so the links reach the app where it is today.
 */
export const APP_URL: string = (import.meta.env.PUBLIC_APP_URL ?? "https://app.tryswift.io").replace(/\/$/, "");

/**
 * Opens the app straight into sample mode (the app's src/lib/demoLink.ts). A browser that already holds the visitor's own
 * workout log opens their dashboard instead.
 */
export const DEMO_URL = `${APP_URL}/?demo`;

/** Where pilot gyms and visitors write to: the Contact page and the privacy policy. */
export const CONTACT_EMAIL = "team@tryswift.io";

const GITHUB_URL = "https://github.com/ayovev/swift";

export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;

/**
 * The positioning line, repeated in the app (index.html, Landing.tsx, Splash.tsx's screen-reader heading, public/manifest.webmanifest),
 * the README's header image (its alt text, and the image, from scripts/renderReadmeHeader.ts) and the
 * link-preview image (scripts/renderOgImage.ts). Change them together, then run `npm run render:og` and `npm run render:readme`.
 *
 * It was "Training insights, no strings attached." until the app also read body scans and a food diary beside the log. "Training"
 * named only the log; "athlete" names the person all three files describe, and implies no cause between them. To go back, restore
 * that wording in each place above.
 */
export const TAGLINE = "Athlete insights, no strings attached.";

/**
 * What the link-preview image (src/assets/og-image.png) says, for og:image:alt: the card is mostly text, so a preview that can't
 * show it, or a reader who can't see it, still gets the message. It repeats the image's tagline and subtitle (scripts/renderOgImage.ts)
 * and names the three figures without quoting them, so the sample's numbers live in one place. Change them together.
 */
export const OG_IMAGE_ALT = `${TAGLINE} Your training log, food diary, and body scans, side by side. Below, a dark band shows three sample figures on a seven-segment display: days trained, average daily calories and body weight.`;

/**
 * The header's links. Every page in src/pages that a visitor should find is reachable from here or the footer.
 * The header holds what a first-time visitor is deciding with; About and the legal pages are in the footer.
 */
/**
 * The header's links. "Athletes" and "Coaches", not "For athletes": the wordmark beside them already says whose they are,
 * and the shorter words keep all five on one row down to about a 355px phone (Header.astro scrolls the row, fading at its edge, below that). The
 * footer uses the same words. The page titles keep the longer names, except Your data, whose page is titled with the
 * link's own words (the header, the footer and the page once called it three different things). A dropdown grouping the two was considered and
 * dropped: it would hide the "is this for me?" answer behind a hover, for only two destinations.
 */
export const NAV = [
  { href: "/athletes", label: "Athletes" },
  { href: "/coaches", label: "Coaches" },
  { href: "/pricing", label: "Pricing" },
  { href: "/trust", label: "Your data" },
  { href: "/faq", label: "FAQ" },
] as const;

/**
 * The footer's links, in four groups: what Swift is, how to start, data and the legal pages, and who's behind it (headed
 * Company; headed Swift, it repeated the wordmark beside it). Every page in src/pages appears here, so the footer is also
 * the site map. Labels are short enough to stay on one line in a two-column phone grid (hence "Export guide", the home
 * page's own words for it). External links (the app) say so in `external`.
 */
export const FOOTER_GROUPS = [
  {
    title: "Product",
    links: [
      { href: "/athletes", label: "Athletes" },
      { href: "/coaches", label: "Coaches" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Get started",
    links: [
      { href: "/export", label: "Export guide" },
      { href: DEMO_URL, label: "Sample data", external: true },
      { href: APP_URL, label: "Open Swift", external: true },
    ],
  },
  {
    title: "Data and legal",
    links: [
      { href: "/trust", label: "Your data" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
  {
    title: "Company",
    links: [
      { href: "/about", label: "About" },
      { href: "/faq", label: "FAQ" },
      { href: "/brand", label: "Brand" },
      { href: "/contact", label: "Contact" },
    ],
  },
] as const;

/**
 * Where Swift is elsewhere, shown as a row of icons under the footer's tagline (Footer.astro) rather than as a link in a
 * group: GitHub sat in Company, and an X page joined it. `icon` names the glyph Footer.astro draws, so a new entry needs one there.
 */
export const SOCIAL_LINKS = [
  { href: "https://x.com/_tryswift", label: "Swift on X", icon: "x" },
  { href: GITHUB_URL, label: "Swift on GitHub", icon: "github" },
] as const;

/** Printed in every page's footer. The names are other companies' trademarks; Swift reads their files and nothing more. */
export const NOT_AFFILIATED =
  "Swift is an independent project, not affiliated with or endorsed by SugarWOD, CrossFit, InBody, MyFitnessPal or Cal AI. Their names are trademarks of their owners.";
