import { useEffect, useId, useRef, useState } from "react";
import dayjs from "dayjs";
import { CircleAlert, SquareCheckBig, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { modalityKeyLabel } from "@/components/dashboard/charts/chartUtils";
import { ALL_SKILLS, SKILL_MODALITY_ORDER, type SkillOverride, type SkillResult } from "@/lib/analytics/skills";

const day = (iso: string): string => dayjs(iso).format("MMM D, YYYY");
const FIELD = "rounded-md border border-border bg-background px-2 py-1 text-sm text-foreground";

/**
 * The coach's overrides on the Skills report (docs/reports.md, "Overrides"): a skill the athlete has that the log does not show yet. For the
 * coach audience only, like the coach note, and like it view state: gone when the view is, never stored, synced or sent. The choices are the
 * skills with no RX workout through the period's end and no claim yet, so a skill the log shows is never offered, grouped and ordered as the report is. A claim
 * without a date follows the period's end; a coach can give it one, when adding it or later on its row. A claim the report cannot use (a
 * workout now backs the skill, or its date is after the end) stays in the list, marked "Not used", so it is never silently dropped.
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
  const ids = { skill: useId(), date: useId(), list: useId(), heading: useId() };
  const [key, setKey] = useState("");
  const [date, setDate] = useState("");
  const [withDate, setWithDate] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const listRef = useRef<HTMLUListElement>(null);

  // A skill with variants is a summary of them: the coach claims a variant, never the skill itself.
  const options = results.filter((r) => r.children.length === 0 && r.first === null && r.override === null);
  const find = (k: string) => ALL_SKILLS.find((s) => s.key === k);
  const labelOf = (k: string): string => find(k)?.label ?? k;
  const familyOf = (k: string): string | null => ALL_SKILLS.find((s) => s.children.some((c) => c.key === k))?.label ?? null;
  const resultOf = (k: string): SkillResult | undefined => results.find((r) => r.skill.key === k);
  const dateInvalid = withDate && date !== "" && date > end;

  // Grouped and ordered as the report is: its modality headings, then its own order inside each (level, with a family's variants together).
  // `results` arrives in the report's order, so filtering it keeps that order.
  const groups = SKILL_MODALITY_ORDER.map((m) => ({ modality: m, rs: options.filter((r) => r.skill.modality === m) })).filter((g) => g.rs.length > 0);
  const optionEl = (r: SkillResult) => <option key={r.skill.key} value={r.skill.key}>{r.skill.label}</option>;

  useEffect(() => {
    if (focusKey === null) return;
    listRef.current?.querySelector<HTMLElement>(`[data-override="${focusKey}"]`)?.focus();
    setFocusKey(null);
  }, [focusKey]);

  const add = () => {
    if (!key || dateInvalid) return;
    onChange([...overrides.filter((o) => o.key !== key), { key, date: withDate && date !== "" ? date : null }]);
    setAnnounce(`${labelOf(key)} added`);
    setFocusKey(key);
    setKey("");
    setDate("");
    setWithDate(false);
  };

  const remove = (k: string) => {
    onChange(overrides.filter((x) => x.key !== k));
    setAnnounce(`${labelOf(k)} removed`);
  };

  const setDateOf = (k: string, value: string) => onChange(overrides.map((o) => (o.key === k ? { ...o, date: value === "" ? null : value } : o)));

  const reason = (o: SkillOverride): string | null => {
    const r = resultOf(o.key);
    if (r?.override) return null;
    if (r?.first) return "Not used: a workout logged RX already shows it";
    return `Not used: dated after ${day(end)}`;
  };

  return (
    <fieldset className="flex max-w-xl flex-col gap-3 rounded-lg border border-border p-3" data-testid="skill-overrides" aria-labelledby={ids.heading}>
      <div>
        <legend id={ids.heading} className="float-left w-full p-0 text-sm font-medium text-foreground">Manually added</legend>
        <p className="clear-both text-xs text-muted-foreground">Skills the log does not show yet. Each counts as done in the report. Not saved: gone when you leave this page.</p>
      </div>

      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={ids.skill} className="text-xs text-muted-foreground">Skill</label>
          <select
            id={ids.skill}
            value={key}
            onChange={(e) => setKey(e.target.value)}
            disabled={options.length === 0}
            className={`${FIELD} w-full`}
          >
            <option value="">{options.length === 0 ? "Every skill is done" : "Choose a skill"}</option>
            {groups.map((g) => (
              <optgroup key={g.modality} label={modalityKeyLabel(g.modality)}>{g.rs.map(optionEl)}</optgroup>
            ))}
          </select>
        </div>
        {withDate ? (
          <div className="flex flex-col gap-1">
            <label htmlFor={ids.date} className="text-xs text-muted-foreground">Date done</label>
            <input id={ids.date} type="date" max={end} value={date} onChange={(e) => setDate(e.target.value)} aria-invalid={dateInvalid} className={FIELD} />
          </div>
        ) : null}
        <Button type="button" size="sm" onClick={add} disabled={!key || dateInvalid} className="sm:self-end max-sm:w-full">Add skill</Button>
      </div>
      {withDate ? null : (
        <p className="-mt-1 text-xs text-muted-foreground">
          Dated {day(end)}, the period&apos;s end.{" "}
          <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setWithDate(true)}>Set a date</button>
        </p>
      )}
      {dateInvalid ? <p role="alert" className="-mt-1 text-sm text-destructive">The date cannot be after {day(end)}, the end of the period.</p> : null}

      {overrides.length > 0 ? (
        <>
          <ul ref={listRef} aria-label="Skills added manually" className="flex flex-col divide-y divide-border rounded-md border border-border text-sm" id={ids.list}>
            {overrides.map((o) => {
              const why = reason(o);
              const family = familyOf(o.key);
              const used = why === null;
              return (
                <li key={o.key} data-override={o.key} tabIndex={-1} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-2.5 py-2 outline-offset-[-2px]">
                  {used ? <SquareCheckBig className="size-4 shrink-0 text-accent-link" aria-hidden="true" /> : <CircleAlert className="size-4 shrink-0 text-partial" aria-hidden="true" />}
                  <span className="min-w-[8rem] flex-1">
                    <span className="block font-medium">{labelOf(o.key)}</span>
                    {family ? <span className="block text-xs text-muted-foreground">{family}</span> : null}
                  </span>
                  {used ? (
                    <label className="order-last flex w-full items-center gap-1.5 pl-7 text-xs text-muted-foreground sm:order-none sm:w-auto sm:pl-0">
                      <span>Done</span>
                      <input
                        type="date"
                        max={end}
                        value={o.date ?? end}
                        aria-label={`Date done, ${labelOf(o.key)}`}
                        onChange={(e) => setDateOf(o.key, e.target.value)}
                        className={`${FIELD} text-xs`}
                      />
                    </label>
                  ) : (
                    <span className="order-last w-full pl-7 text-xs text-muted-foreground sm:order-none sm:w-auto sm:pl-0">{why}</span>
                  )}
                  <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${labelOf(o.key)}`} onClick={() => remove(o.key)}>
                    <X className="size-4" aria-hidden="true" />
                  </Button>
                </li>
              );
            })}
          </ul>
          <p className="text-xs text-muted-foreground">{overrides.length} added</p>
        </>
      ) : null}
      <p role="status" className="sr-only">{announce}</p>
    </fieldset>
  );
}
