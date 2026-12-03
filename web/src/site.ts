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

export const GITHUB_URL = "https://github.com/ayovev/swift";

export const GITHUB_ISSUES_URL = `${GITHUB_URL}/issues`;

export const TAGLINE = "Training insights, no strings attached.";

/**
 * The header's links. Every page in src/pages that a visitor should find is reachable from here or the footer.
 * The header holds what a first-time visitor is deciding with; About and the legal pages are in the footer.
 */
export const NAV = [
  { href: "/athletes", label: "For athletes" },
  { href: "/coaches", label: "For coaches" },
  { href: "/pricing", label: "Pricing" },
  { href: "/trust", label: "Your data" },
  { href: "/faq", label: "FAQ" },
] as const;

/**
 * The footer's links, in four groups: what Swift is, how to start, how data is handled, and who's behind it. Every page
 * in src/pages appears here, so the footer is also the site map. External links (the app, GitHub) say so in `external`.
 */
export const FOOTER_GROUPS = [
  {
    title: "Product",
    links: [
      { href: "/athletes", label: "For athletes" },
      { href: "/coaches", label: "For coaches" },
      { href: "/pricing", label: "Pricing" },
    ],
  },
  {
    title: "Get started",
    links: [
      { href: "/export", label: "Getting your export" },
      { href: DEMO_URL, label: "Sample data", external: true },
      { href: APP_URL, label: "Open Swift", external: true },
    ],
  },
  {
    title: "Your data",
    links: [
      { href: "/trust", label: "How it's handled" },
      { href: "/privacy", label: "Privacy" },
      { href: "/terms", label: "Terms" },
    ],
  },
  {
    title: "Swift",
    links: [
      { href: "/about", label: "About" },
      { href: "/faq", label: "FAQ" },
      { href: "/contact", label: "Contact" },
      { href: GITHUB_URL, label: "GitHub", external: true },
    ],
  },
] as const;

/** Printed in every page's footer. The names are other companies' trademarks; Swift reads their files and nothing more. */
export const NOT_AFFILIATED =
  "Swift is an independent project, not affiliated with or endorsed by SugarWOD, CrossFit or InBody. Their names are trademarks of their owners.";
