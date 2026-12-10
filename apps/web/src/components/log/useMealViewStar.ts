"use client";

import { useToday } from "@/hooks/useToday";
import { savedMealsQuery } from "@/lib/queryOptions";
import type { SavedMeal } from "@hovimestari/types";
import { useQueries } from "@tanstack/react-query";
import { useLayoutEffect, useRef, useState } from "react";
import { isFavouriteMeal, useMealFavourite } from "./useMealFavourite";

// ---------------------------------------------------------------------------
// useMealViewStar: the favourite star in the log sheet's meal view.
//
// - `on(meal)`: a press still out first, else the meal's mark as the cached
//   lists hold it now, else as the view was opened on it. So the view's star
//   and the meal's row always agree once a press has its answer.
// - `toggle(meal)`: turns the star from what it shows. The marks follow every
//   favourite's rules (`useMealFavourite`). An earlier press's answer never
//   overwrites a later press.
// - A press that sends nothing (known offline) and a mark the server refused
//   say why through `onFailure`. A meal a press finds gone calls `onGone`,
//   while the view still shows that meal.
// - `held`: writes wait, so the star dims and a press sends nothing.
// ---------------------------------------------------------------------------

export interface MealViewStar {
  on: (meal: SavedMeal) => boolean;
  toggle: (meal: SavedMeal) => void;
  held: boolean;
}

/** The last press of the meal on show. */
interface Press {
  id: string;
  seq: number;
  /** The mark on its way, or null once its answer has landed. */
  pending: boolean | null;
}

export function useMealViewStar(
  /** The meal on show, or null while none is. */
  id: string | null,
  { onFailure, onGone }: { onFailure: (line: string) => void; onGone: (id: string) => void },
): MealViewStar {
  const { holding } = useToday();
  const press = useMealFavourite();
  // Subscribed for their data, never fetched from here: the lists fetch themselves.
  const lists = useQueries({
    queries: [false, true].map((archived) => ({ ...savedMealsQuery(archived), enabled: false })),
  });
  const [last, setLast] = useState<Press | null>(null);
  const seq = useRef(0);
  const shown = useRef(id);
  const callbacks = useRef({ onFailure, onGone });
  useLayoutEffect(() => {
    shown.current = id;
    callbacks.current = { onFailure, onGone };
  });

  function cached(meal: SavedMeal): SavedMeal | undefined {
    for (const list of lists) {
      const found = list.data?.meals.find((m) => m.id === meal.id);
      if (found) return found;
    }
    return undefined;
  }

  function on(meal: SavedMeal): boolean {
    const mine = last !== null && last.id === meal.id ? last.pending : null;
    return mine ?? isFavouriteMeal(cached(meal) ?? meal);
  }

  function toggle(meal: SavedMeal): void {
    const now = ++seq.current;
    const sent = press({ ...meal, favourite: on(meal) });
    if (!sent.sent) {
      if (sent.failure !== null) callbacks.current.onFailure(sent.failure);
      return;
    }
    setLast({ id: meal.id, seq: now, pending: sent.favourite });
    void sent.answer.then((answer) => {
      setLast((p) => (p !== null && p.id === meal.id && p.seq === now ? { ...p, pending: null } : p));
      if (answer.ok) return;
      if (answer.gone) {
        if (shown.current === meal.id) callbacks.current.onGone(meal.id);
      } else if (answer.failure !== null) callbacks.current.onFailure(answer.failure);
    });
  }

  return { on, toggle, held: holding };
}
