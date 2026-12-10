/**
 * The apps whose export files Swift reads: the one list the site's catalog is built from.
 *
 * "Reads", never "integrates with": Swift holds no connection, login or API key for any of these apps. The athlete exports a
 * file from the app and Swift reads it in the browser, which is the privacy promise, so the wording must not suggest more.
 * Names only, never the companies' logos: a row of logos reads as partners, and the footer says Swift is not affiliated with
 * any of them (NOT_AFFILIATED in site.ts, which a test holds to this list). Each app gets the glyph of the app's own section
 * for what it adds (SourceGlyph.astro), so the site stays monotone.
 *
 * An app goes on this list only once the app can read its file: a parser in src/lib/csv/, a dataset, its row in Settings. The
 * catalog promises what works today. Adding one here also needs its section on the Export page (src/pages/export.astro, keyed by
 * `id`), its name in NOT_AFFILIATED and in the FAQ's answer about other apps; tests/sources.test.ts fails until all four agree.
 */

export type SourceKind = "workouts" | "body" | "food";

export interface Source {
  /** The anchor of the app's section on the Export page. */
  id: string;
  /** The company's own spelling of the app's name. */
  name: string;
  kind: SourceKind;
  /** What the file is, in the athlete's words. */
  file: string;
  /** What it adds to Swift, one line. */
  adds: string;
  /** Only the workout log is needed: the dashboard is built from it. */
  required: boolean;
  /** What Swift keeps from the file, so the catalog says it before anyone has to ask. */
  keeps: string;
  /**
   * Whether the export steps have been followed on a real account. Unverified steps are never printed: the Export page names
   * the file and nothing it can't vouch for.
   */
  stepsVerified: boolean;
}

export const SOURCES: readonly Source[] = [
  {
    id: "sugarwod",
    name: "SugarWOD",
    kind: "workouts",
    file: "Your workout log",
    adds: "Every workout, lift, benchmark and PR you've logged. The dashboard is built from it.",
    required: true,
    keeps: "The log as exported. Your notes show beside each workout but never feed a chart or verdict.",
    stepsVerified: true,
  },
  {
    id: "inbody",
    name: "InBody",
    kind: "body",
    file: "Your scans",
    adds: "Body weight, lean mass and fat mass beside your training.",
    required: false,
    keeps: "The scans as exported. Swift reads each scan's date, weight, muscle and fat.",
    stepsVerified: true,
  },
  {
    id: "myfitnesspal",
    name: "MyFitnessPal",
    kind: "food",
    file: "Your food diary",
    adds: "Each day's calories, protein, carbohydrate and fat.",
    required: false,
    keeps: "Only each day's totals. Foods, meal names, times and notes are discarded as the file is read.",
    stepsVerified: false,
  },
  {
    id: "cal-ai",
    name: "Cal AI",
    kind: "food",
    file: "Your food diary, as its PDF report",
    adds: "Each day's calories, protein, carbohydrate and fat.",
    required: false,
    keeps: "Only each day's totals. Foods, times and the details on the report's first pages are discarded as the PDF is read.",
    stepsVerified: false,
  },
];

/** "SugarWOD, InBody, MyFitnessPal and Cal AI": the names in a sentence. */
export function sourceNames(sources: readonly Source[] = SOURCES): string {
  const names = sources.map((s) => s.name);
  return names.length < 2 ? (names[0] ?? "") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}
