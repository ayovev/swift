/**
 * Whether the browser has promised to keep this site's storage (IndexedDB) until the athlete clears it.
 *
 * Without the promise a browser may clear it under storage pressure, and Safari clears a site's storage after about a
 * week without a visit. There are no accounts, so this cache and a backup file are the only copies of an athlete's
 * history. `navigator.storage` is the only API touched; nothing here reads or writes data.
 *
 * Both calls swallow their own failures, like `idbStore.ts`: a missing API or a rejection is "unsupported", never an
 * error the page has to handle.
 */

export type PersistenceStatus = "granted" | "not-granted" | "unsupported";

export async function persistenceStatus(): Promise<PersistenceStatus> {
  try {
    const storage = navigator.storage;
    if (!storage || typeof storage.persisted !== "function") return "unsupported";
    return (await storage.persisted()) ? "granted" : "not-granted";
  } catch {
    return "unsupported";
  }
}

/** Asks the browser. Some grant it silently, some prompt, some refuse; the answer is the resulting status. */
export async function requestPersistence(): Promise<PersistenceStatus> {
  try {
    const storage = navigator.storage;
    if (!storage || typeof storage.persist !== "function") return "unsupported";
    await storage.persist();
  } catch {
    return "unsupported";
  }
  return persistenceStatus();
}
