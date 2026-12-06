"use client";

import { seenOf } from "@/components/groceries/groceryLine";
import type { TickEntry } from "@/components/groceries/tickOutbox";
import { useTickOutbox, useTickVersion } from "@/components/groceries/TickOutboxProvider";
import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { useCallback, useSyncExternalStore } from "react";

// ---------------------------------------------------------------------------
// Ticking a line of the shown list. A press goes into the outbox, which
// draws it at once and sends it (TickOutboxProvider). A row reads what to
// draw from `shownTick`: the outbox's entry over the server's line.
//
// The tick is the one write that does not fail at once offline. Every other
// write refuses to send while the app knows it is offline, because a write
// queued for later would be lost if the app closed first. A tick is in the
// device's storage before it is sent, so a closed app loses nothing where
// the device can store it, and it goes out once the browser is back online
// or the app next opens online.
// ---------------------------------------------------------------------------

/** What a row draws for its tick. */
export interface ShownTick {
  ticked: boolean;
  /** The press waits with its send held back: offline, or failed and waiting to be tried again. */
  waiting: boolean;
  /** What a lapsed tick asks more of. A press of this device takes it away. */
  more: GroceryLine["more"];
}

/** The tick a row draws, from the line and the outbox's entry for it. */
export function shownTick(line: GroceryLine, entry: TickEntry | undefined): ShownTick {
  if (!entry) return { ticked: line.ticked, waiting: false, more: line.more };
  return { ticked: entry.ticked, waiting: entry.state === "waiting" && entry.stalled, more: null };
}

/**
 * The outbox's entry for one line, for a row to draw. It reads only the
 * outbox, which never changes, and subscribes to it, so the row redraws when
 * that entry changes and not when another does: an entry keeps its identity
 * until it changes.
 */
export function useTickEntry(listId: string | null, key: string): TickEntry | undefined {
  const { outbox } = useTickOutbox();
  const subscribe = useCallback(
    (listener: () => void) => (outbox ? outbox.subscribe(listener) : () => undefined),
    [outbox],
  );
  const read = useCallback(() => (outbox && listId ? outbox.get(listId, key) : undefined), [outbox, listId, key]);
  return useSyncExternalStore(subscribe, read, read);
}

export interface TickApi {
  /** The outbox's entry for a line of this list now, for a press. A row draws through `useTickEntry`. */
  entryOf: (key: string) => TickEntry | undefined;
  /** Ticks or unticks a line. */
  tick: (line: GroceryLine, ticked: boolean) => void;
  /** How many presses on this list wait with their send held back: the count the screen shows. */
  waiting: number;
  /** False when the device's storage is not there or full: the ticks live only while the app is open. */
  persistent: boolean;
}

export function useTick(list: GroceryList): TickApi {
  const { outbox, press } = useTickOutbox();
  // The count and `persistent` are read from the outbox: redraw whenever it changes.
  useTickVersion();
  const head = list.list;
  const listId = head?.id ?? null;
  const from = head?.from ?? "";
  const to = head?.to ?? "";
  const entryOf = useCallback(
    (key: string) => (outbox && listId ? outbox.get(listId, key) : undefined),
    [outbox, listId],
  );
  const tick = useCallback(
    (line: GroceryLine, ticked: boolean) => {
      if (!listId) return;
      press(listId, line.key, { ticked, seen: seenOf(line, { from, to }), name: line.name });
    },
    [listId, from, to, press],
  );
  return {
    entryOf,
    tick,
    waiting: outbox && listId ? outbox.stalledCount(listId) : 0,
    persistent: outbox?.persistent ?? true,
  };
}
