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

export const GITHUB_ISSUES_URL = "https://github.com/ayovev/swift/issues";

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

export const FOOTER_NAV = [
  { href: "/athletes", label: "For athletes" },
  { href: "/coaches", label: "For coaches" },
  { href: "/export", label: "Getting your export" },
  { href: "/pricing", label: "Pricing" },
  { href: "/faq", label: "FAQ" },
  { href: "/about", label: "About" },
  { href: "/trust", label: "How your data is handled" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/contact", label: "Contact" },
] as const;

/** Printed in every page's footer. The names are other companies' trademarks; Swift reads their files and nothing more. */
export const NOT_AFFILIATED =
  "Swift is an independent project, not affiliated with or endorsed by SugarWOD, CrossFit or InBody. Their names are trademarks of their owners.";
