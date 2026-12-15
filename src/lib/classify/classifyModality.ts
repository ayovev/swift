import { findImplementWords, implementBefore } from "./implement";
import { classifiableText, findAllMatches, findPercentBases, type MatchRange } from "./matcher";
import { familiesOf, MOVEMENT_FAMILIES } from "./movementFamilies";
import { LEXICON_BY_SPECIFICITY, MOVEMENT_LEXICON, type MovementEntry } from "./movementLexicon";
import { MODALITY_LIST } from "@/types/modality";
import type {
  Modality,
  ModalityClassification,
  ModalitySplit,
  MovementHit,
} from "@/types/modality";

const EMPTY_SPLIT: ModalitySplit = { M: 0, W: 0, G: 0 };

/** Does [start,end) overlap any already-claimed range? */
function overlaps(start: number, end: number, claimed: readonly MatchRange[]): boolean {
  return claimed.some(([cs, ce]) => start < ce && end > cs);
}

/**
 * Find the distinct movements named in a workout's text.
 *
 * Longest phrase first, claiming character ranges as it goes, so a specific
 * movement always beats the generic one inside it:
 *
 *   "power clean"  claims the span, so bare "clean" cannot also count it
 *   "ring row" (G) and "db row" (W) claim before bare "row" (M)
 *   "air squat" (G) claims before bare "squat" (W)
 *
 * This resolves collisions structurally, so adding a movement to the lexicon
 * never requires hand-tuning the order of anything else.
 *
 * A movement is counted ONCE however many times it is named — a workout that
 * says "clean" three times is not three times as much weightlifting.
 *
 * @param text lowercased title + description + barbell_lift.
 */
export function findMovements(text: string): MovementHit[] {
  const claimed: MatchRange[] = [];
  /** Every mention, for finding choices ("row, bike, or ski"). */
  const mentions: { start: number; end: number; id: string }[] = [];
  /** id -> hit, so two phrases for the same movement don't double-count. */
  const byId = new Map<string, { hit: MovementHit; at: number; entry: MovementEntry }>();

  for (const entry of LEXICON_BY_SPECIFICITY) {
    // "75% of clean and jerk" is a base, not a movement, and claims its whole phrase so "jerk" cannot match inside it.
    for (const [start, end] of findPercentBases(text, entry)) {
      if (!overlaps(start, end, claimed)) claimed.push([start, end]);
    }
    for (const [start, end] of findAllMatches(text, entry, { skipPercentBases: true })) {
      if (overlaps(start, end, claimed)) continue;
      claimed.push([start, end]);
      mentions.push({ start, end, id: entry.id });

      const existing = byId.get(entry.id);
      if (existing === undefined || start < existing.at) {
        byId.set(entry.id, {
          at: start,
          entry,
          hit: { id: entry.id, phrase: entry.phrase, label: entry.label, modality: entry.modality, source: "text" },
        });
      }
    }
  }

  // The implement of each movement's first mention, written right before it; else the one the
  // movement is defined by. Needs every claim made, so it can tell a neighboring movement apart.
  const implementWords = findImplementWords(text);
  for (const v of byId.values()) {
    const implement = implementBefore(implementWords, text, v.at, claimed) ?? v.entry.implement;
    if (implement !== undefined) v.hit.implement = implement;
  }

  for (const [id, choiceOf] of findChoices(text, mentions)) {
    const v = byId.get(id);
    if (v !== undefined) v.hit.choiceOf = choiceOf;
  }

  // Report in the order the movements appear in the workout text — that reads
  // as the workout was written, rather than as the lexicon happens to be sorted.
  return [...byId.values()].sort((a, b) => a.at - b.at).map((v) => v.hit);
}

/**
 * What joins two mentions into a choice: a comma, "or", ", or" or "/", after an optional plural ending ("rows or bike").
 * A chain is a choice only if one of its links is "or" or "/": "pull-ups, push-ups, and squats" is a list, and so is a
 * comma alone. Anything else between the names (a number, a word, "and") ends the chain.
 */
const CHOICE_LINK = /^(?:e?s)?\s*(?:,\s*or|,|or|\/)\s*$/;
const OR_LINK = /or|\//;

/**
 * Movements offered as alternatives: "32/40-cal row, bike, or ski", "pull-ups or ring rows". The athlete did one, so each
 * counts 1/k of a movement in the split rather than one each (which read "Run, Sit, and Machine" as 80% monostructural).
 * Returns id -> number of choices, only for ids never named outside a choice: a movement also prescribed outright counts whole.
 */
function findChoices(text: string, mentions: readonly { start: number; end: number; id: string }[]): Map<string, number> {
  const sorted = [...mentions].sort((a, b) => a.start - b.start);
  const inChoice = new Map<string, number>();
  const outright = new Set<string>();
  let chain: (typeof sorted)[number][] = [];
  let hasOr = false;
  const close = () => {
    const ids = [...new Set(chain.map((m) => m.id))];
    if (hasOr && ids.length > 1) for (const id of ids) inChoice.set(id, Math.max(inChoice.get(id) ?? 0, ids.length));
    else for (const m of chain) outright.add(m.id);
    chain = [];
    hasOr = false;
  };
  for (const m of sorted) {
    const prev = chain[chain.length - 1];
    const link = prev === undefined ? null : text.slice(prev.end, m.start);
    if (prev !== undefined && link !== null && CHOICE_LINK.test(link)) {
      if (OR_LINK.test(link)) hasOr = true;
    } else if (prev !== undefined) {
      close();
    }
    chain.push(m);
  }
  if (chain.length > 0) close();
  for (const id of outright) inChoice.delete(id);
  return inChoice;
}

/**
 * The movements for one logged workout, with SugarWOD's own typed
 * `barbell_lift` field taking priority over the free text.
 *
 * `barbell_lift` is the one place the export names a movement as data rather
 * than prose, so when it names a lift we read it first (through the same
 * lexicon, so every alias and spelling resolves to the same id) and those hits
 * are authoritative. The text is still searched, because a complex or a WOD
 * names other movements the field does not, but it may not contradict the
 * field: a generic bare word from the text ("squat" from "(full squat)", or in
 * a front squat session's description) is dropped when the typed lift is a
 * more specific member of that word's family. Anything else the text found is
 * kept after the typed hits.
 *
 * A row with no `barbell_lift`, or one the lexicon does not recognize, falls
 * back to the text alone, exactly as before.
 */
export function findRowMovements(fields: {
  title?: string | null;
  description?: string | null;
  barbell_lift?: string | null;
}): MovementHit[] {
  const fromText = findMovements(classifiableText(fields));
  const typed = findMovements((fields.barbell_lift ?? "").toLowerCase()).map(
    (hit): MovementHit => ({ ...hit, source: "barbell_lift", implement: "barbell" })
  );
  if (typed.length === 0) return readBareSquat(fromText, fields);

  const typedIds = new Set(typed.map((h) => h.id));
  const dropGeneric = new Set<string>();
  for (const family of MOVEMENT_FAMILIES) {
    if (family.generic === undefined) continue;
    if (typed.some((h) => h.id !== family.generic && family.members.includes(h.id))) {
      dropGeneric.add(family.generic);
    }
  }
  return readBareSquat([...typed, ...fromText.filter((h) => !typedIds.has(h.id) && !dropGeneric.has(h.id))], fields);
}

/** The squats a bare "squat" can be a second mention of: air squats and every named squat. */
const NAMED_SQUATS = new Set(["air-squats", ...(MOVEMENT_FAMILIES.find((f) => f.id === "squat")?.members ?? [])].filter((id) => id !== "squat"));
/** A load written into the workout: "95 lb", "(35/50)", "%", "RM", "heavy", "load", or sets such as "5x3". */
const LOAD_WORDS = /\d\s*(lb|lbs|#|kg)\b|\(\s*\d+\s*\/\s*\d+|%|\brm\b|\bload|\bheavy|\d\s*x\s*\d/;
/** An implement that makes a squat a loaded one. */
const IMPLEMENT_WORDS = /\b(db|dbs|dumbbells?|kb|kbs|kettlebells?|barbell|bb|med\s?ball|medicine ball|wall[- ]?ball|sandbag|plate)/;
const AIR_SQUAT = MOVEMENT_LEXICON.find((e) => e.id === "air-squats")!;

/**
 * What a bare "squat" is. The lexicon reads it as weightlifting by default; the workout decides otherwise in two cases, both
 * measured on the sample export and checked row by row:
 *
 * - **A second mention of a named squat is dropped.** Murph's "300 air squats ... Partition the ... squats", or "50 overhead squats
 *   ... split the rope climbs and squats": the bare word refers back, and counting it added a squat the workout does not have.
 * - **A bodyweight workout's squat is an air squat.** Cindy's "15 squats" and Murph's "300 Squats" name no load. With no typed lift,
 *   no load or implement in the text, and no snatch, clean or thruster (where "squat" names how the lift is caught), it is read as
 *   air squats (gymnastics). A weight vest is not a load on the squat, so a clause naming one is ignored. The bare word stays
 *   weightlifting otherwise: dumbbell squats, a Bulgarian split squat "w/ load", "Medball Squat and pass", "(full squat)" snatches.
 *
 * `fields` is the text the row was read from (an RX row's RX version, through `rowMovements`).
 */
function readBareSquat(hits: MovementHit[], fields: { title?: string | null; description?: string | null; barbell_lift?: string | null }): MovementHit[] {
  const bare = hits.find((h) => h.id === "squat" && h.source === "text");
  if (!bare) return hits;
  if (hits.some((h) => NAMED_SQUATS.has(h.id))) return hits.filter((h) => h !== bare);
  if ((fields.barbell_lift ?? "").trim() !== "") return hits;
  const text = classifiableText({ title: fields.title ?? "", description: fields.description ?? "", barbell_lift: "" })
    .split(/[.•\n]|- /)
    .filter((clause) => !/\bvest\b/.test(clause))
    .join(" ");
  if (LOAD_WORDS.test(text) || IMPLEMENT_WORDS.test(text)) return hits;
  if (hits.some((h) => h.id === "thruster" || familiesOf(h.id).some((f) => f === "snatch" || f === "clean"))) return hits;
  const { id, label, modality } = AIR_SQUAT;
  return hits.map((h) => (h === bare ? { ...h, id, label, modality } : h));
}

/**
 * Round three shares to one decimal so they sum to exactly 100.0.
 *
 * Rounding each share independently drifts off 100 (three thirds each round
 * to 33.3, summing to 99.9), which looks broken in a stacked chart. This uses
 * the largest-remainder method: floor every share to a tenth, then hand the
 * leftover tenths to whichever shares were cut by the most. Unbiased, unlike
 * always topping up the largest share.
 *
 * Values are returned in tenths-exact form, so `a + b + c` in floating point
 * can still land on 99.99999999999999 — compare a rounded sum, not a raw one.
 */
export function sharesTo100(weights: Record<Modality, number>, total: number): ModalitySplit {
  if (total === 0) return { ...EMPTY_SPLIT };

  // Work in tenths of a percent as integers to avoid float drift.
  const TENTHS = 1000;
  const exact = {} as Record<Modality, number>;
  const floored = {} as Record<Modality, number>;
  for (const m of MODALITY_LIST) {
    exact[m] = (weights[m] / total) * TENTHS;
    floored[m] = Math.floor(exact[m]);
  }

  let leftover = TENTHS - MODALITY_LIST.reduce((n, m) => n + floored[m], 0);
  const byRemainder = [...MODALITY_LIST].sort(
    (a, b) => exact[b] - floored[b] - (exact[a] - floored[a])
  );
  for (const m of byRemainder) {
    if (leftover <= 0) break;
    floored[m] += 1;
    leftover -= 1;
  }

  return {
    M: floored.M / 10,
    W: floored.W / 10,
    G: floored.G / 10,
  };
}

/**
 * A split as whole numbers that still add to 100: each is floored and the points left over go to the largest remainders (the
 * rule `sharesTo100` uses, here on the tenths the split already carries), so no figure is more than a point from the table's and a month's
 * three never read 99 or 101 under "Each month adds to 100". Overview's monthly split and the Training mix report both print it, so the two show the same numbers for
 * a month (independent `Math.round` read 101 for 8.6 / 59.5 / 31.9 and put the report a point off Overview).
 */
export function wholeShares(split: Record<Modality, number>): Record<Modality, number> {
  const floored = Object.fromEntries(MODALITY_LIST.map((m) => [m, Math.floor(split[m] + 1e-9)])) as Record<Modality, number>;
  let left = 100 - MODALITY_LIST.reduce((n, m) => n + floored[m], 0);
  const byRemainder = [...MODALITY_LIST].sort((a, b) => split[b] - floored[b] - (split[a] - floored[a]));
  for (const m of byRemainder) {
    if (left <= 0) break;
    floored[m] += 1;
    left -= 1;
  }
  return floored;
}

/**
 * Classify one workout's proportional composition across M/W/G.
 *
 * Each distinct movement contributes equal weight to its modality. A workout
 * naming a run, a kettlebell swing and a pull-up is 33.3 M / 33.3 W / 33.4 G.
 * A movement offered as one of k choices (`MovementHit.choiceOf`) weighs 1/k.
 *
 * @param text lowercased title + description + barbell_lift.
 */
export function classifyModality(text: string): ModalityClassification {
  return classifyMovements(findMovements(text));
}

/**
 * The same classification from movements already found, so the pipeline can
 * run `findMovements` once per row (in `parseRows`) and share the result.
 */
export function classifyMovements(movements: MovementHit[]): ModalityClassification {
  if (movements.length === 0) {
    // Nothing recognized. Reported as unclassified and excluded from every
    // average, rather than counted as a workout that was 0% of everything.
    return { split: { ...EMPTY_SPLIT }, movements: [], classified: false };
  }

  const weights: Record<Modality, number> = { M: 0, W: 0, G: 0 };
  // A movement offered as one of k choices is 1/k of a movement (`choiceOf`).
  let total = 0;
  for (const hit of movements) {
    const weight = 1 / (hit.choiceOf ?? 1);
    weights[hit.modality] += weight;
    total += weight;
  }

  return {
    split: sharesTo100(weights, total),
    movements,
    classified: true,
  };
}

/** Movement labels that drove one modality's share, for the drill-down list. */
export function movementsFor(movements: readonly MovementHit[], modality: Modality): string[] {
  return movements.filter((m) => m.modality === modality).map((m) => m.label);
}
