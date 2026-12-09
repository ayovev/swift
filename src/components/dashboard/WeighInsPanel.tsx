import { useEffect, useMemo, useState } from "react";
import dayjs from "dayjs";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { BodyReading } from "@/lib/analytics/insights/bodyContext";
import { bodyWeightRows, validateWeighIn } from "@/lib/analytics/weighIns";
import { capture } from "@/lib/posthog";
import { WEIGH_IN_NOTE_MAX, type WeighIn } from "@/types/weighIn";

interface WeighInsPanelProps {
  /** InBody scan weights, shown read-only in the same list. */
  scans: readonly BodyReading[];
  weighIns: readonly WeighIn[];
  onSave: (weighIn: WeighIn) => void;
  onDelete: (date: string) => void;
  /** YYYY-MM-DD; today unless a test says otherwise. */
  today?: string;
}

const SHOWN = 12;

/**
 * How long a deleted weigh-in can be brought back. Delete has no confirmation: a weigh-in is small, typed again in seconds, and a
 * dialog on every delete is a step for the many deletes that were meant. Undo covers the few that weren't (WCAG 3.3.4's
 * "reversible"). Ten seconds is long enough to notice a wrong tap, short enough that the line doesn't linger.
 */
const UNDO_MS = 10_000;

const longDate = (iso: string): string => dayjs(iso).format("MMM D, YYYY");

/**
 * Body weight the athlete types in. One per day: saving a date that has one replaces it. Weigh-ins pool with InBody scans into one
 * series for the body-context lines on Progress; on a day with both, the scan is used and the weigh-in is kept and listed as not used.
 * The list shows scans (read-only) and weigh-ins together, newest first.
 */
export function WeighInsPanel({ scans, weighIns, onSave, onDelete, today }: WeighInsPanelProps) {
  const todayIso = useMemo(() => today ?? dayjs().format("YYYY-MM-DD"), [today]);
  const [date, setDate] = useState(todayIso);
  // null = untouched. The most recent weight (scan or weigh-in) is a placeholder, not a value: filled in, it looked like a weight
  // already entered, and one click saved a copy of the last reading.
  const [typedWeight, setWeight] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<string[]>([]);
  const [all, setAll] = useState(false);
  const rows = useMemo(() => bodyWeightRows(scans, weighIns), [scans, weighIns]);
  const weight = typedWeight ?? "";
  const lastWeight = rows[0] ? `Last ${rows[0].weightLb}` : undefined;
  const shown = all ? rows : rows.slice(0, SHOWN);
  const [deleted, setDeleted] = useState<WeighIn | null>(null);
  useEffect(() => {
    if (!deleted) return;
    const timer = setTimeout(() => setDeleted(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [deleted]);

  const save = () => {
    const result = validateWeighIn({ date, weightLb: weight.trim() === "" ? null : Number(weight), notes: note }, todayIso);
    if (result.status === "invalid") {
      setErrors(result.reasons);
      return;
    }
    setErrors([]);
    setDeleted(null);
    onSave(result.value);
    capture({ name: "interaction_used", props: { interaction: "weigh_in_saved" } });
    setWeight(null);
    setNote("");
  };

  return (
    <Card>
      <CardHeader className="pb-2">
        {/* The list below holds scans as well, so with an InBody file the title says so (Settings' "Weigh-ins" counts only what was typed). */}
        <CardTitle className="text-sm font-medium">{scans.length ? "Weigh-ins and InBody scans" : "Weigh-ins"}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          Type in your weight whenever you weigh yourself, one per day. Weigh-ins sit beside your InBody scans and feed the body-weight lines on Progress. On a day with a
          scan, the scan is used.
        </p>
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground" />
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Weight (lb)
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={weight}
              placeholder={lastWeight}
              onChange={(e) => setWeight(e.target.value)}
              className="w-28 rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground"
            />
          </label>
          <label className="flex min-w-48 grow flex-col gap-1 text-xs text-muted-foreground">
            Note (optional, up to {WEIGH_IN_NOTE_MAX} characters)
            <input type="text" value={note} onChange={(e) => setNote(e.target.value)} className="rounded-md border border-border bg-background px-2 py-1.5 text-sm text-foreground" />
          </label>
          <Button type="submit" size="sm" className="h-9">
            Save weigh-in
          </Button>
        </form>
        {errors.length ? (
          <ul className="flex flex-col gap-1" role="alert">
            {errors.map((e) => (
              <li key={e} className="text-sm text-destructive">
                {e}
              </li>
            ))}
          </ul>
        ) : null}
        {deleted ? (
          <p role="status" className="flex flex-wrap items-center gap-x-3 rounded-md bg-muted/60 px-3 text-sm">
            <span className="py-2">
              Deleted the {longDate(deleted.date)} weigh-in ({deleted.weightLb} lb).
            </span>
            <button
              type="button"
              className="inline-flex min-h-11 items-center text-accent-link underline underline-offset-2 sm:min-h-8"
              onClick={() => {
                onSave(deleted);
                setDeleted(null);
                capture({ name: "interaction_used", props: { interaction: "weigh_in_delete_undone" } });
              }}
            >
              Undo
            </button>
          </p>
        ) : null}
        {rows.length ? (
          <ul className="flex flex-col">
            {shown.map((r) => (
              <li key={`${r.kind}:${r.date}`} className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-border py-2 first:border-t-0">
                <div className="flex flex-col gap-0.5">
                  <span className="text-sm">
                    <span className="tabular">{longDate(r.date)}</span>
                    <span className="ml-3 tabular font-medium">{r.weightLb} lb</span>
                    <span className="ml-3 text-xs text-muted-foreground">{r.kind === "scan" ? "InBody scan" : "Entered"}</span>
                  </span>
                  {r.notes ? <span className="text-xs text-muted-foreground">{r.notes}</span> : null}
                  {!r.used ? <span className="text-xs text-muted-foreground">Not used: an InBody scan the same day</span> : null}
                </div>
                {r.kind === "entered" ? (
                  <div className="flex gap-3 text-sm">
                    <button
                      type="button"
                      className="text-accent-link underline underline-offset-2"
                      onClick={() => {
                        setDate(r.date);
                        setWeight(String(r.weightLb));
                        setNote(r.notes ?? "");
                        setErrors([]);
                      }}
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      className="text-destructive underline underline-offset-2"
                      onClick={() => {
                        setDeleted(weighIns.find((w) => w.date === r.date) ?? null);
                        onDelete(r.date);
                        capture({ name: "interaction_used", props: { interaction: "weigh_in_deleted" } });
                      }}
                    >
                      Delete
                    </button>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">No weigh-ins or scans yet.</p>
        )}
        {rows.length > SHOWN ? (
          <button type="button" className="self-start text-sm text-accent-link underline underline-offset-2" onClick={() => setAll((a) => !a)}>
            {all ? "Show fewer" : `Show all ${rows.length}`}
          </button>
        ) : null}
      </CardContent>
    </Card>
  );
}
