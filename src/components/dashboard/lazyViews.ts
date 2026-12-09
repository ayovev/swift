import { lazyComponent } from "@/components/ui/lazyComponent";

/**
 * The dashboard's views, fetched on demand (`lazyComponent`), except Overview, which is the page everyone lands on and
 * stays in the main chunk. Splitting them keeps the first load to what Overview needs; it is not a way to make a
 * view slower to open, which is what `preloadViews()` is for.
 *
 * A view that is already fetched renders at once, as a static import would
 * (see lazyComponent.tsx for why plain `React.lazy` does not), so after the page has settled `preloadViews()` fetches the rest, in the
 * background and idle time, never ahead of anything on screen. A name is added here once, and Dashboard.tsx renders it
 * inside a `<Suspense>`. tests/lazySplit.test.ts fails if one of these is imported statically again.
 */
const workouts = lazyComponent(() => import("./WorkoutsTab").then((m) => ({ default: m.WorkoutsTab })));
const liftHistory = lazyComponent(() => import("./LiftHistoryTab").then((m) => ({ default: m.LiftHistoryTab })));
const domain = lazyComponent(() => import("./DomainTab").then((m) => ({ default: m.DomainTab })));
const modality = lazyComponent(() => import("./ModalityTab").then((m) => ({ default: m.ModalityTab })));
const movements = lazyComponent(() => import("./MovementsTab").then((m) => ({ default: m.MovementsTab })));
const bodyComp = lazyComponent(() => import("./BodyCompTab").then((m) => ({ default: m.BodyCompTab })));
const nutrition = lazyComponent(() => import("./NutritionTab").then((m) => ({ default: m.NutritionTab })));
const progress = lazyComponent(() => import("./LiftsTab").then((m) => ({ default: m.LiftsTab })));
const reports = lazyComponent(() => import("@/components/reports/ReportsTab").then((m) => ({ default: m.ReportsTab })));
const trainingMixReport = lazyComponent(() => import("@/components/reports/TrainingMixTab").then((m) => ({ default: m.TrainingMixTab })));
const bodyTrainingReport = lazyComponent(() => import("@/components/reports/BodyTrainingTab").then((m) => ({ default: m.BodyTrainingTab })));
const skillsReport = lazyComponent(() => import("@/components/reports/SkillsTab").then((m) => ({ default: m.SkillsTab })));
const relativeStrength = lazyComponent(() => import("./RelativeStrengthTab").then((m) => ({ default: m.RelativeStrengthTab })));
// Two views from one module: they share its period control and readings, so they share a chunk.
const protein = lazyComponent(() => import("./NutritionInsightsTab").then((m) => ({ default: m.ProteinTab })));
const intakeWeight = lazyComponent(() => import("./NutritionInsightsTab").then((m) => ({ default: m.IntakeWeightTab })));
const timeline = lazyComponent(() => import("./TimelineTab").then((m) => ({ default: m.TimelineTab })));

export const WorkoutsTab = workouts.Component;
export const LiftHistoryTab = liftHistory.Component;
export const DomainTab = domain.Component;
export const ModalityTab = modality.Component;
export const MovementsTab = movements.Component;
export const BodyCompTab = bodyComp.Component;
export const NutritionTab = nutrition.Component;
export const LiftsTab = progress.Component;
export const TimelineTab = timeline.Component;
export const RelativeStrengthTab = relativeStrength.Component;
export const ProteinTab = protein.Component;
export const IntakeWeightTab = intakeWeight.Component;
export const ReportsTab = reports.Component;
export const TrainingMixTab = trainingMixReport.Component;
export const BodyTrainingTab = bodyTrainingReport.Component;
export const SkillsTab = skillsReport.Component;

const ALL = [workouts, liftHistory, domain, modality, movements, nutrition, bodyComp, progress, timeline, reports, trainingMixReport, bodyTrainingReport, skillsReport, relativeStrength, protein, intakeWeight];

let preloading = false;

/**
 * Fetch every view's chunk, once, when the browser is idle. Failures are ignored on purpose: a view that did not
 * preload is simply fetched when it is opened, and a failure there reaches the app's error boundary like any other.
 */
export function preloadViews(): void {
  if (preloading) return;
  preloading = true;
  const run = () => {
    for (const view of ALL) view.preload();
  };
  if (typeof requestIdleCallback === "function") requestIdleCallback(run, { timeout: 3000 });
  else setTimeout(run, 500);
}
