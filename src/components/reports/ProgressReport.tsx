import dayjs from "dayjs";
import { VerdictPill, headlineLabelClass, type VerdictKind } from "@/components/dashboard/progress/verdictMark";
import { displayName, displayPrTitle, moveUpText, noHeadlineText, verdictText } from "@/lib/analytics/insights/display";
import { entryLeftOut, entryShortfallLine, entrySummary } from "@/lib/analytics/insights/entryDisplay";
import { entryName, entrySpanText } from "@/lib/analytics/timeline";
import { AREA_LABEL } from "@/types/timeline";
import { PV_MOVE_UP_VOTE_DAYS } from "@/lib/analytics/insightConfig";
import { headlineCounts, type ProgressRow } from "@/lib/analytics/insights/headline";
import type { ProgressReportData } from "@/lib/analytics/insights/progressReport";
import { sinceStateLabel, type SinceRow, type SinceState } from "@/lib/analytics/insights/sinceDate";
import { HeadlineBand, REPORT_INITIATION_LABEL, ReportScrollRegion, SectionHead } from "./reportShared";

/** Which optional sections of the Progress report are printed (docs/reports.md, R-3). The headline is always there. */
export interface ProgressSections {
  since: boolean;
  /** PRs after the comparison date. */
  prs: boolean;
  /** Every PR in the period, not only the newest `PRS_SHOWN`. Off by default: a long run of PRs takes pages. */
  allPrs: boolean;
  verdicts: boolean;
  /** The Timeline entries that touch the period, with a before and after for each the athlete changed. */
  changes: boolean;
  /** Body weight over each entry's span. Off by default (docs/reports.md, R-3). */
  body: boolean;
  notJudged: boolean;
}

/** The PR list's default ceiling, so a long run of PRs does not take the page; the section says how many there are and how many it lists, and "Every PR" lifts it. */
export const PRS_SHOWN = 20;

const STATE_WORD: Record<string, string> = { up: "Up", down: "Down", "not-tested-since": "Not tested since", "no-clear-change": "No clear change" };

const longDate = (iso: string): string => dayjs(iso).format("MMM D, YYYY");

/** The pill kind for a state that is a verdict; the others print as plain words. */
const PILL: Partial<Record<SinceState, VerdictKind>> = {
  up: "up",
  down: "down",
  "not-tested-since": "not-tested-since",
  "no-clear-change": "no-clear-change",
  "move-up": "move-up",
};

function StateMark({ state }: { state: SinceState }) {
  const kind = PILL[state];
  // The pill carries its own left margin for sitting beside a name; in a cell it stands alone.
  return kind ? <VerdictPill kind={kind} className="ml-0 whitespace-nowrap" /> : <span className="text-muted-foreground">{sinceStateLabel(state)}</span>;
}

/**
 * The two windows a verdict compared, each on a line of its own, with its label and its months each kept whole (the one-line form wrapped between "Previous 4:" and the middle of
 * its months). The count is sessions, so it reads beside the table's "Sessions in period" without being mistaken for it: a window is the last sessions of the whole
 * history, however long ago they were logged, and the period's own count is only what was logged inside it (R-68 in docs/reports.md).
 */
function WindowLines({ parts }: { parts: { count: number; span: string }[] }) {
  const labels = ["Last", "Previous"];
  return (
    <div className="text-xs text-muted-foreground" data-testid="report-windows">
      {parts.map((p, i) => (
        // The label and the months are each unbreakable, so on a sheet too narrow for the whole line it wraps between them and never inside a date range.
        <p key={labels[i]}>
          <span className="whitespace-nowrap">{labels[i]} {p.count} sessions:</span> <span className="whitespace-nowrap">{p.span}</span>
        </p>
      ))}
    </div>
  );
}

function verdictKindOf(row: ProgressRow): VerdictKind | null {
  if (row.moveUpVotes) return "move-up";
  return row.group === "up" || row.group === "down" || row.group === "not-tested-since" || row.group === "no-clear-change" ? row.group : null;
}

const KIND_ORDER: VerdictKind[] = ["up", "move-up", "down", "not-tested-since", "no-clear-change"];

/**
 * The Progress report's body: the headline, optionally what changed since a chosen date, each lift and benchmark's verdict, and the
 * subjects too thin or too old to judge. Wording and numbers are Progress's own (`display.ts`); "est. 1RM" is on every lift sentence.
 */
export function ProgressReport({ data, since, endsToday, sections }: { data: ProgressReportData; since: string | null; endsToday: boolean; sections: ProgressSections }) {
  const { headline, comparison, rows } = data;
  const end = data.today;
  // A period that runs to today reads "since"; a closed one names both ends.
  const span = (start: string): string => (endsToday ? `since ${longDate(start)}` : `from ${longDate(start)} to ${longDate(end)}`);

  const judged = rows
    .map((row) => ({ row, kind: verdictKindOf(row) }))
    .filter((x): x is { row: ProgressRow; kind: VerdictKind } => x.kind !== null)
    .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  const notJudged = rows.filter((r) => verdictKindOf(r) === null);

  // Only subjects that carry a verdict or a vote on either date, and that changed or were logged since. "Not logged yet" to "Fewer than 6 sessions"
  // is a subject starting out, not a change a report should lead with; those subjects are still listed under "Not judged" when that section is on.
  const stated = (s: SinceState): boolean => PILL[s] !== undefined;
  const sinceRows = comparison ? comparison.rows.filter((r) => (stated(r.then) || stated(r.now)) && (r.changed || r.sessionsSince > 0)) : [];
  const sinceSorted = [...sinceRows].sort((a, b) => Number(b.changed) - Number(a.changed));

  // One table when a period is chosen and both the comparison and the verdicts are on: the same lifts used to be listed twice, once as
  // "then and now" and once as a verdict, which printed every changed lift in two places. Each row carries its then, its now, what the
  // change was and the sessions in the period; rows that changed come first, then Progress's own order.
  const merged = !!comparison && sections.since && sections.verdicts;
  const sinceByKey = new Map((comparison?.rows ?? []).map((r) => [r.key, r]));
  const rowByKey = new Map(rows.map((r) => [r.subject.key, r]));
  const mergedLines = merged
    ? [...new Set([...judged.map((j) => j.row.subject.key), ...sinceRows.map((r) => r.key)])]
        .map((key) => ({ row: rowByKey.get(key), since: sinceByKey.get(key) }))
        .filter((x): x is { row: ProgressRow; since: SinceRow } => !!x.row && !!x.since)
        .map((x, i) => ({ ...x, i, rank: KIND_ORDER.indexOf(verdictKindOf(x.row) ?? "no-clear-change"), judged: verdictKindOf(x.row) !== null }))
        .sort((a, b) => Number(b.since.changed) - Number(a.since.changed) || Number(b.judged) - Number(a.judged) || a.rank - b.rank || a.i - b.i)
    : [];
  const nowWord = endsToday ? "Now" : "At the end";

  const prsShown = sections.allPrs ? data.prs.length : PRS_SHOWN;
  const compared = data.changes.filter((c) => c.verdict && entrySummary(c.verdict));
  const uncompared = data.changes.filter((c) => !(c.verdict && entrySummary(c.verdict)));
  const bodyLineOf = (c: (typeof data.changes)[number]) => (sections.body && c.bodyLine ? <p className="mt-1 text-muted-foreground">{c.bodyLine}</p> : null);

  return (
    <>
      <HeadlineBand
        figure={headline.label ?? "No headline yet"}
        figureClassName={headline.label ? headlineLabelClass(headline.label) : "text-3xl text-foreground"}
        testId="report-headline"
      >
        <p>{headline.label ? headlineCounts(headline.label, headline.up, headline.down, headline.noClearChange) : noHeadlineText(headline)}</p>
        {since ? <p className="text-muted-foreground">Compared {span(since)}.</p> : null}
        {/* The caveat that used to sit in the header: a verdict is read over the whole history, whatever period the report covers. */}
        <p className="text-muted-foreground" data-testid="report-history-note">
          Verdicts use the full history{since ? `, up to ${longDate(end)}, not only the period` : `, as of ${longDate(end)}`}.
        </p>
      </HeadlineBand>

      {comparison && sections.since && !merged ? (
        <section data-testid="report-since">
          <SectionHead title="What changed in the period">
            <p className="mt-1 text-sm text-muted-foreground">
              Progress then: {comparison.headlineThen.label ?? "no headline"}. {nowWord}: {comparison.headlineNow.label ?? "no headline"}. Then is each lift as it stood at the start of the period.
            </p>
          </SectionHead>
          {sinceSorted.length > 0 ? (
            <ReportScrollRegion label="Lifts and benchmarks that changed or were logged in the period">
            <table className="mt-2 w-full min-w-[34rem] border-collapse text-left text-sm print:min-w-0">
              <caption className="sr-only">Lifts and benchmarks that changed or were logged in the period</caption>
              <thead>
                <tr className="border-b border-border text-xs text-muted-foreground">
                  <th scope="col" className="py-1 pr-2 font-medium">Lift or benchmark</th>
                  <th scope="col" className="py-1 pr-2 font-medium">Then</th>
                  <th scope="col" className="py-1 pr-2 font-medium">{nowWord}</th>
                  <th scope="col" className="py-1 text-right font-medium">Sessions in period</th>
                </tr>
              </thead>
              <tbody>
                {sinceSorted.map((r) => (
                  <tr key={r.key} className="report-row border-b border-border">
                    <th scope="row" className="py-1.5 pr-2 font-medium">{displayName(r.subject)}</th>
                    <td className="py-1.5 pr-2"><StateMark state={r.then} /></td>
                    <td className="py-1.5 pr-2"><StateMark state={r.now} /></td>
                    <td className="py-1.5 text-right tabular-nums">{r.sessionsSince}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            </ReportScrollRegion>
          ) : (
            <p className="mt-2 text-sm">Nothing changed and nothing new was logged for any lift or benchmark.</p>
          )}
        </section>
      ) : null}

      {sections.verdicts ? (
        <section data-testid="report-verdicts">
          <SectionHead title="Lifts and benchmarks">
            {merged && comparison ? (
              <p className="mt-1 text-sm text-muted-foreground" data-testid="report-since">
                Progress then: {comparison.headlineThen.label ?? "no headline"}. {nowWord}: {comparison.headlineNow.label ?? "no headline"}. Then is each lift as it stood at the start of the period. Lifts that changed come first.
              </p>
            ) : null}
          </SectionHead>
          {merged ? (
            mergedLines.length > 0 ? (
              <ReportScrollRegion label="Each lift and benchmark with a verdict or a change in the period">
              <table className="mt-2 w-full min-w-[42rem] table-fixed border-collapse text-left text-sm print:min-w-0">
                <caption className="sr-only">Each lift and benchmark with a verdict or a change in the period: its verdict then and now, what changed, and the sessions it compared, and the sessions logged in the period</caption>
                <colgroup>
                  <col className="w-[17%]" />
                  <col className="w-[19%]" />
                  <col className="w-[19%]" />
                  <col />
                  <col className="w-[11%]" />
                </colgroup>
                <thead>
                  <tr className="border-b border-border text-xs text-muted-foreground">
                    <th scope="col" className="py-1 pr-2 font-medium">Lift or benchmark</th>
                    <th scope="col" className="py-1 pr-2 font-medium">Then</th>
                    <th scope="col" className="py-1 pr-2 font-medium">{nowWord}</th>
                    <th scope="col" className="py-1 pr-2 font-medium">What changed</th>
                    <th scope="col" className="py-1 text-right font-medium">Sessions in period</th>
                  </tr>
                </thead>
                <tbody>
                  {mergedLines.map(({ row, since: s }) => {
                    const text = row.verdict ? verdictText(row.subject, row.verdict) : null;
                    // A move up to RX votes for a year. After that the lift reads as thin, which on a then and now looks like a regression.
                    const aged = !text && !row.moveUpVotes && !!row.moveUp && s.then === "move-up";
                    return (
                      <tr key={row.subject.key} className="report-row border-b border-border align-top">
                        <th scope="row" className="py-1.5 pr-2 font-medium break-words">{displayName(row.subject)}</th>
                        <td className="py-1.5 pr-2"><StateMark state={s.then} /></td>
                        <td className="py-1.5 pr-2"><StateMark state={s.now} /></td>
                        {/* The change is the figure this column is for, so it is in ink; the windows it was measured over are the small print under it. text-pretty keeps a trailing "+15.4%" from sitting alone on a line. */}
                        <td className="py-1.5 pr-2 text-pretty">
                          {text ? (
                            <>
                              <p>{text.change}</p>
                              <WindowLines parts={text.windowParts} />
                            </>
                          ) : aged && row.moveUp ? (
                            <p className="text-muted-foreground">
                              {moveUpText(row.moveUp)} That was over {Math.round(PV_MOVE_UP_VOTE_DAYS / 30.4)} months ago, so it no longer counts toward the headline.
                            </p>
                          ) : row.moveUp && row.moveUpVotes ? (
                            <p>{moveUpText(row.moveUp)}</p>
                          ) : (
                            <p className="text-muted-foreground">{sinceStateLabel(s.now)}</p>
                          )}
                        </td>
                        <td className="py-1.5 text-right tabular-nums">{s.sessionsSince}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </ReportScrollRegion>
            ) : (
              <p className="mt-1 text-sm">No lift or benchmark has a verdict yet.</p>
            )
          ) : judged.length > 0 ? (
            <ul className="mt-2 divide-y divide-border">
              {judged.map(({ row, kind }) => {
                const text = row.verdict ? verdictText(row.subject, row.verdict) : null;
                return (
                  <li key={row.subject.key} className="report-row py-2 text-sm">
                    <span className="font-medium">{displayName(row.subject)}</span>
                    <VerdictPill kind={kind} />
                    {text ? (
                      <>
                        <p className="mt-0.5 text-muted-foreground">{text.change}</p>
                        <p className="text-xs text-muted-foreground">{text.windows}</p>
                      </>
                    ) : row.moveUp ? (
                      <p className="mt-0.5 text-muted-foreground">{moveUpText(row.moveUp)}</p>
                    ) : null}
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="mt-1 text-sm">No lift or benchmark has a verdict yet.</p>
          )}
        </section>
      ) : null}

      {since && sections.prs ? (
        <section data-testid="report-prs">
          <SectionHead title="PRs in the period">
            {data.prs.length > 0 ? (
              <p className="mt-1 text-sm text-muted-foreground">
                {data.prs.length} flagged in SugarWOD{data.prs.length > prsShown ? `. The newest ${prsShown} are listed.` : "."}
              </p>
            ) : null}
          </SectionHead>
          {data.prs.length > 0 ? (
            // Two columns, newest first down the left and on into the right: a one-line row put the date at the far edge of a wide sheet, away from
            // its lift. The date sits under the lift, so a row is two short lines and the list is about half as tall (R-60).
            <ul className="mt-2 text-sm sm:columns-2 sm:gap-x-8" data-testid="report-pr-list">
              {data.prs.slice(0, prsShown).map((pr, i) => (
                <li key={`${pr.date}-${pr.title}-${i}`} className="report-row break-inside-avoid border-b border-border py-1.5">
                  <span className="font-medium">{displayPrTitle(pr.title)}</span>
                  {pr.display ? <span className="text-muted-foreground">: {pr.display}</span> : null}
                  <span className="block text-xs text-muted-foreground">{longDate(pr.date)}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1 text-sm">No PRs were flagged in SugarWOD in this period.</p>
          )}
        </section>
      ) : null}

      {sections.changes && data.changes.length > 0 ? (
        <section data-testid="report-changes">
          <SectionHead title="Changes made">
            <p className="mt-1 text-sm text-muted-foreground">
              Entries from the Timeline{since ? " that touch the period" : ""}. A comparison covers sessions before an entry against sessions during it, and states what was logged, not a cause.
            </p>
          </SectionHead>
          {compared.length > 0 ? (
            <ul className="mt-2 space-y-4">
              {compared.map((c) => {
                const { entry, verdict } = c;
                return (
                  <li key={entry.id} className="report-card text-sm" data-testid="report-change">
                    <h4 className="font-semibold">{entryName(entry)}</h4>
                    <p className="text-muted-foreground">
                      {REPORT_INITIATION_LABEL[entry.initiation]} · {AREA_LABEL[entry.area]} · {entrySpanText(entry)}
                    </p>
                    {verdict ? (
                      <>
                        <p className="mt-1">{entrySummary(verdict)}</p>
                        {entryLeftOut(verdict) ? <p className="text-xs text-muted-foreground">{entryLeftOut(verdict)}</p> : null}
                        <ul className="mt-1 flex flex-col gap-0.5">
                          {verdict.compared.map((r) =>
                            r.verdict ? (
                              <li key={r.subject.key} className="report-row">
                                <span className="font-medium">{displayName(r.subject)}</span>
                                <span className="text-muted-foreground"> · {STATE_WORD[r.verdict.state]}, {verdictText(r.subject, r.verdict).change}</span>
                              </li>
                            ) : null
                          )}
                          {verdict.moveUps.map((m) => (
                            <li key={m.subject.key} className="report-row">
                              <span className="font-medium">{displayName(m.subject)}</span>
                              <span className="text-muted-foreground"> · Moved up to RX</span>
                            </li>
                          ))}
                        </ul>
                      </>
                    ) : null}
                    {bodyLineOf(c)}
                  </li>
                );
              })}
            </ul>
          ) : null}
          {uncompared.length > 0 ? (
            // Entries that carry no result (something that happened, or a change without enough sessions) used to be cards of their own,
            // which put lines with nothing to say between the ones that had a result. One compact list keeps them in the report.
            <div className="report-card mt-4" data-testid="report-uncompared">
              <h4 className="text-sm font-semibold">No before and after</h4>
              <p className="text-sm text-muted-foreground">Entries that happened are shown for context. A change without enough sessions on both sides says so.</p>
              <ul className="mt-1 divide-y divide-border text-sm">
                {uncompared.map((c) => (
                  <li key={c.entry.id} className="report-row py-1.5" data-testid="report-change">
                    <span className="font-medium">{entryName(c.entry)}</span>
                    <span className="text-muted-foreground">
                      {" "}· {REPORT_INITIATION_LABEL[c.entry.initiation]} · {AREA_LABEL[c.entry.area]} · {entrySpanText(c.entry)}
                    </span>
                    {c.verdict ? <p className="text-xs text-muted-foreground">{entryShortfallLine(c.verdict)}</p> : null}
                    {bodyLineOf(c)}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {sections.notJudged && notJudged.length > 0 ? (
        <section data-testid="report-not-judged" className="report-card">
          <h3 className="report-heading text-lg font-semibold">Not judged</h3>
          <ul className="mt-2 text-sm">
            {notJudged.map((r) => (
              <li key={r.subject.key} className="report-row py-0.5">
                <span className="font-medium">{displayName(r.subject)}</span>
                <span className="text-muted-foreground">: {sinceStateLabel(r.group)}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}
    </>
  );
}
