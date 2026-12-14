import { createContext, useContext, useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import dayjs from "dayjs";
import { ChevronDown, Printer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { SegmentedControl } from "@/components/dashboard/SegmentedControl";
import { ChartViewToggle } from "@/components/dashboard/charts/ChartTable";
import { readAudience, type Audience } from "@/lib/audience";
import { PERIOD_OPTIONS, type PeriodPreset } from "@/lib/analytics/insights/period";
import { reportPeriod } from "@/lib/analytics/insights/reportPeriod";
import { capture, type ReportKind } from "@/lib/posthog";
import { accentCssVars } from "@/lib/theme/palette";
import { useTheme } from "@/lib/theme/useTheme";
import { cn } from "@/lib/utils";
import { COACH_NOTE_MAX } from "./reportNote";
import { ATHLETE_NAME_MAX, INITIAL_PERIOD, useReportSession, type ReportPeriodInput } from "./reportSession";

/**
 * What every report's view shares (docs/reports.md): the report date and audience, the period control, the coach note, and the print
 * button. A report's own view adds its sections and its sheet body; nothing here knows what a report prints.
 */

export const fmtDate = (iso: string): string => dayjs(iso).format("MMM D, YYYY");

/**
 * How a Timeline entry's kind reads on a sheet. The Timeline's own labels ("Something I changed") are first person; a sheet is read by a
 * coach, an athlete or a training partner, so it says only what kind of entry it is (R-35).
 */
export const REPORT_INITIATION_LABEL: Record<"changed" | "happened", string> = { changed: "Changed", happened: "Happened" };

/**
 * The charts-or-tables setting for a report's controls panel: the app's one Chart / Table control (`ChartViewToggle`) with a label and a
 * line saying what it covers, because in a panel it is a labeled setting. The sheet below changes as it is switched.
 */
export function ChartViewControl() {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-xs font-medium text-muted-foreground">Display</span>
      <ChartViewToggle className="self-start" alwaysLabeled />
      <span className="text-xs text-muted-foreground">Applies to every chart, here and elsewhere in Swift. Charts and tables print as shown.</span>
    </div>
  );
}

/** The report date (today, unless a test says otherwise), the audience, and the sheet's light-mode accent. */
export function useReportContext(asOf?: string): { today: string; audience: Audience; sheetAccent: CSSProperties } {
  const today = useMemo(() => asOf ?? dayjs().format("YYYY-MM-DD"), [asOf]);
  const audience = useMemo(() => readAudience() ?? "athlete", []);
  const { swatch } = useTheme();
  // The sheet is always the light page: the app's accent, with its light-mode roles.
  const sheetAccent = useMemo(() => accentCssVars(swatch, "light") as CSSProperties, [swatch]);
  return { today, audience, sheetAccent };
}

/**
 * The period a report covers. It uses the app's one set of presets (tests/presets.test.ts), is not the Training range and is not
 * stored (R-15). Inside the dashboard it is shared by all four reports (`reportSession.tsx`, R-2), so choosing it once serves every
 * report; rendered on its own, a report keeps its own. An invalid custom period is reported as all time until it is fixed, with the
 * reason shown beside the control.
 */
export function useReportPeriod(today: string, initial: PeriodPreset = "all_time") {
  const session = useReportSession();
  const [local, setLocal] = useState<ReportPeriodInput>({ ...INITIAL_PERIOD, preset: initial });
  const { preset, custom } = session ? session.period : local;
  const set = session ? session.setPeriod : setLocal;
  const setPreset = (next: PeriodPreset) => set({ preset: next, custom });
  const setCustom = (next: { start: string; end: string }) => set({ preset, custom: next });
  const chosen = reportPeriod(preset, today, custom);
  const invalid = chosen === "invalid";
  const period = chosen === "invalid" ? { start: null, end: today } : chosen;
  return { preset, setPreset, custom, setCustom, invalid, start: period.start, end: period.end, endsToday: period.end === today };
}

/** The athlete's name for the report header: shared by the four reports inside the dashboard (R-32), view state like the coach note. */
export function useReportAthlete(): { athlete: string; setAthlete: (v: string) => void } {
  const session = useReportSession();
  const [local, setLocal] = useState("");
  return session ? { athlete: session.athlete, setAthlete: session.setAthlete } : { athlete: local, setAthlete: setLocal };
}

export type ReportPeriodState = ReturnType<typeof useReportPeriod>;

/** The footer's basis: the log's last day, and where the report stops when that is not today. */
export function basisText(lastLogged: string | null, end: string, endsToday: boolean): string {
  return `${lastLogged ? `Workout log through ${fmtDate(lastLogged)}.` : "Workout log is empty."}${endsToday ? "" : ` Report covers through ${fmtDate(end)}.`}`;
}

/**
 * The period control's fields. Inside the dashboard they are drawn once, above the panel and the sheet (`ReportScope`, R-65), because the
 * period is shared by all four reports; rendered on its own (a test), a report keeps them in its own panel through `PeriodControl`.
 */
function PeriodFields({ state, today, hint }: { state: ReportPeriodState; today: string; hint?: string }) {
  const ids = { from: useId(), to: useId() };
  const { preset, setPreset, custom, setCustom, invalid } = state;
  return (
    // Full width on a phone: it is a shrink-to-fit item in the scope row, and the equal-cell grid inside it can only be as wide as this is.
    <div className="flex flex-col gap-2 max-sm:w-full">
      <span id="report-period-label" className="text-xs font-medium text-muted-foreground">Period, for all four reports</span>
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedControl value={preset} onChange={setPreset} options={PERIOD_OPTIONS} ariaLabel="Period, for all four reports" wrap evenOnPhone />
        {preset === "custom" ? (
          <div className="flex flex-wrap items-center gap-3 text-sm text-muted-foreground">
            <label className="flex items-center gap-1.5" htmlFor={ids.from}>
              From
              <input
                id={ids.from}
                type="date"
                max={today}
                value={custom.start}
                onChange={(e) => setCustom({ ...custom, start: e.target.value })}
                aria-invalid={invalid}
                className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
              />
            </label>
            <label className="flex items-center gap-1.5" htmlFor={ids.to}>
              To
              <input
                id={ids.to}
                type="date"
                max={today}
                value={custom.end}
                onChange={(e) => setCustom({ ...custom, end: e.target.value })}
                aria-invalid={invalid}
                className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
              />
            </label>
          </div>
        ) : null}
      </div>
      {invalid ? <p role="alert" className="text-sm text-destructive">The start must be before the end, and the end cannot be after today.</p> : null}
      {/* Custom with a date missing is all time (`reportPeriod`); without this line the segment reads as chosen while the sheet says otherwise. */}
      {preset === "custom" && !invalid && (custom.start === "" || custom.end === "") ? (
        <p role="status" data-testid="period-incomplete" className="text-sm text-muted-foreground">Choose both dates. Until then the report covers all time.</p>
      ) : null}
      {hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

/**
 * A report panel's period slot. In the dashboard the period itself is above (`ReportScope`), so the panel keeps only what the period means for
 * this report; on its own, a report shows the whole control.
 */
export function PeriodControl({ state, today, hint }: { state: ReportPeriodState; today: string; hint: string }) {
  const shared = useReportSession() !== null;
  if (!shared) return <PeriodFields state={state} today={today} hint={hint} />;
  return (
    <div className="flex flex-col gap-1" data-testid="report-period-note">
      <span className="text-xs font-medium text-muted-foreground">Period in this report</span>
      <p className="text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

/** The coach's note, for the coach audience only. Plain text, never stored (R-4): it is gone when the view is. */
export function CoachNoteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const ids = { note: useId(), count: useId() };
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={ids.note} className="text-xs font-medium text-muted-foreground">Coach note (printed at the end of the report)</label>
      <textarea
        id={ids.note}
        value={value}
        maxLength={COACH_NOTE_MAX}
        onChange={(e) => onChange(e.target.value)}
        aria-describedby={ids.count}
        rows={3}
        className="w-full max-w-xl rounded-md border border-border bg-background px-2 py-1.5 text-sm"
      />
      <span id={ids.count} className="text-xs text-muted-foreground">{value.length} of {COACH_NOTE_MAX} characters. Not saved: it is gone when you leave this page.</span>
    </div>
  );
}

/** The athlete's name, printed under the report's title. Optional, plain text, never stored; shared by the four reports (R-32). */
function AthleteInput({ value, onChange, className }: { value: string; onChange: (v: string) => void; className?: string }) {
  const id = useId();
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-xs font-medium text-muted-foreground">Athlete name (printed under the title)</label>
      <input
        id={id}
        type="text"
        value={value}
        maxLength={ATHLETE_NAME_MAX}
        onChange={(e) => onChange(e.target.value)}
        autoComplete="off"
        className="w-full rounded-md border border-border bg-background px-2 py-1.5 text-sm"
      />
      <span className="text-xs text-muted-foreground">Optional. Not saved: it is gone when you leave Reports or replace the log.</span>
    </div>
  );
}

/** A report panel's athlete slot: nothing in the dashboard, where the name is set once above (`ReportScope`); the field itself on its own. */
export function AthleteField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  if (useReportSession() !== null) return null;
  return <AthleteInput value={value} onChange={onChange} />;
}

/**
 * What all four reports share, set once above the panel and the sheet (R-65): the period and the athlete's name. They were repeated in every
 * report's panel, which made the panel long, put Print and the sections lower, and read as per-report settings when they are not. Rendered
 * only inside the dashboard, where the session exists.
 */
export function ReportScope({ today, collapsed = false, id }: { today: string; collapsed?: boolean; id?: string }) {
  const session = useReportSession();
  const period = useReportPeriod(today);
  const { athlete, setAthlete } = useReportAthlete();
  if (!session) return null;
  return (
    <section {...(id ? { id } : {})} aria-label="Settings for all four reports" data-testid="report-scope" className={cn("flex flex-wrap items-start gap-x-10 gap-y-4 border-b border-border pb-4 print:hidden", collapsed && "max-lg:hidden")}>
      <PeriodFields state={period} today={today} />
      <AthleteInput value={athlete} onChange={setAthlete} className="w-full sm:w-64" />
    </section>
  );
}

/**
 * A report section's on/off switch: the app's own `Checkbox` (a 24 by 24 target), with its label. A switch that cannot apply (no period,
 * no entries) shows unticked as well as disabled, because a grayed tick reads as "on" and the section is not printed.
 */
export function SectionCheckbox({ checked, onChange, disabled = false, className, children }: { checked: boolean; onChange: () => void; disabled?: boolean; className?: string; children: ReactNode }) {
  const id = useId();
  return (
    <div className={cn("flex items-center gap-2 text-sm", className)}>
      <Checkbox id={id} checked={checked && !disabled} onCheckedChange={onChange} disabled={disabled} />
      <label htmlFor={id} className={disabled ? "text-muted-foreground" : undefined}>{children}</label>
    </div>
  );
}

/** Opens the print dialog and records only which report was generated and for whom: never the period, the sections, the note or anything from the log. */
export function PrintRow({ kind, audience, note }: { kind: ReportKind; audience: Audience; note?: string }) {
  const print = () => {
    capture({ name: "report_generated", props: { report_kind: kind, audience } });
    window.print();
  };
  return (
    <>
      {note ? <p className="text-xs text-muted-foreground">{note}</p> : null}
      <Button type="button" onClick={print} className="w-full @md:w-auto @md:self-start">
        <Printer className="size-4" aria-hidden="true" />
        Print or save as PDF
      </Button>
      <span className="text-xs text-muted-foreground">The report is built in this browser and goes nowhere until you save it.</span>
    </>
  );
}

/**
 * The page of a report's view (R-33): the controls and the sheet side by side from `lg`, so a change shows where it is made, with the
 * controls sticky and Print inside them. Narrower than that they stack, controls first. In print only the sheet is left.
 */
export function ReportLayout({ controls, today, children }: { controls: ReactNode; today: string; children: ReactNode }) {
  // Below `lg` the settings (the period, the name, the sections) fold behind one button, closed on arrival, so the sheet is a screen away and not
  // four (R-66). From `lg` they are always shown, and nothing here changes. The state is a plain boolean: nothing about it is stored.
  const [open, setOpen] = useState(false);
  const ids = { scope: useId(), body: useId() };
  const settings = useMemo(() => ({ open, bodyId: ids.body }), [open, ids.body]);
  return (
    <SettingsDisclosure.Provider value={settings}>
      <div className="flex flex-col gap-6">
        <SettingsToggle today={today} open={open} onToggle={() => setOpen((o) => !o)} controlsIds={`${ids.scope} ${ids.body}`} />
        <ReportScope today={today} collapsed={!open} id={ids.scope} />
        <div className="flex flex-col gap-6 lg:grid lg:grid-cols-[17rem_minmax(0,1fr)] lg:items-start lg:gap-8">
          {controls}
          {/* On screen from `sm` the sheet lies on a tinted surround, so it reads as a page; a phone keeps the width, and paper has no surround (R-61). */}
          <div className="flex min-w-0 flex-col gap-3 sm:rounded-lg sm:bg-muted/60 sm:p-5 print:rounded-none print:bg-transparent print:p-0" data-testid="report-surround">
            {children}
          </div>
        </div>
      </div>
    </SettingsDisclosure.Provider>
  );
}

/** Whether the settings are folded away (below `lg` only), and the id of the part of the panel that folds. Null outside a `ReportLayout`. */
const SettingsDisclosure = createContext<{ open: boolean; bodyId: string } | null>(null);

/**
 * The phone's one button for the settings: "Report settings" and what is set, so the period is visible without opening anything. Not shown from
 * `lg`, where the settings sit beside the sheet. A real button with `aria-expanded`, and it never prints.
 */
function SettingsToggle({ today, open, onToggle, controlsIds }: { today: string; open: boolean; onToggle: () => void; controlsIds: string }) {
  const { preset } = useReportPeriod(today);
  const { athlete } = useReportAthlete();
  const periodLabel = PERIOD_OPTIONS.find((o) => o.id === preset)?.label ?? "All time";
  const who = athlete.trim().slice(0, ATHLETE_NAME_MAX);
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-expanded={open}
      aria-controls={controlsIds}
      data-testid="report-settings-toggle"
      className="flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border border-border bg-background px-4 py-2 text-left text-sm print:hidden lg:hidden"
    >
      <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
        <span className="font-medium">Report settings</span>
        <span className="text-muted-foreground">{who ? `${periodLabel}, ${who}` : periodLabel}</span>
      </span>
      <ChevronDown className={cn("size-4 shrink-0 transition-transform", open && "rotate-180")} aria-hidden="true" />
    </button>
  );
}

/**
 * A report's controls: Print first, then what the report covers. From `lg` the panel is sticky and its settings scroll inside it when it is
 * taller than the window (a coach's note and added skills can make it so). Print leads because the panel starts below the page heading, so a
 * footer was off screen on arrival on three of the four reports; at the top it is in view on arrival and stays in view while the panel sticks
 * (R-63). It is a container, so its fields lay out by the panel's own width, not the window's.
 */
export function ReportControls({ kind, audience, printNote, children }: { kind: ReportKind; audience: Audience; printNote?: string; children: ReactNode }) {
  const fold = useContext(SettingsDisclosure);
  const folded = fold !== null && !fold.open;
  return (
    <section
      aria-label="Report settings"
      data-testid="report-controls"
      className="@container flex flex-col rounded-lg border border-border bg-background print:hidden lg:sticky lg:top-4 lg:max-h-[calc(100dvh-2rem)]"
    >
      <div className={cn("flex flex-col gap-2 border-b border-border p-4", folded && "max-lg:border-b-0")} data-testid="report-print">
        <PrintRow kind={kind} audience={audience} {...(printNote ? { note: printNote } : {})} />
      </div>
      <div {...(fold ? { id: fold.bodyId } : {})} className={cn("flex flex-col gap-5 p-4 lg:min-h-0 lg:overflow-y-auto", folded && "max-lg:hidden")}>{children}</div>
    </section>
  );
}

/**
 * Said above the sheet when a report that compares two dates is showing All time, so the one thing its period adds is not a discovery.
 * Not printed. The default stays All time (R-17); this only says what the other choices are for.
 */
export function PeriodPrompt({ start, children }: { start: string | null; children: ReactNode }) {
  if (start !== null) return null;
  return (
    <p data-testid="period-prompt" className="text-sm text-muted-foreground print:hidden">
      {children}
    </p>
  );
}

/**
 * A table too wide for a narrow screen scrolls sideways inside a box of its own, instead of letting its cells run over each other (R-70). The box is a
 * named, focusable region so a keyboard can scroll it, and it exists on screen only: in print the table is the sheet's own width, as before. `minWidth` is
 * what the table needs to hold its widest cells whole (a verdict pill never wraps), measured, not chosen by eye.
 */
export function ReportScrollRegion({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className="overflow-x-auto focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring print:overflow-visible"
      data-testid="report-scroll"
    >
      {children}
    </div>
  );
}

/**
 * The block every report opens with (R-34): one figure that answers the report's question, what it counts, then a line or two of basis.
 * The Skills report's band is the reference and the other three follow its type. The figure takes the sheet's accent unless the caller
 * colors it (Progress's headline word is the verdict green or red).
 */
export function HeadlineBand({ figure, figureClassName, label, testId, children }: { figure: ReactNode; figureClassName?: string; label?: ReactNode; testId?: string; children?: ReactNode }) {
  return (
    <section className="report-card border-b border-border pb-4" {...(testId ? { "data-testid": testId } : {})}>
      <p className="flex flex-wrap items-baseline gap-x-3">
        <span className={cn(HEADLINE_FIGURE_CLASS, figureClassName ?? "text-accent-link")}>{figure}</span>{" "}
        {label ? <span className={HEADLINE_LABEL_CLASS}>{label}</span> : null}
      </p>
      {children ? <div className="mt-2 flex flex-col gap-1 text-sm">{children}</div> : null}
    </section>
  );
}

/**
 * A list section's heading with its lead-in line, as one unit that stays with what follows it on a printed page (R-37). A bare
 * `break-after: avoid` on the heading and the line did not hold in Chromium (a page ended on "Changes made" and its intro, with the entries on
 * the next page); an unbreakable group that is itself kept with the next block does, measured in a Letter PDF of the sample.
 */
export function SectionHead({ title, children }: { title: ReactNode; children?: ReactNode }) {
  return (
    <div className="report-card report-keep-next">
      <h3 className="report-heading text-lg font-semibold">{title}</h3>
      {children}
    </div>
  );
}

export const HEADLINE_FIGURE_CLASS = "text-5xl leading-none font-semibold tracking-tight";
export const HEADLINE_LABEL_CLASS = "text-xl font-semibold";
