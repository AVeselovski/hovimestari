"use client";

import { keepShownRows } from "@/lib/heldRows";
import { useCallback, useState } from "react";

// ---------------------------------------------------------------------------
// useHeldMembership: nothing moves when a row's star is pressed. A list
// narrowed by a filter, such as the Library's Favourites chip, would drop a
// row the moment its star is pressed off. This keeps it.
//
// - `key` is everything that decides which rows the list holds: the search,
//   the chips, the bounds and the order. While it holds, `rows` keeps the
//   rows in the order they were shown, each with its latest data from
//   `items` where `items` holds it (`keepShownRows`).
// - `pressed(row)` records a row as the person's press left it, before the
//   write is sent. A row that leaves `items` while the key holds stays, drawn
//   from that record, only if its star was pressed in this list. Any other
//   row that leaves `items` leaves the screen: a row deleted, or changed on
//   another device.
// - A row new to `items` while the key holds joins at the end.
// - When the key changes, `rows` is `items` again and the records are let
//   go. A list that unmounts, when the page is left, lets them go too.
// - `forget(id)` lets one record go, so a row deleted after its star was
//   pressed leaves the list.
//
// The record is the row's data, not its id, because a list can lose the row
// from its cache at the press (a favourites list drops an unstarred food at
// once): an id alone would have nothing to draw.
// ---------------------------------------------------------------------------

export interface HeldMembership<T> {
  /** The rows to draw, undefined until `items` first is. */
  rows: readonly T[] | undefined;
  /** Records a row as the person's press left it. Call it before the write is sent. */
  pressed: (row: T) => void;
  /** Lets the record of this row go. */
  forget: (id: string) => void;
}

interface Held<T> {
  key: string;
  shown: readonly T[] | undefined;
  records: ReadonlyMap<string, T>;
}

const NONE: ReadonlyMap<string, never> = new Map<string, never>();

export function useHeldMembership<T>(
  items: readonly T[] | undefined,
  /** The row's id. Pass a function that keeps its identity across renders. */
  idOf: (item: T) => string,
  key: string,
): HeldMembership<T> {
  // State set during render, so a render React throws away leaves nothing behind.
  const [held, setHeld] = useState<Held<T>>({ key, shown: items, records: NONE });
  let next = held;
  if (held.key !== key) {
    next = { key, shown: items, records: NONE };
  } else if (items !== undefined) {
    const shown =
      held.shown === undefined
        ? items
        : keepShownRows(held.shown, items, idOf, { gone: (_row, id) => held.records.get(id), join: true });
    if (shown !== held.shown) next = { ...held, shown };
  }
  if (next !== held) setHeld(next);

  const pressed = useCallback(
    (row: T) => setHeld((h) => ({ ...h, records: new Map(h.records).set(idOf(row), row) })),
    [idOf],
  );
  const forget = useCallback((id: string) => {
    setHeld((h) => {
      if (!h.records.has(id)) return h;
      const records = new Map(h.records);
      records.delete(id);
      return { ...h, records };
    });
  }, []);

  return { rows: next.shown, pressed, forget };
}
