import dayjs from "dayjs";
import { Square, SquareCheckBig } from "lucide-react";
import { modalityKeyLabel } from "@/components/dashboard/charts/chartUtils";
import { HEADLINE_FIGURE_CLASS, HEADLINE_LABEL_CLASS } from "./reportShared";
import { SKILL_LEVEL_LABEL, highestNewSkills, type SkillGroup, type SkillResult, type SkillsData } from "@/lib/analytics/skills";

const day = (iso: string): string => dayjs(iso).format("MMM D, YYYY");

/**
 * A mark that never rests on color: a checked box and "Done", or an empty one and "Not yet". Only a box that counts gets one: a skill with
 * variants is a sub-header over its variants (`SkillRow`), because a box on it was a ninth of the rows that no count included.
 */
function Mark({ done }: { done: boolean }) {
  if (done) {
    return (
      <span className="inline-flex items-center text-accent-link">
        <SquareCheckBig className="size-4" aria-hidden="true" />
        <span className="sr-only">Done</span>
      </span>
    );
  }
  return (
    <span className="inline-flex items-center text-muted-foreground">
      <Square className="size-4" aria-hidden="true" />
      <span className="sr-only">Not yet</span>
    </span>
  );
}

/**
 * One row: a box, the skill's name, its movement level, and the date of the first workout (or the coach's claim) behind it. A variant is
 * indented under its skill. A skill that has variants is not a box of its own but a sub-header over them with "2 of 3 variants", so every
 * box on the sheet is one unit in the counts ("25 of 31" and 31 boxes) and the variants carry the dates and the "New" chip.
 */
function SkillRow({ r, child = false }: { r: SkillResult; child?: boolean }) {
  const parent = r.children.length > 0;
  const variantsDone = r.children.filter((c) => c.through).length;
  const level = SKILL_LEVEL_LABEL[r.skill.level];
  return (
    <tr className={`report-row border-b border-border align-top ${parent ? "bg-muted/50" : ""}`} data-testid={child ? "skill-variant" : parent ? "skill-parent" : undefined}>
      <td className="py-1.5 pr-2 text-center">{parent ? null : <Mark done={r.through} />}</td>
      <th scope="row" className={`py-1.5 pr-2 ${child ? "pl-5 font-normal" : "font-medium"}`}>
        {r.skill.label}
        {r.isNew && !parent ? (
          // A small chip in the sheet's accent (the brand color for a coach who set one). "New" is all that shows; the rest is for a screen reader.
          <span
            data-testid="skill-new"
            className="ml-2 inline-flex items-center rounded-full border border-accent-border bg-accent-subtle px-1.5 align-middle text-[10px] leading-4 font-semibold text-accent-link"
          >
            New<span className="sr-only"> in this period</span>
          </span>
        ) : null}
        {parent ? (
          <span className="ml-2 text-xs font-normal text-muted-foreground" data-testid="skill-variant-count">
            {variantsDone} of {r.children.length} variants
          </span>
        ) : null}
        {/* On a phone the level and the first workout sit under the name instead of in columns that would not fit. */}
        <span className="block text-xs font-normal text-muted-foreground break-words sm:hidden">
          {level} movement
          {parent ? "" : r.first ? ` · ${day(r.first.date)}` : r.override ? ` · Manually added, ${day(r.override.date)}` : ""}
        </span>
      </th>
      <td className="hidden py-1.5 pr-2 text-muted-foreground sm:table-cell">{level}</td>
      <td className="hidden py-1.5 text-muted-foreground break-words sm:table-cell">
        {parent ? null : r.first ? day(r.first.date) : r.override ? <span data-testid="skill-added">Manually added, {day(r.override.date)}</span> : ""}
      </td>
    </tr>
  );
}

function Group({ group, data, showOpen }: { group: SkillGroup; data: SkillsData; showOpen: boolean }) {
  const rows: SkillResult[] = showOpen ? group.results : group.results.filter((r) => r.through);
  if (rows.length === 0) return null;
  const hasStart = data.start !== null;
  return (
    <section data-testid={`skills-${group.modality}`}>
      <table className="w-full table-fixed border-collapse text-left text-sm">
        <caption className="sr-only">{modalityKeyLabel(group.modality)} skills and whether each was done as prescribed</caption>
        {/* The mark leads, as on a checklist. Fixed widths, the same in M, W and G, so the columns line up from one group's table to the next. A skill first done inside the period carries the "New" chip beside its name; there is no separate "before" column, since checked without the chip means done before the start. */}
        <colgroup>
          <col className="w-14" />
          <col />
          <col className="hidden w-28 sm:table-column" />
          <col className="hidden w-32 sm:table-column" />
        </colgroup>
        {/* The group's name and count are the table's first header row, so a group that runs onto another printed page is named at the top of it (a page used to open on "Front squat" with no heading above). */}
        <thead>
          <tr>
            <td colSpan={4} className="pb-1">
              <h3 className="report-heading inline text-lg font-semibold">{modalityKeyLabel(group.modality)}</h3>
              <span className="ml-2 text-sm text-muted-foreground">
                {group.done} of {group.total} done as prescribed{hasStart ? `, ${group.newCount} new in this period` : ""}.
              </span>
            </td>
          </tr>
          <tr className="border-b border-border text-xs text-muted-foreground">
            <th scope="col" className="py-1 pr-2 text-center font-medium">Done</th>
            <th scope="col" className="py-1 pr-2 font-medium">Skill</th>
            <th scope="col" className="hidden py-1 pr-2 font-medium sm:table-cell">Movement level</th>
            <th scope="col" className="hidden py-1 font-medium sm:table-cell">First done</th>
          </tr>
        </thead>
        {/* One row group per skill, so a skill and its variants stay together on a printed page (a parent alone at the foot of one page with its variants on the next measured as a real break). */}
        {rows.map((r) => (
          <tbody key={r.skill.key} className="report-family">
            <SkillRow r={r} />
            {/* A variant is its own check under its skill (the skill itself is a sub-header, not a box). With "Show skills not yet done" off, only the variants done are printed. */}
            {(showOpen ? r.children : r.children.filter((c) => c.through)).map((c) => (
              <SkillRow key={c.skill.key} r={c} child />
            ))}
          </tbody>
        ))}
      </table>
    </section>
  );
}

const plural = (n: number, one: string, many: string): string => (n === 1 ? one : many);

/**
 * The headline band: the change first (the report is about movement between two dates), then the total, one bar that draws the same
 * counts, a row per modality and the highest-level new skills. Counts only, in plain words; every mark in the bar is also written as a
 * number beside it, so nothing rests on color. The big number and a modality's new count are the sheet's accent, and only while they are above zero.
 */
function Headline({ data }: { data: SkillsData }) {
  const hasStart = data.start !== null;
  const before = hasStart ? data.done - data.newCount : 0;
  const open = data.total - data.done;
  const pct = (n: number) => `${(n / data.total) * 100}%`;
  const top = highestNewSkills(data);
  return (
    <section className="report-card border-b border-border pb-4" data-testid="skills-summary">
      {hasStart && data.newCount > 0 ? (
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className={`${HEADLINE_FIGURE_CLASS} text-accent-link`} data-testid="skills-headline-number">{data.newCount}</span>{" "}
          <span className={HEADLINE_LABEL_CLASS}>new {plural(data.newCount, "skill", "skills")}</span>{" "}
          <span className="text-sm text-muted-foreground">since {day(data.start!)}</span>
        </p>
      ) : hasStart ? (
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className={HEADLINE_LABEL_CLASS} data-testid="skills-headline-number">No new skills in this period</span>{" "}
          <span className="text-sm text-muted-foreground">since {day(data.start!)}</span>
        </p>
      ) : (
        <p className="flex flex-wrap items-baseline gap-x-3">
          <span className={`${HEADLINE_FIGURE_CLASS} text-accent-link`} data-testid="skills-headline-number">{data.done}</span>{" "}
          <span className={HEADLINE_LABEL_CLASS}>of {data.total} skills done as prescribed</span>
        </p>
      )}
      {hasStart ? (
        <p className="mt-2 text-sm">
          {data.done} of {data.total} skills done as prescribed through {day(data.end)}.
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted-foreground">Through {day(data.end)}.</p>
      )}

      <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full border border-border" aria-hidden="true" data-testid="skills-bar">
        {/* Left to right in time: what was done before, then what is new, then what is not yet. */}
        {hasStart ? <div className="bg-accent-border" style={{ width: pct(before) }} /> : <div className="bg-primary" style={{ width: pct(data.done) }} />}
        {hasStart && data.newCount > 0 ? <div className="bg-primary" style={{ width: pct(data.newCount) }} /> : null}
      </div>
      <ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-0.5 text-xs text-muted-foreground" data-testid="skills-bar-key">
        {hasStart ? (
          <>
            <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-accent-border" aria-hidden="true" />{before} done before</li>
            {/* A key names a mark that is drawn; with nothing new the bar has no such segment, so the entry goes too. */}
            {data.newCount > 0 ? <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" aria-hidden="true" />{data.newCount} new</li> : null}
          </>
        ) : (
          <li className="flex items-center gap-1.5"><span className="size-2 rounded-full bg-primary" aria-hidden="true" />{data.done} done</li>
        )}
        <li className="flex items-center gap-1.5"><span className="size-2 rounded-full border border-border" aria-hidden="true" />{open} not yet</li>
      </ul>
      {data.addedCount > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground" data-testid="skills-added-count">
          Includes {data.addedCount} added manually, not read from the log.
        </p>
      ) : null}

      <dl className="mt-4 grid grid-cols-3 gap-3 max-sm:grid-cols-1 max-sm:gap-1" data-testid="skills-by-modality">
        {data.groups.map((g) => (
          <div key={g.modality} className="max-sm:flex max-sm:items-baseline max-sm:justify-between max-sm:gap-3">
            <dt className="text-xs font-medium text-muted-foreground">{modalityKeyLabel(g.modality)}</dt>
            <dd className="text-sm">
              {/* The accent marks a count that is something; a zero is a plain number, so a row of "0 new" does not read as the page's news. */}
              {hasStart ? <><span data-testid="skills-modality-new" className={g.newCount > 0 ? "font-semibold text-accent-link" : "text-muted-foreground"}>{g.newCount}</span> new · </> : null}
              {g.done} of {g.total}
            </dd>
          </div>
        ))}
      </dl>

      {top ? (
        <p className="mt-3 text-sm" data-testid="skills-newest">
          <span className="text-muted-foreground">Newest {SKILL_LEVEL_LABEL[top.level]} movements:</span> {top.labels.join(", ")}
          {top.more > 0 ? ` and ${top.more} more` : ""}
        </p>
      ) : null}

      {/* Said here, with the figures it qualifies, not at the foot of the last page. */}
      <p className="mt-3 text-xs text-muted-foreground" data-testid="skills-note">
        A check means a workout that includes the movement was logged RX in SugarWOD. The RX flag covers the whole workout, and movements are read from the workout&apos;s text, so a check can be wrong either way. No check means none was logged RX, not that the athlete cannot do it. Movement level is the movement&apos;s, not the athlete&apos;s.
      </p>
    </section>
  );
}

/**
 * The Skills report's body (docs/reports.md, "Skills report"): the fixed list of skills grouped M, W and G, each with a check when a
 * workout including it was logged RX. Counts only: no score, grade, badge or streak.
 */
export function SkillsReport({ data, showOpen }: { data: SkillsData; showOpen: boolean }) {
  return (
    <>
      <Headline data={data} />

      {data.groups.map((g) => (
        <Group key={g.modality} group={g} data={data} showOpen={showOpen} />
      ))}

      <p className="text-xs text-muted-foreground" data-testid="skills-footnote">
        Where a workout names no variant (plain pull-ups, or chest-to-bar), it is read as the kipping one, the sport&apos;s default. A skill with variants counts as its variants, each once.
        {data.claimedCount > 0 ? " Skills marked Manually added were not read from the log." : ""}
      </p>
    </>
  );
}
