"use client";

import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import type { GroceryList, GroceryRecipe } from "@hovimestari/types";
import { useCallback, useEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// The batch steppers' sends. A press shows its count at once and sends it.
//
// One send at a time for the whole list, whichever recipe: each answer is
// the whole list, so two sends on their way at once could answer out of
// order, and the older answer would put a recipe's old count back in the
// cache. Presses made while a send is on its way wait, and only each
// recipe's latest count is sent, so quick presses end on the count last
// shown. Each send names the list as it is then, with the servings and days
// it shows. A recipe that left the list meanwhile is not sent, and its count
// goes.
//
// The view holds this, not the sheet, so a send keeps its place in the one
// queue when the sheet closes and opens again.
//
// A pressed count shows while sends are on their way, and after, until the
// list shows it. A send that fails puts the list's own count back for that
// recipe and answers the failure's line. A press clears the line.
// ---------------------------------------------------------------------------

export interface BatchSteps {
  /** The count a recipe's stepper shows: the one pressed while it is on its way, else the list's. */
  countOf: (recipe: GroceryRecipe) => number;
  /** A press on a stepper: shows `next` and sends it. */
  step: (recipe: GroceryRecipe, next: number) => void;
  /** Why the last send failed, or null. */
  failure: string | null;
  /** Clears the failure's line, as the sheet opens. */
  clearFailure: () => void;
}

export function useBatchSteps(list: GroceryList, actions: GroceryActions): BatchSteps {
  const [pending, setPending] = useState<ReadonlyMap<string, number>>(new Map());
  const [failure, setFailure] = useState<string | null>(null);
  /** Whether a send is on its way: a pressed count shows while one is. */
  const [sending, setSending] = useState(false);
  /** The latest list, for a send that starts after another answered. */
  const latest = useRef(list);
  latest.current = list;
  /** The count each recipe's last press asked for, until it is sent or given up. */
  const wanted = useRef(new Map<string, number>());
  /** A count that landed and the list did not show yet when the next send was chosen: what the server holds. */
  const held = useRef(new Map<string, number>());
  const running = useRef(false);
  /** The list shown when the last send ended. */
  const endedOn = useRef<GroceryList | null>(null);

  // With no send on its way, a pressed count goes once the list shows it, or once the list changed after the
  // send ended, which is the answer, so a count another device set meanwhile is not hidden behind it.
  useEffect(() => {
    const shown = new Map(list.recipes.map((r) => [r.recipe.id, r.batches]));
    for (const [id, count] of held.current) if (shown.get(id) === count) held.current.delete(id);
    if (sending) return;
    const moved = list !== endedOn.current;
    // The list read after the sends ended is what the server holds now.
    if (moved) held.current.clear();
    const done = [...pending]
      .filter(([id, count]) => moved || shown.get(id) === count || !shown.has(id))
      .map(([id]) => id);
    if (done.length === 0) return;
    setPending((prev) => {
      const next = new Map(prev);
      for (const id of done) next.delete(id);
      return next;
    });
  }, [list, pending, sending]);

  const drop = useCallback((id: string) => {
    wanted.current.delete(id);
    setPending((prev) => {
      const next = new Map(prev);
      next.delete(id);
      return next;
    });
  }, []);

  const run = useCallback(async (): Promise<void> => {
    if (running.current) return;
    running.current = true;
    setSending(true);
    try {
      for (;;) {
        const next = [...wanted.current].find(([id]) => {
          const on = latest.current.recipes.find((r) => r.recipe.id === id);
          return !on || wanted.current.get(id) !== (held.current.get(id) ?? on.batches);
        });
        // Every count asked for is what the server holds: nothing left to send.
        if (!next) {
          wanted.current.clear();
          break;
        }
        const [id, target] = next;
        const recipe = latest.current.recipes.find((r) => r.recipe.id === id);
        if (!recipe) {
          drop(id);
          continue;
        }
        const done = await actions.setBatches(latest.current, recipe, target);
        if (!done.ok) {
          setFailure(done.failure);
          drop(id);
          continue;
        }
        held.current.set(id, target);
      }
    } finally {
      running.current = false;
      endedOn.current = latest.current;
      setSending(false);
    }
  }, [actions, drop]);

  const step = useCallback(
    (recipe: GroceryRecipe, next: number) => {
      const id = recipe.recipe.id;
      setFailure(null);
      wanted.current.set(id, next);
      setPending((prev) => new Map(prev).set(id, next));
      void run();
    },
    [run],
  );

  const countOf = useCallback(
    (recipe: GroceryRecipe) => {
      const pressed = pending.get(recipe.recipe.id);
      return pressed === undefined ? recipe.batches : pressed;
    },
    [pending],
  );

  const clearFailure = useCallback(() => setFailure(null), []);

  return { countOf, step, failure, clearFailure };
}
