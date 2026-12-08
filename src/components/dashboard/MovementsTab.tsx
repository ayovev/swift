import { useMemo, useRef, useState } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ChartViewToggle } from "./charts/ChartTable";
import { Label } from "@/components/ui/label";
import { ShareAreaChart } from "./charts/ShareAreaChart";
import { ChartPickNote, scrollToList, useBucketPick } from "./charts/ChartPick";
import { WorkoutList } from "./WorkoutList";
import {
  buildMovementOptions,
  implementBreakdown,
  labelInSentence,
  memberBreakdown,
  selectionLabel,
  trendFor,
  workoutsFor,
} from "@/lib/analytics/buildMovementData";
import { GRANULARITY_NOUN, granularityLabel, type Granularity } from "@/lib/analytics/granularity";
import { capture } from "@/lib/posthog";
import { IMPLEMENT_LABEL, IMPLEMENT_LIST, type Implement } from "@/types/modality";
import type { MovementData, MovementSelection } from "@/types/movements";

const keyOf = (s: MovementSelection) => `${s.kind}:${s.id}`;

/**
 * Any one movement, or a whole family of them (every kind of clean), across
 * the log. Movement ids and families come from the lexicon, so what the
 * picker offers is exactly what the classifier can recognize, and a family
 * counts every one of its variants.
 *
 * The workout list shows the phrase that matched on each row. The matcher is
 * a heuristic, and an athlete whose gym words things unusually needs to see
 * why a workout is here.
 */
export function MovementsTab({
  data,
  granularity,
  coverage,
  onSelectRange,
  describe,
}: {
  data: MovementData;
  granularity: Granularity;
  /** The days the data covers (YYYY-MM-DD), so the chart can mark a bucket the range only partly covers. */
  coverage?: { start: string; end: string } | undefined;
  /** Sets the date range from a drag across the share chart (see RangeDrag.tsx). */
  onSelectRange?: ((start: string, end: string) => void) | undefined;
  /** A workout's description by its date and title, so a listed workout opens to it. */
  describe?: ((date: string, title: string) => string | undefined) | undefined;
}) {
  const options = useMemo(() => buildMovementOptions(data), [data]);
  const first = options.families[0] ?? options.movements[0];
  const [picked, setPicked] = useState<string | null>(null);
  const [implement, setImplement] = useState<Implement | "">("");

  const all = [...options.families, ...options.movements];
  const chosen = all.find((o) => keyOf(o) === picked) ?? first;
  // Picking a month on the chart narrows the list below to it (ChartPick.tsx); another movement, implement or range starts unpicked.
  // Above the early return below, as hooks must be.
  const { picked: bucket, pick: pickBucket, clear: clearBucket, label: bucketLabel } = useBucketPick(
    granularity,
    `${chosen ? keyOf(chosen) : ""}|${implement}|${data.workouts.length}`
  );
  const listRef = useRef<HTMLDivElement>(null);

  if (!chosen) {
    return (
      <Card>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            No movements were recognized in the workouts in this range.
          </p>
        </CardContent>
      </Card>
    );
  }

  const implementOptions = implementBreakdown(data, { kind: chosen.kind, id: chosen.id });
  // A pick from another movement may not exist for this one; fall back to any.
  const activeImplement = implementOptions.find((o) => o.implement === implement)?.implement;
  const sel: MovementSelection = {
    kind: chosen.kind,
    id: chosen.id,
    ...(activeImplement !== undefined ? { implement: activeImplement } : {}),
  };
  const name = selectionLabel(sel);
  const matches = workoutsFor(data, sel);
  const trend = trendFor(data, sel);
  const shownMatches = bucket ? matches.filter(({ workout }) => workout.bucket === bucket) : matches;
  const bucketTotal = bucket ? data.workouts.filter((w) => w.bucket === bucket).length : 0;
  const members = memberBreakdown(data, sel);
  const share = data.workouts.length === 0 ? 0 : (matches.length / data.workouts.length) * 100;

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardContent className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="movement-picker">Movement</Label>
            <select
              id="movement-picker"
              value={keyOf(chosen)}
              onChange={(e) => {
                setPicked(e.target.value);
                setImplement("");
                capture({ name: "interaction_used", props: { interaction: "movement_selected" } });
              }}
              className="h-9 max-w-sm rounded-md border border-input bg-background px-2 text-sm"
            >
              <optgroup label="Families (every variant)">
                {options.families.map((o) => (
                  <option key={keyOf(o)} value={keyOf(o)}>
                    {o.label} · {o.count.toLocaleString()}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Single movements">
                {options.movements.map((o) => (
                  <option key={keyOf(o)} value={keyOf(o)}>
                    {o.label} · {o.count.toLocaleString()}
                  </option>
                ))}
              </optgroup>
            </select>
          </div>
          {implementOptions.length > 0 ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="implement-picker">Implement</Label>
              <select
                id="implement-picker"
                value={activeImplement ?? ""}
                onChange={(e) => {
                  setImplement(IMPLEMENT_LIST.find((i) => i === e.target.value) ?? "");
                  capture({ name: "interaction_used", props: { interaction: "implement_selected" } });
                }}
                className="h-9 max-w-sm rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">Any</option>
                {implementOptions.map((o) => (
                  <option key={o.implement} value={o.implement}>
                    {IMPLEMENT_LABEL[o.implement]} · {o.count.toLocaleString()}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-t border-border pt-4">
            <div>
              <span className="text-2xl font-semibold tabular">{matches.length.toLocaleString()}</span>
              <span className="ml-2 text-sm text-muted-foreground">workouts with {labelInSentence(name)} in them</span>
            </div>
            <div className="text-sm text-muted-foreground tabular">
              {share.toFixed(1)}% of {data.workouts.length.toLocaleString()} workouts
            </div>
          </div>
          {members.length > 1 ? (
            <ul className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted-foreground">
              {members.map((m) => (
                <li key={m.id} className="tabular">
                  {m.label} <span className="text-foreground">{m.count.toLocaleString()}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-baseline justify-between gap-3 pb-2">
          <CardTitle className="text-sm font-medium">
            Workouts with {labelInSentence(name)}, {GRANULARITY_NOUN[granularity]} by {GRANULARITY_NOUN[granularity]}
          </CardTitle>
          <ChartViewToggle />
        </CardHeader>
        <CardContent>
          <ShareAreaChart
            data={trend.map((p) => ({ ...p, basis: `${p.count} of ${p.total} ${p.total === 1 ? "workout" : "workouts"}` }))}
            coverage={coverage}
            onRangeSelect={onSelectRange}
            color="var(--primary)"
            seriesLabel={name}
            label={`${granularityLabel(granularity)} share of workouts that included ${name}`}
            granularity={granularity}
            selected={bucket}
            onSelect={pickBucket}
          />
          {bucket && bucketLabel ? (
            <ChartPickNote
              onClear={clearBucket}
              action={shownMatches.length ? { label: `List ${shownMatches.length === 1 ? "it" : "them"}`, onClick: () => scrollToList(listRef.current) } : undefined}
            >
              <span className="font-medium">{bucketLabel}</span>: {labelInSentence(name)} in {shownMatches.length.toLocaleString()} of {bucketTotal.toLocaleString()} workouts
            </ChartPickNote>
          ) : null}
        </CardContent>
      </Card>

      <Card ref={listRef}>
        <CardHeader className="pb-2">
          <CardTitle className="text-sm font-medium">Every workout with {labelInSentence(name)} in it</CardTitle>
        </CardHeader>
        <CardContent>
          <WorkoutList
            rows={[...shownMatches].reverse().map(({ workout, matched }) => ({
              date: workout.date,
              title: workout.title,
              reason: matched.map((m) => (m.implement === undefined ? m.label : `${m.label} (${m.implement})`)).join(", "),
              ...matchDetail(matched),
              // A lift-field match isn't in the text, so only the text's own phrases are marked.
              highlight: matched.filter((m) => m.source !== "barbell_lift").map((m) => m.phrase),
            }))}
            describe={describe}
            emptyMessage={bucket ? `No workouts in ${bucketLabel} involved ${labelInSentence(name)}.` : `No workouts in this range involved ${labelInSentence(name)}.`}
            scope={bucket && bucketLabel ? { label: bucketLabel, onClear: clearBucket } : undefined}
          />
        </CardContent>
      </Card>
    </div>
  );
}

/**
 * What the badge beside a row does not already say: the phrase that matched when it differs from the movement's label
 * ("squats" for Squat), and "from the lift field" for a typed lift, whose phrase is not in the text to mark. A phrase that is
 * the label itself is left out, because the row said it twice ("matched on "back squat"" beside "Back squat").
 */
export function matchDetail(matched: readonly { label: string; phrase: string; source?: string }[]): { detail?: string } {
  const parts = matched.flatMap((m) =>
    m.source === "barbell_lift" ? ["from the lift field"] : m.phrase.toLowerCase() === m.label.toLowerCase() ? [] : [`matched on "${m.phrase}"`]
  );
  const unique = [...new Set(parts)];
  return unique.length ? { detail: unique.join(", ") } : {};
}
