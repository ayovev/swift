import { useMemo, useState } from "react";
import type { ParsedRow } from "@/lib/analytics/buildDashboardData";
import { buildSkills, flattenResults, type SkillOverride } from "@/lib/analytics/skills";
import { SkillOverridesField } from "./SkillOverridesField";
import { ReportSheet } from "./ReportSheet";
import { SkillsReport } from "./SkillsReport";
import { AthleteField, CoachNoteField, PeriodControl, PeriodPrompt, ReportControls, ReportLayout, SectionCheckbox, basisText, fmtDate, useReportAthlete, useReportContext, useReportPeriod } from "./reportShared";

interface SkillsTabProps {
  /** Every parsed row, oldest first (`Insights.allRows`): the same parse as every other view, never a second `parseRows()`. */
  parsedRows: readonly ParsedRow[];
  /** YYYY-MM-DD; today unless a test says otherwise. */
  asOf?: string;
}

/**
 * The Skills report (docs/reports.md, "Skills report"): which movements the athlete has done as prescribed, and which are new in the
 * period. Needs only the SugarWOD log. A check is the log's claim (a workout flagged RX that includes the movement), never a grade.
 */
export function SkillsTab({ parsedRows, asOf }: SkillsTabProps) {
  const { today, audience, sheetAccent } = useReportContext(asOf);
  const period = useReportPeriod(today);
  const { start, end, endsToday } = period;
  const [showOpen, setShowOpen] = useState(true);
  const [note, setNote] = useState("");
  const { athlete, setAthlete } = useReportAthlete();
  // The coach's claims (docs/reports.md, "Overrides"): view state like the note, gone with the view, never stored, synced or sent.
  const [overrides, setOverrides] = useState<SkillOverride[]>([]);

  const data = useMemo(() => buildSkills(parsedRows, start, end, overrides), [parsedRows, start, end, overrides]);
  const results = useMemo(() => flattenResults(data.groups.flatMap((g) => g.results)), [data]);
  const periodLabel = start ? `${fmtDate(start)} – ${fmtDate(end)}` : `All time, through ${fmtDate(end)}`;

  return (
    <ReportLayout
      today={today}
      controls={
        <ReportControls kind="skills" audience={audience}>
          <PeriodControl
            state={period}
            today={today}
            hint="A skill counts as done when a workout with it was logged RX on or before the end. With a period, a skill first done inside it is marked New."
          />

          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-xs font-medium text-muted-foreground">Rows</legend>
            <SectionCheckbox checked={showOpen} onChange={() => setShowOpen((v) => !v)}>Show skills not yet done</SectionCheckbox>
          </fieldset>

          <AthleteField value={athlete} onChange={setAthlete} />
          {audience === "coach" ? <SkillOverridesField results={results} overrides={overrides} end={end} onChange={setOverrides} /> : null}

          {audience === "coach" ? <CoachNoteField value={note} onChange={setNote} /> : null}
        </ReportControls>
      }
    >
      <PeriodPrompt start={start}>Showing All time, so no skill is marked New. Choose a period to mark the skills first done inside it.</PeriodPrompt>
      <ReportSheet title="Skills report" period={periodLabel} audience={audience} today={today} basis={basisText(data.lastLogged, end, endsToday)} note={audience === "coach" ? note : ""} athlete={athlete} style={sheetAccent}>
        <SkillsReport data={data} showOpen={showOpen} />
      </ReportSheet>
    </ReportLayout>
  );
}
