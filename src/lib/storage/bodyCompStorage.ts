import { idbDelete, idbGet, idbSet } from "./idbStore";
import type { InBodyRow } from "@/types/inbody";

const KEY = "body-comp-rows";
const META_KEY = "body-comp-meta";

export function saveBodyCompRows(rows: InBodyRow[]): Promise<void> {
  return idbSet(KEY, rows);
}

/** Removes the rows and the meta together: a stamp for a file that is gone would date nothing. */
export async function clearBodyCompRows(): Promise<void> {
  await Promise.all([idbDelete(KEY), idbDelete(META_KEY)]);
}

export function loadBodyCompRows(): Promise<InBodyRow[] | undefined> {
  return idbGet<InBodyRow[]>(KEY);
}

/**
 * When the stored InBody file reached this browser, kept apart from the rows (as `workout-meta` is for the workout log) so
 * the rows keep the shape sync and backup validate, and a cache saved before this existed simply has no meta. Like the
 * workout log's, it is stamped on arrival at this device, so a sync or a backup restore is dated when it came, not when
 * the scans were exported. It exists so a later nudge can ask how old the upload is, which a scan date cannot say: an
 * athlete who stopped scanning has an old last scan in a perfectly current file.
 */
export interface BodyCompMeta {
  uploadedAt: string;
  /** ISO timestamp; the reminder stays hidden until this passes. A new file starts without one. */
  staleSnoozedUntil?: string;
}

export function saveBodyCompMeta(meta: BodyCompMeta): Promise<void> {
  return idbSet(META_KEY, meta);
}

export function loadBodyCompMeta(): Promise<BodyCompMeta | undefined> {
  return idbGet<BodyCompMeta>(META_KEY);
}
