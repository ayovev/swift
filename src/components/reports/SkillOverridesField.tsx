import { useId, useState } from "react";
import dayjs from "dayjs";
import { Button } from "@/components/ui/button";
import { ALL_SKILLS, type SkillOverride, type SkillResult } from "@/lib/analytics/skills";

const day = (iso: string): string => dayjs(iso).format("MMM D, YYYY");

/**
 * The coach's overrides on the Skills report (docs/reports.md, "Overrides"): a skill the athlete has that the log does not show yet. For the
 * coach audience only, like the coach note, and like it view state: gone when the view is, never stored, synced or sent. The choices are the
 * skills with no RX workout through the period's end and no claim yet, so a skill the log shows is never offered. A claim without a date
 * follows the period's end; a coach can give it one. A claim the report cannot use (a workout now backs the skill, or its date is after the
 * end) stays in the list, marked "Not used", so it is never silently dropped.
 */
export function SkillOverridesField({
  results,
  overrides,
  end,
  onChange,
}: {
  results: readonly SkillResult[];
  overrides: readonly SkillOverride[];
  end: string;
  onChange: (next: SkillOverride[]) => void;
}) {
  const ids = { skill: useId(), date: useId(), list: useId() };
  const [key, setKey] = useState("");
  const [date, setDate] = useState("");

  // A skill with variants is a summary of them: the coach claims a variant, never the skill itself.
  const options = results.filter((r) => r.children.length === 0 && r.first === null && r.override === null);
  const labelOf = (k: string): string => ALL_SKILLS.find((s) => s.key === k)?.label ?? k;
  const resultOf = (k: string): SkillResult | undefined => results.find((r) => r.skill.key === k);
  const dateInvalid = date !== "" && date > end;

  const add = () => {
    if (!key || dateInvalid) return;
    onChange([...overrides.filter((o) => o.key !== key), { key, date: date === "" ? null : date }]);
    setKey("");
    setDate("");
  };

  const status = (o: SkillOverride): string => {
    const r = resultOf(o.key);
    if (r?.override) return `Added by coach, ${day(r.override.date)}`;
    if (r?.first) return "Not used: a workout logged RX already shows it";
    return `Not used: dated after ${day(end)}`;
  };

  return (
    <fieldset className="flex flex-col gap-2" data-testid="skill-overrides">
      <legend className="mb-1 text-xs font-medium text-muted-foreground">Add a skill the log does not show</legend>
      <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.skill} className="text-xs text-muted-foreground">Skill</label>
          <select
            id={ids.skill}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            disabled={options.length === 0}
            className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
          >
            <option value="">{options.length === 0 ? "Every skill is done" : "Choose a skill"}</option>
            {options.map((r) => (
              <option key={r.skill.key} value={r.skill.key}>{r.skill.label}</option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={ids.date} className="text-xs text-muted-foreground">Date (blank is the period&apos;s end)</label>
          <input
            id={ids.date}
            type="date"
            max={end}
            value={date}
            onChange={(e) => setDate(e.target.value)}
            aria-invalid={dateInvalid}
            className="rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground"
          />
        </div>
        <Button type="button" variant="outline" size="sm" onClick={add} disabled={!key || dateInvalid}>Add skill</Button>
      </div>
      {dateInvalid ? <p role="alert" className="text-sm text-destructive">The date cannot be after {day(end)}, the end of the period.</p> : null}
      <p className="text-xs text-muted-foreground">Counted as done in the report and marked Added by coach. Not saved: it is gone when you leave this page.</p>
      {overrides.length > 0 ? (
        <ul aria-label="Skills added by the coach" className="flex flex-col gap-1 text-sm" id={ids.list}>
          {overrides.map((o) => (
            <li key={o.key} className="flex flex-wrap items-center gap-x-3">
              <span className="font-medium">{labelOf(o.key)}</span>
              <span className="text-muted-foreground">{status(o)}</span>
              <Button type="button" variant="ghost" size="xs" aria-label={`Remove ${labelOf(o.key)}`} onClick={() => onChange(overrides.filter((x) => x.key !== o.key))}>
                Remove
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </fieldset>
  );
}
