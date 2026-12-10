import { DOMAIN_LIST, DOMAIN_SHORT_LABELS } from "@/types/dashboard";
import { MODALITY_LIST, MODALITY_SHORT_LABELS } from "@/types/modality";

export const OVERVIEW_TAB = "overview";
export const WORKOUTS_TAB = "workouts";
/** Training → Lifts. Not `lifts`: that id is Progress's, kept from before its rename. */
export const LIFT_HISTORY_TAB = "lift-history";
export const BODY_COMP_TAB = "body-comp";
/** Nutrition: the MyFitnessPal file's daily totals, as a record (docs/nutrition.md). */
export const NUTRITION_TAB = "nutrition";
export const LIFTS_TAB = "lifts";
export const TIMELINE_TAB = "timeline";
/** Insights → Relative strength: each RX lift's heaviest logged load over body weight, and what moved the ratio. */
export const RELATIVE_STRENGTH_TAB = "relative-strength";
export const MOVEMENTS_TAB = "movements";
/** Insights → Protein: grams of protein per pound of body weight per counted day (docs/nutrition.md, N13). */
export const PROTEIN_TAB = "protein";
/** Insights → Intake and weight: average intake per period beside the body-weight change over the same periods (N14). */
export const INTAKE_WEIGHT_TAB = "intake-weight";
/**
 * Settings: a view reached from the header's Settings button, not a section or a tab in any row, so it is deliberately
 * not in `ALL_TABS` or `SECTIONS` (which list what the navigation shows). `onTabChange` switches to it like any other value.
 */
export const SETTINGS_TAB = "settings";
/** Reports → Progress report (docs/reports.md). The one report in the first version. */
export const REPORTS_TAB = "report-progress";
/** Reports → Training mix report. */
export const TRAINING_MIX_REPORT_TAB = "report-training-mix";
/** Reports → Body and training report. Needs an InBody file or weigh-ins. */
export const BODY_TRAINING_REPORT_TAB = "report-body-training";
/** Reports → Skills report: which movements the athlete has done as prescribed. */
export const SKILLS_REPORT_TAB = "report-skills";

export interface TabDescriptor {
  value: string;
  label: string;
  group:
    | "Overview"
    | "Workouts"
    | "Lifts"
    | "Domains"
    | "Modalities"
    | "Movements"
    | "Nutrition"
    | "Body composition"
    | "Progress"
    | "Timeline"
    | "Relative strength"
    | "Protein"
    | "Intake and weight"
    | "Reports";
}

/**
 * Every view the dashboard can show, flat. How they're grouped into
 * sections for navigation lives in SectionNav.tsx; this list is the
 * identity of each view (its value and short label), which analytics
 * (`tab_viewed`) and the tab content in Dashboard.tsx key off.
 *
 * All 28 tabs: Overview, the running Workouts list, Lifts (every lift and
 * benchmark session and every PR, for the selected range; see LiftHistoryTab), ten GPP domains, three
 * modalities, Movements (any one movement, or a family of them, across the
 * log; see MovementsTab), Nutrition — the MyFitnessPal file's daily totals, a record that relates them to nothing (see NutritionTab) — Body composition — built from a wholly separate InBody upload,
 * always present in the nav even before any InBody data is loaded (see
 * BodyCompTab) — Progress, the verdict on each lift and benchmark (see LiftsTab,
 * `lib/analytics/insights`), and Timeline, the athlete's own entries laid beside
 * those verdicts (see TimelineTab), Relative strength, each RX lift's heaviest logged load over body weight (see RelativeStrengthTab), Protein and Intake and weight, the nutrition log beside body weight (see NutritionInsightsTab), the Progress report, a printable page of those verdicts (see ReportsTab), the Training mix report, a printable page of what the training was made of (see TrainingMixTab), the Body and training report, body readings beside training (see BodyTrainingTab), and the Skills report, which movements were done as prescribed (see SkillsTab).
 */
export const ALL_TABS: TabDescriptor[] = [
  { value: OVERVIEW_TAB, label: "Overview", group: "Overview" },
  { value: WORKOUTS_TAB, label: "Workouts", group: "Workouts" },
  { value: LIFT_HISTORY_TAB, label: "Lifts", group: "Lifts" },
  ...DOMAIN_LIST.map((d) => ({
    value: `domain:${d}`,
    label: DOMAIN_SHORT_LABELS[d],
    group: "Domains" as const,
  })),
  ...MODALITY_LIST.map((m) => ({
    value: `modality:${m}`,
    label: MODALITY_SHORT_LABELS[m],
    group: "Modalities" as const,
  })),
  { value: MOVEMENTS_TAB, label: "Movements", group: "Movements" },
  { value: NUTRITION_TAB, label: "Nutrition", group: "Nutrition" },
  { value: BODY_COMP_TAB, label: "Body composition", group: "Body composition" },
  { value: LIFTS_TAB, label: "Progress", group: "Progress" },
  { value: TIMELINE_TAB, label: "Timeline", group: "Timeline" },
  { value: RELATIVE_STRENGTH_TAB, label: "Relative strength", group: "Relative strength" },
  { value: PROTEIN_TAB, label: "Protein", group: "Protein" },
  { value: INTAKE_WEIGHT_TAB, label: "Intake and weight", group: "Intake and weight" },
  { value: REPORTS_TAB, label: "Progress report", group: "Reports" },
  { value: TRAINING_MIX_REPORT_TAB, label: "Training mix report", group: "Reports" },
  { value: BODY_TRAINING_REPORT_TAB, label: "Body and training report", group: "Reports" },
  { value: SKILLS_REPORT_TAB, label: "Skills report", group: "Reports" },
];
