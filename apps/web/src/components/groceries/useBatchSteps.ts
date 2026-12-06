"use client";

import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import type { GroceryList, GroceryRecipe } from "@hovimestari/types";
import { useCallback, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// The batch steppers' sends. A press shows its count at once and sends it.
// Presses on one recipe go out one at a time, and only the latest count is
// sent once the one on its way has answered, so quick presses end on the
// count last shown and never on an older one landing late. Each send names
// the list as it is then, with the servings and days it shows.
//
// A send that fails puts the list's own count back for that recipe and
// answers the failure's line. A press clears the line.
// ---------------------------------------------------------------------------

export interface BatchSteps {
  /** The count a recipe's stepper shows: the one pressed while it is on its way, else the list's. */
  countOf: (recipe: GroceryRecipe) => number;
  /** A press on a stepper: shows `next` and sends it. */
  step: (recipe: GroceryRecipe, next: number) => void;
  /** Why the last send failed, or null. */
  failure: string | null;
}

export function useBatchSteps(list: GroceryList, actions: GroceryActions): BatchSteps {
  const [pending, setPending] = useState<ReadonlyMap<string, number>>(new Map());
  const [failure, setFailure] = useState<string | null>(null);
  /** The latest list, for a send that starts after another answered. */
  const latest = useRef(list);
  latest.current = list;
  /** The count each recipe's last press asked for, the recipes with a send on its way, and those whose last count landed. */
  const wanted = useRef(new Map<string, number>());
  const sending = useRef(new Set<string>());
  const landed = useRef(new Set<string>());

  // A count that landed stays shown until the list shows it, then the list's own count shows, also when it changes later.
  useEffect(() => {
    if (landed.current.size === 0) return;
    const done = [...landed.current];
    landed.current.clear();
    setPending((prev) => {
      const next = new Map(prev);
      for (const id of done) next.delete(id);
      return next;
    });
  }, [list]);

  const drop = useCallback((id: string) => {
    wanted.current.delete(id);
    setPending((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const send = useCallback(
    async (id: string): Promise<void> => {
      sending.current.add(id);
      // What the server holds for the recipe, as far as this device knows: the list's, then each count that landed.
      let held = latest.current.recipes.find((r) => r.recipe.id === id)?.batches;
      try {
        for (;;) {
          const target = wanted.current.get(id);
          const recipe = latest.current.recipes.find((r) => r.recipe.id === id);
          if (target === undefined || !recipe) break;
          if (target === held) {
            wanted.current.delete(id);
            landed.current.add(id);
            break;
          }
          const done = await actions.setBatches(latest.current, recipe, target);
          if (!done.ok) {
            setFailure(done.failure);
            drop(id);
            break;
          }
          held = target;
        }
      } finally {
        sending.current.delete(id);
      }
    },
    [actions, drop],
  );

  const step = useCallback(
    (recipe: GroceryRecipe, next: number) => {
      const id = recipe.recipe.id;
      setFailure(null);
      landed.current.delete(id);
      wanted.current.set(id, next);
      setPending((prev) => new Map(prev).set(id, next));
      if (!sending.current.has(id)) void send(id);
    },
    [send],
  );

  const countOf = useCallback((recipe: GroceryRecipe) => pending.get(recipe.recipe.id) ?? recipe.batches, [pending]);

  return { countOf, step, failure };
}
