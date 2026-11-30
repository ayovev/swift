/**
 * Site-wide settings and the navigation.
 *
 * APP_URL is where the app lives. The decision record moves it to app.tryswift.io; until that move, set
 * PUBLIC_APP_URL=https://tryswift.io on the Vercel project so the links reach the app where it is today.
 */
export const APP_URL: string = (import.meta.env.PUBLIC_APP_URL ?? "https://app.tryswift.io").replace(/\/$/, "");

/**
 * Opens the app straight into sample mode. The app does not read `?demo` yet (it is the next app change in the decision
 * record); until it does, the link lands on the app's upload screen, whose "Or try it with sample data" is one click away.
 */
export const DEMO_URL = `${APP_URL}/?demo`;

/**
 * Where pilot gyms and visitors write to. Null until a real address exists: the contact page then points to GitHub issues.
 * Never put a made-up address here.
 */
export const CONTACT_EMAIL: string | null = null;

export const GITHUB_ISSUES_URL = "https://github.com/ayovev/swift/issues";

export const TAGLINE = "Training insights, no strings attached.";

/** The header's links. Every page in src/pages that a visitor should find is reachable from here or the footer. */
export const NAV = [
  { href: "/coaches", label: "For coaches" },
  { href: "/export", label: "Getting your export" },
  { href: "/privacy", label: "Privacy" },
] as const;

export const FOOTER_NAV = [
  { href: "/coaches", label: "For coaches" },
  { href: "/export", label: "Getting your export" },
  { href: "/privacy", label: "Privacy" },
  { href: "/terms", label: "Terms" },
  { href: "/contact", label: "Contact" },
] as const;

/** Printed in every page's footer. The names are other companies' trademarks; Swift reads their files and nothing more. */
export const NOT_AFFILIATED =
  "Swift is an independent project, not affiliated with or endorsed by SugarWOD, CrossFit or InBody. Their names are trademarks of their owners.";
