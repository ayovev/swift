import { useMemo, useState } from "react";
import { useChartView } from "@/components/dashboard/charts/ChartTable";
import type { ParsedRow } from "@/lib/analytics/buildDashboardData";
import { buildTrainingMix } from "@/lib/analytics/trainingMix";
import { ReportSheet } from "./ReportSheet";
import { TrainingMixReport, type TrainingMixSections } from "./TrainingMixReport";
import { AthleteField, ChartViewControl, CoachNoteField, PeriodControl, ReportControls, ReportLayout, SectionCheckbox, basisText, fmtDate, useReportAthlete, useReportContext, useReportPeriod } from "./reportShared";

interface TrainingMixTabProps {
  /** Every parsed row, oldest first (`Insights.allRows`): the same parse as every other view, never a second `parseRows()`. */
  parsedRows: readonly ParsedRow[];
  /** YYYY-MM-DD; today unless a test says otherwise. */
  asOf?: string;
}

/**
 * The Training mix report (docs/reports.md): how much was trained and what it was made of, for a period. Needs only the SugarWOD log. It
 * is built on the Training views' own builders over the period's rows (`trainingMix.ts`), so it never disagrees with them. Charts follow
 * the app's chart-or-table preference, so a table twin is one switch away and prints when chosen.
 */
export function TrainingMixTab({ parsedRows, asOf }: TrainingMixTabProps) {
  const { today, audience, sheetAccent } = useReportContext(asOf);
  const period = useReportPeriod(today);
  const { start, end, endsToday } = period;
  const [sections, setSections] = useState<TrainingMixSections>({ days: true, mix: true, domains: true, movements: true });
  const [note, setNote] = useState("");
  const { athlete, setAthlete } = useReportAthlete();
  const [view] = useChartView();

  const data = useMemo(() => buildTrainingMix(parsedRows, start, end), [parsedRows, start, end]);
  const periodLabel = start ? `${fmtDate(start)} – ${fmtDate(end)}` : `All time, through ${fmtDate(end)}`;
  const toggle = (key: keyof TrainingMixSections) => setSections((s) => ({ ...s, [key]: !s[key] }));

  return (
    <ReportLayout
      controls={
        <ReportControls kind="training-mix" audience={audience}>
          <PeriodControl state={period} today={today} hint="The period is the report's own: it does not follow the Training date range. All time covers every workout up to today." />

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-medium text-muted-foreground">Sections</legend>
            <SectionCheckbox checked={sections.days} onChange={() => toggle("days")}>Days trained per month</SectionCheckbox>
            <SectionCheckbox checked={sections.mix} onChange={() => toggle("mix")}>M/W/G split per month</SectionCheckbox>
            <SectionCheckbox checked={sections.domains} onChange={() => toggle("domains")}>The ten domains</SectionCheckbox>
            <SectionCheckbox checked={sections.movements} onChange={() => toggle("movements")}>Most-used movements</SectionCheckbox>
          </fieldset>

          <ChartViewControl />

          <AthleteField value={athlete} onChange={setAthlete} />
          {audience === "coach" ? <CoachNoteField value={note} onChange={setNote} /> : null}
        </ReportControls>
      }
    >
      <ReportSheet title="Training mix report" period={periodLabel} audience={audience} today={today} basis={basisText(data.lastLogged, end, endsToday)} note={audience === "coach" ? note : ""} athlete={athlete} style={sheetAccent}>
        <TrainingMixReport data={data} sections={sections} view={view} />
      </ReportSheet>
    </ReportLayout>
  );
}
