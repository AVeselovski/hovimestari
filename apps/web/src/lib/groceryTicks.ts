// ---------------------------------------------------------------------------
// Where the grocery ticks waiting for the server live on the device: one
// `localStorage` item per line, under one prefix. The outbox
// (`components/groceries/tickOutbox.ts`) reads and writes them. Signing out
// removes them all (`AuthContext`), beside the shown day (`lib/shownDay.ts`).
// ---------------------------------------------------------------------------

/** Every stored tick's item name starts with this. Sign-out removes them all. */
export const TICK_STORAGE_PREFIX = "hovi-grocery-ticks:";

/** The storage the outbox writes to: `localStorage`, or a stand-in in tests. */
export type TickStorage = Pick<Storage, "getItem" | "setItem" | "removeItem" | "key" | "length">;

/** The browser's storage, or null where reading it throws. */
export function browserStorage(): TickStorage | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage;
  } catch {
    return null;
  }
}

/** Removes every stored tick of every user: sign-out drops the waiting ticks with the session. */
export function forgetStoredTicks(storage: TickStorage | null = browserStorage()): void {
  if (!storage) return;
  try {
    const keys: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k?.startsWith(TICK_STORAGE_PREFIX)) keys.push(k);
    }
    for (const k of keys) storage.removeItem(k);
  } catch {
    // Storage refused: there is nothing it holds to remove.
  }
}
