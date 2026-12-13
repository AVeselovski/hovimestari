"use client";

import { useFailureLine } from "@/hooks/useFailureLine";
import { useToday } from "@/hooks/useToday";
import { useLayoutEffect, useRef, useState } from "react";
import type { FavouritePress, Markable } from "./useFavouriteMarks";

// ---------------------------------------------------------------------------
// useViewStar: the favourite star in a log sheet view of an item that is
// not a food: a saved meal (`useMealViewStar`) or a recipe
// (`useRecipeViewStar`). One rule for both:
//
// - `on(item)`: a press still out first, else the item's mark as the cached
//   lists hold it now, else as the view was opened on it. So the view's star
//   and the item's row always agree once a press has its answer.
// - `toggle(item)`: turns the star from what it shows. The marks follow every
//   favourite's rules (components/items/useFavouriteMarks.ts). An earlier
//   press's answer never overwrites a later press.
// - A press that sends nothing (known offline) and a mark the server refused
//   say why through `onFailure`, in the status line's own short words
//   (`useFailureLine("status", "save")`): the status line has one line of
//   room. An item a press finds gone calls `onGone`, while the view still
//   shows that item.
// - `held`: writes wait, so the star dims and a press sends nothing.
//
// A food's view keeps its own star (components/foods/useFoodViewState.ts):
// the Library's food view shows its line in its body, and a food is found
// gone through its detail as well as through a mark.
// ---------------------------------------------------------------------------

export interface ViewStar<T> {
  on: (item: T) => boolean;
  toggle: (item: T) => void;
  held: boolean;
}

/** An item a view's star marks: its mark is `favourite`. */
export type ViewStarred = Markable & { favourite?: boolean };

export interface ViewStarOptions<T> {
  /** The kind's press (`useFavouriteMarks`). */
  press: (item: T) => FavouritePress;
  /** The item as the cached lists hold it now, or undefined when none does. */
  cached: (id: string) => T | undefined;
  /** Whether the item, as given, is a favourite. */
  favouriteOf: (item: T) => boolean;
  onFailure: (line: string) => void;
  onGone: (id: string) => void;
}

/** The item `id` in the first of `lists` that holds it. */
export function cachedIn<T extends Markable>(lists: readonly (readonly T[] | undefined)[], id: string): T | undefined {
  for (const list of lists) {
    const found = list?.find((item) => item.id === id);
    if (found) return found;
  }
  return undefined;
}

/** The last press of the item on show. */
interface Press {
  id: string;
  seq: number;
  /** The mark on its way, or null once its answer has landed. */
  pending: boolean | null;
}

export function useViewStar<T extends ViewStarred>(
  /** The item on show, or null while none is. */
  id: string | null,
  { press, cached, favouriteOf, onFailure, onGone }: ViewStarOptions<T>,
): ViewStar<T> {
  const { holding } = useToday();
  const lineOf = useFailureLine("status", "save");
  const [last, setLast] = useState<Press | null>(null);
  const seq = useRef(0);
  const shown = useRef(id);
  const callbacks = useRef({ onFailure, onGone, lineOf });
  useLayoutEffect(() => {
    shown.current = id;
    callbacks.current = { onFailure, onGone, lineOf };
  });

  function on(item: T): boolean {
    const mine = last !== null && last.id === item.id ? last.pending : null;
    return mine ?? favouriteOf(cached(item.id) ?? item);
  }

  function toggle(item: T): void {
    const now = ++seq.current;
    const sent = press({ ...item, favourite: on(item) });
    if (!sent.sent) {
      if (sent.failure !== null) callbacks.current.onFailure(callbacks.current.lineOf(sent.error));
      return;
    }
    setLast({ id: item.id, seq: now, pending: sent.favourite });
    void sent.answer.then((answer) => {
      setLast((p) => (p !== null && p.id === item.id && p.seq === now ? { ...p, pending: null } : p));
      if (answer.ok) return;
      if (answer.gone) {
        if (shown.current === item.id) callbacks.current.onGone(item.id);
      } else if (answer.failure !== null) callbacks.current.onFailure(callbacks.current.lineOf(answer.error));
    });
  }

  return { on, toggle, held: holding };
}
