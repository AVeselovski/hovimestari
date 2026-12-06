import { TICK_STORAGE_PREFIX, type TickStorage } from "@/lib/groceryTicks";
import type { GrocerySeen } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// The tick outbox: the ticks this device pressed and the server has not
// confirmed yet, per list and line. A row draws an entry over the server's
// state, so a tick shows at once and stays shown while it waits for a
// connection, however long that takes.
//
// - In memory: `{ [listId]: { [key]: entry } }`, so ticks for a new list never
//   sit under an old list's id, and a refusal for one list drops only its own.
// - One entry per line: the latest press. A press that a later one replaced
//   is never sent, so ten presses on one line send one tick.
// - In storage: one `localStorage` item per waiting line,
//   `hovi-grocery-ticks:<user id>:<list id>:<key>`, holding the press with a
//   version. One item per line, so two tabs never overwrite each other's
//   entries by writing one shared value. An item goes once its entry is
//   confirmed or refused. An item that cannot be read, or is of another
//   version, is removed quietly on load.
// - An entry is `waiting` until the server confirms it, then `sent` until a
//   read that started after the confirmation has landed, then it goes. So a
//   read that left before the tick was stored never draws the old state over it.
// - A waiting entry is `stalled` once its send is held back: the browser is
//   offline, or a send failed and waits to be tried again. Only a stalled
//   entry shows the waiting cue, so a tick that goes straight through never
//   flashes it.
// - A line that leaves the list by the person's own change (removed, left
//   off, or the whole list cleared) drops its press with no toast
//   (`discard`, `dropList`): the change replaces whatever the press asked.
// - Storage that is missing or throws, as in a private window or when full,
//   keeps entries in memory only (`persistent` false), and the screen says to
//   keep the app open.
//
// This file holds no React and sends nothing. `TickOutboxProvider` sends.
// ---------------------------------------------------------------------------

/** The shape of a stored press. An item of another version is dropped on load. */
const STORE_VERSION = 1;

/** One press, as stored. `name` is the line's name, for a refusal's toast after a reload. */
interface TickPress {
  v: typeof STORE_VERSION;
  ticked: boolean;
  seen: GrocerySeen;
  /** When it was pressed: rising strictly within one outbox, so two presses never share one. */
  at: number;
  name: string;
}

export interface TickEntry {
  ticked: boolean;
  seen: GrocerySeen;
  at: number;
  name: string;
  state: "waiting" | "sent";
  /** Its send is held back: offline, or failed and waiting to be tried again. */
  stalled: boolean;
  /** The outbox's clock when the server confirmed it. */
  confirmedAt: number | null;
}

/** A waiting entry with where it belongs. */
interface WaitingTick {
  listId: string;
  key: string;
  entry: TickEntry;
}

/** A stored value read back, or null when it is not a press of this version. */
function parsePress(raw: string | null): Omit<TickPress, "v"> | null {
  if (raw === null) return null;
  try {
    const v = JSON.parse(raw) as Partial<TickPress> | null;
    if (
      v === null ||
      v.v !== STORE_VERSION ||
      typeof v.ticked !== "boolean" ||
      typeof v.at !== "number" ||
      typeof v.name !== "string" ||
      typeof v.seen !== "object" ||
      v.seen === null
    ) {
      return null;
    }
    return { ticked: v.ticked, seen: v.seen, at: v.at, name: v.name };
  } catch {
    return null;
  }
}

export class TickOutbox {
  private readonly lists = new Map<string, Map<string, TickEntry>>();
  private readonly listeners = new Set<() => void>();
  private readonly prefix: string;
  private lastAt = 0;
  private clock = 0;
  private version = 0;
  private canPersist: boolean;

  constructor(
    readonly userId: string,
    private readonly storage: TickStorage | null,
  ) {
    this.prefix = `${TICK_STORAGE_PREFIX}${userId}:`;
    this.canPersist = storage !== null;
  }

  /** False when storage is not there or a write to it failed: entries live in memory only. */
  get persistent(): boolean {
    return this.canPersist;
  }

  /** Storage stopped taking writes: from now on entries live in memory only. */
  private lostStorage(): void {
    if (!this.canPersist) return;
    this.canPersist = false;
    this.changed();
  }

  /** Whether a write to storage works. Tried on load, not while rendering. */
  private probe(): void {
    if (!this.storage) return;
    const probe = `${this.prefix}probe`;
    try {
      this.storage.setItem(probe, "1");
      this.storage.removeItem(probe);
    } catch {
      this.canPersist = false;
    }
  }

  private itemKey(listId: string, key: string): string {
    return `${this.prefix}${listId}:${key}`;
  }

  /** The list and line a stored item names, or null for another user's item or no tick at all. */
  private place(itemKey: string): { listId: string; key: string } | null {
    if (!itemKey.startsWith(this.prefix)) return null;
    const rest = itemKey.slice(this.prefix.length);
    const at = rest.indexOf(":");
    if (at <= 0) return null;
    return { listId: rest.slice(0, at), key: rest.slice(at + 1) };
  }

  private store(listId: string, key: string, entry: TickEntry): void {
    if (!this.canPersist) {
      // The line's older press, stored before storage filled, must not replay on a later launch.
      this.unstore(listId, key);
      return;
    }
    const press: TickPress = {
      v: STORE_VERSION,
      ticked: entry.ticked,
      seen: entry.seen,
      at: entry.at,
      name: entry.name,
    };
    try {
      this.storage!.setItem(this.itemKey(listId, key), JSON.stringify(press));
    } catch {
      // A full storage: this entry and every later one live in memory, as in a private window.
      // The line's older press goes, so it never replays over this one.
      this.unstore(listId, key);
      this.lostStorage();
    }
  }

  /** Removes the line's stored press. Removing never fills storage, so it runs after a write has failed too. */
  private unstore(listId: string, key: string): void {
    if (!this.storage) return;
    try {
      this.storage.removeItem(this.itemKey(listId, key));
    } catch {
      // Nothing to do: the item stays until sign-out.
    }
  }

  private changed(): void {
    this.version += 1;
    for (const l of this.listeners) l();
  }

  private set(listId: string, key: string, entry: TickEntry): void {
    let list = this.lists.get(listId);
    if (!list) {
      list = new Map();
      this.lists.set(listId, list);
    }
    list.set(key, entry);
    this.lastAt = Math.max(this.lastAt, entry.at);
  }

  private remove(listId: string, key: string): void {
    const list = this.lists.get(listId);
    list?.delete(key);
    if (list?.size === 0) this.lists.delete(listId);
  }

  /**
   * Tests storage, then reads every item stored under this user as a waiting
   * entry. An item that cannot be read is removed, quietly. A press the
   * outbox already holds is kept as it is, so a second load (StrictMode)
   * leaves a held-back press held back.
   */
  load(): void {
    this.probe();
    if (!this.canPersist) {
      this.changed();
      return;
    }
    try {
      const mine: string[] = [];
      for (let i = 0; i < this.storage!.length; i += 1) {
        const k = this.storage!.key(i);
        if (k !== null && this.place(k)) mine.push(k);
      }
      for (const k of mine) {
        const where = this.place(k)!;
        const press = parsePress(this.storage!.getItem(k));
        if (press && this.get(where.listId, where.key)?.at === press.at) continue;
        if (press) this.set(where.listId, where.key, { ...press, state: "waiting", stalled: false, confirmedAt: null });
        else this.storage!.removeItem(k);
      }
    } catch {
      // Unreadable storage: nothing waits from before.
    }
    this.changed();
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Changes whenever an entry does, for `useSyncExternalStore`. */
  getVersion(): number {
    return this.version;
  }

  /**
   * Records a press as the line's one waiting entry, in memory and in
   * storage. It replaces the line's earlier press, and stays held back when
   * that one was: nothing reached the server in between.
   */
  put(listId: string, key: string, press: { ticked: boolean; seen: GrocerySeen; name: string }): TickEntry {
    const at = Math.max(Date.now(), this.lastAt + 1);
    const prev = this.get(listId, key);
    const stalled = prev?.state === "waiting" && prev.stalled;
    const entry: TickEntry = { ...press, at, state: "waiting", stalled, confirmedAt: null };
    this.set(listId, key, entry);
    this.store(listId, key, entry);
    this.changed();
    return entry;
  }

  get(listId: string, key: string): TickEntry | undefined {
    return this.lists.get(listId)?.get(key);
  }

  /** Whether the press made `at` is still the line's latest and still waits: one a later press replaced is not sent. */
  isCurrent(listId: string, key: string, at: number): boolean {
    const entry = this.get(listId, key);
    return entry !== undefined && entry.at === at && entry.state === "waiting";
  }

  /** Every waiting entry, in the order pressed. */
  waiting(): WaitingTick[] {
    const all: WaitingTick[] = [];
    for (const [listId, list] of this.lists) {
      for (const [key, entry] of list) if (entry.state === "waiting") all.push({ listId, key, entry });
    }
    return all.sort((a, b) => a.entry.at - b.entry.at);
  }

  /** How many entries of `listId` the server has not confirmed yet, sent or not. */
  unsavedCount(listId: string): number {
    let n = 0;
    for (const entry of this.lists.get(listId)?.values() ?? []) if (entry.state === "waiting") n += 1;
    return n;
  }

  /** How many entries of `listId` wait with their send held back: the count the screen shows. */
  stalledCount(listId: string): number {
    let n = 0;
    for (const entry of this.lists.get(listId)?.values() ?? []) if (entry.state === "waiting" && entry.stalled) n += 1;
    return n;
  }

  /** The line's waiting entry is held back: it shows the waiting cue until the server answers it. */
  stall(listId: string, key: string): void {
    const entry = this.get(listId, key);
    if (!entry || entry.state !== "waiting" || entry.stalled) return;
    this.set(listId, key, { ...entry, stalled: true });
    this.changed();
  }

  /** Every waiting entry is held back: the browser went offline. */
  stallAll(): void {
    let any = false;
    for (const [listId, list] of this.lists) {
      for (const [key, entry] of list) {
        if (entry.state !== "waiting" || entry.stalled) continue;
        this.set(listId, key, { ...entry, stalled: true });
        any = true;
      }
    }
    if (any) this.changed();
  }

  /**
   * The server confirmed the press made `at`. True when it is still the
   * line's latest press, which then turns `sent`. A later press stays waiting.
   */
  confirm(listId: string, key: string, at: number): boolean {
    if (!this.isCurrent(listId, key, at)) return false;
    const entry = this.get(listId, key)!;
    this.set(listId, key, { ...entry, state: "sent", stalled: false, confirmedAt: ++this.clock });
    this.unstore(listId, key);
    this.changed();
    return true;
  }

  /** The server refused the press made `at`. True when it was the line's latest press, which then goes. */
  refuse(listId: string, key: string, at: number): boolean {
    const entry = this.get(listId, key);
    if (!entry || entry.at !== at) return false;
    this.remove(listId, key);
    this.unstore(listId, key);
    this.changed();
    return true;
  }

  /**
   * Drops the line's press, whatever its state, from memory and storage, with
   * no answer from the server: the line is leaving the list (removed or left
   * off), so a press still waiting must never replay onto it. A send already
   * out finds its press gone and ends.
   */
  discard(listId: string, key: string): void {
    if (!this.get(listId, key)) return;
    this.remove(listId, key);
    this.unstore(listId, key);
    this.changed();
  }

  /** Drops every entry of `listId`, which the server no longer has. Answers how many were waiting. */
  dropList(listId: string): number {
    const list = this.lists.get(listId);
    if (!list) return 0;
    let waiting = 0;
    for (const [key, entry] of list) {
      if (entry.state === "waiting") waiting += 1;
      this.unstore(listId, key);
    }
    this.lists.delete(listId);
    this.changed();
    return waiting;
  }

  /** A read of the list is starting: its place on the outbox's clock. */
  readStarted(): number {
    return ++this.clock;
  }

  /** A read that started at `start` has landed: every entry confirmed before it is in that read, and goes. */
  readLanded(start: number): void {
    let any = false;
    for (const [listId, list] of [...this.lists]) {
      for (const [key, entry] of [...list]) {
        if (entry.state === "sent" && entry.confirmedAt !== null && entry.confirmedAt < start) {
          this.remove(listId, key);
          any = true;
        }
      }
    }
    if (any) this.changed();
  }

  /**
   * Another tab changed a stored item. A new press there shows here too,
   * `stalled` when this device is offline. An item another tab removed was
   * confirmed or refused there, so this tab's copy of that press stops
   * waiting, and goes with the next read. This tab cannot tell which answer
   * it was, so it answers true, and the caller reads the list again. A press
   * that arrived from another tab is sent by that tab, or replayed from
   * storage on the next load, and this tab only draws it. An item that
   * cannot be read changes nothing.
   */
  onStorage(itemKey: string | null, oldValue: string | null, newValue: string | null, stalled: boolean): boolean {
    if (itemKey === null) return false;
    const where = this.place(itemKey);
    if (!where) return false;
    const mine = this.get(where.listId, where.key);
    if (newValue !== null) {
      const next = parsePress(newValue);
      if (!next || (mine && mine.at >= next.at)) return false;
      this.set(where.listId, where.key, { ...next, state: "waiting", stalled, confirmedAt: null });
      this.changed();
      return false;
    }
    const gone = parsePress(oldValue);
    if (!mine || mine.state !== "waiting" || (gone && gone.at !== mine.at)) return false;
    this.set(where.listId, where.key, { ...mine, state: "sent", stalled: false, confirmedAt: ++this.clock });
    this.changed();
    return true;
  }
}
