"use client";

import { useToast } from "@/components/ui/Toast";
import { useToday } from "@/hooks/useToday";
import { useCallback, useEffect, useMemo, useRef } from "react";
import { toastFailure, type FavouritePress } from "./useFavouriteMarks";
import { useHeldMembership, type HeldMembership } from "./useHeldMembership";

// ---------------------------------------------------------------------------
// The stars on a page's rows, for a host whose lists sit in parts it does
// not draw itself, such as the Library's food lists inside the food finder.
//
// - `useRowStars(press)`: the host's. It gives every list the press of a
//   star, whose failure line shows as a toast, whether writes wait, and the
//   items the host lets go (`forget`): one deleted or found gone, so a list
//   that held its row lets it leave.
// - `useHeldStars(items, …, stars)`: a list's. It draws the list's rows and
//   turns a row's star. With a `key`, the rows hold their order and their
//   set while it holds (`useHeldMembership`): a row whose star was pressed
//   stays, drawn as the press left it, and a later read never moves a row.
//   Without one, or without `stars`, the rows follow the list's data, and a
//   press is only sent.
// ---------------------------------------------------------------------------

/** What a host gives its lists for the stars on their rows. */
export interface RowStars<T> {
  /** Writes wait: the stars dim and a press sends nothing. */
  held: boolean;
  /** Sends a press of the item's star. Its failure line shows as a toast. */
  press: (item: T) => FavouritePress;
  /** Hears each item the host lets go of. Returns the way to stop hearing. */
  onForget: (listener: (id: string) => void) => () => void;
}

export function useRowStars<T>(send: (item: T) => FavouritePress): RowStars<T> & { forget: (id: string) => void } {
  const toast = useToast();
  const { holding } = useToday();
  const listeners = useRef(new Set<(id: string) => void>());
  const press = useCallback(
    (item: T): FavouritePress => {
      const sent = send(item);
      toastFailure(sent, toast);
      return sent;
    },
    [send, toast],
  );
  const onForget = useCallback((listener: (id: string) => void) => {
    listeners.current.add(listener);
    return () => void listeners.current.delete(listener);
  }, []);
  const forget = useCallback((id: string) => {
    for (const listener of listeners.current) listener(id);
  }, []);
  return useMemo(() => ({ held: holding, press, onForget, forget }), [forget, holding, onForget, press]);
}

/**
 * Records a press of a row's star on a held list: the row as the press left
 * it, then as its answer leaves it. A row gone has left the lists, so it
 * leaves this one too. A mark put back draws the row as it went back.
 */
function recordStarPress<T>(
  press: FavouritePress,
  row: T,
  id: string,
  marked: (row: T, favourite: boolean) => T,
  { pressed, forget }: Pick<HeldMembership<T>, "pressed" | "forget">,
): void {
  if (!press.sent) return;
  pressed(marked(row, press.favourite));
  void press.answer.then((answer) => {
    if (answer.ok) return;
    if (answer.gone) forget(id);
    else if (answer.back !== null) pressed(marked(row, answer.back));
  });
}

export interface HeldStars<T> {
  /** The rows to draw, undefined until `items` first is. */
  rows: readonly T[] | undefined;
  /** Turns a row's star. */
  toggle: (row: T) => void;
}

export function useHeldStars<T>(
  items: readonly T[] | undefined,
  /** The row's id. Pass a function that keeps its identity across renders. */
  idOf: (item: T) => string,
  /** The row with its star turned. */
  marked: (row: T, favourite: boolean) => T,
  /** Everything that decides which rows the list holds and their order, or null for rows that follow the data. */
  key: string | null,
  stars: RowStars<T> | undefined,
): HeldStars<T> {
  const membership = useHeldMembership(items, idOf, key ?? "");
  const { pressed, forget } = membership;
  // Only a list that holds its rows records presses, and hears the items let go.
  const holds = key !== null && stars !== undefined;
  const onForget = holds ? stars.onForget : undefined;
  useEffect(() => onForget?.(forget), [onForget, forget]);
  const press = stars?.press;
  const toggle = useCallback(
    (row: T) => {
      if (press === undefined) return;
      const sent = press(row);
      if (holds) recordStarPress(sent, row, idOf(row), marked, { pressed, forget });
    },
    [forget, holds, idOf, marked, press, pressed],
  );
  return { rows: holds ? membership.rows : items, toggle };
}
