import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import type { PeriodPreset } from "@/lib/analytics/insights/period";

/**
 * What the four reports share while the dashboard is open (docs/reports.md, R-2 and R-32): the period and the athlete's name. A coach
 * assembling a block pack (Progress, Skills and Training mix for one block) sets them once, not once per report.
 *
 * It is view state, like the coach note: never stored, never synced or backed up, never sent. It lives in `Dashboard` (the four views are
 * separate lazy chunks and unmount when another is chosen) and starts over whenever the workout log is replaced, so a period or a name typed
 * for one athlete can never ride along onto the next athlete's file (R-15's reason, applied to memory).
 *
 * This file is imported by `Dashboard`, so it must stay small: React and a type, nothing from the report views.
 */
export interface ReportPeriodInput {
  preset: PeriodPreset;
  custom: { start: string; end: string };
}

export const INITIAL_PERIOD: ReportPeriodInput = { preset: "all_time", custom: { start: "", end: "" } };

/** The longest athlete name a report prints. */
export const ATHLETE_NAME_MAX = 80;

interface ReportSession {
  period: ReportPeriodInput;
  setPeriod: (next: ReportPeriodInput) => void;
  athlete: string;
  setAthlete: (next: string) => void;
}

const ReportSessionContext = createContext<ReportSession | null>(null);

/**
 * @param resetKey Anything that identifies the loaded log (the rows array). When it changes the period and the name start over.
 */
export function ReportSessionProvider({ resetKey, children }: { resetKey: unknown; children: ReactNode }) {
  const [period, setPeriod] = useState<ReportPeriodInput>(INITIAL_PERIOD);
  const [athlete, setAthlete] = useState("");
  const [seen, setSeen] = useState(resetKey);
  // Reset during render rather than in an effect, so the new file never paints once with the old file's period.
  if (!Object.is(seen, resetKey)) {
    setSeen(resetKey);
    setPeriod(INITIAL_PERIOD);
    setAthlete("");
  }
  const value = useMemo<ReportSession>(() => ({ period, setPeriod, athlete, setAthlete }), [period, athlete]);
  return <ReportSessionContext.Provider value={value}>{children}</ReportSessionContext.Provider>;
}

/** The shared session, or null when a report is rendered on its own (a test), where each report keeps its own state. */
export function useReportSession(): ReportSession | null {
  return useContext(ReportSessionContext);
}
