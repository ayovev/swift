/**
 * How to get each export, shared by the app's guide (src/components/landing/ExportGuide.tsx) and the marketing site's
 * export page (web/src/pages/export.astro), so the two can never describe different paths.
 *
 * The SugarWOD steps were taken from a screen recording of the SugarWOD iPhone app, and the site's video shows the same
 * path: if SugarWOD moves Export Workouts, both need redoing. Text in **double asterisks** is a label exactly as the app
 * shows it, set in bold by `stepParts()`.
 */

/** The SugarWOD steps, all inside the app. `destination` finishes the last one: where the file goes next. */
export function sugarwodSteps(destination: string): readonly string[] {
  return [
    "Tap your profile photo at the top right, then **Account Settings**.",
    "Tap **Export Workouts**, then **Export Workouts** again to confirm.",
    `SugarWOD emails you a CSV of every workout you've logged. Save the attachment. That's the file to ${destination}.`,
  ];
}

export const INBODY_STEPS: readonly string[] = [
  "Open the InBody app and go to your result history.",
  "Tap Export or Share on a scan, and choose CSV.",
  "Include as many past scans as you want tracked.",
  "That CSV goes on the Body Comp view, once you're in the dashboard.",
];

/** A step split into plain and bold runs, in order. */
export function stepParts(step: string): { text: string; bold: boolean }[] {
  return step
    .split(/\*\*(.+?)\*\*/)
    .map((text, i) => ({ text, bold: i % 2 === 1 }))
    .filter((part) => part.text !== "");
}
