"use client";

import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import { useFailureLine } from "@/hooks/useFailureLine";
import { getErrorCode } from "@/lib/errors";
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
// recipe and keeps the failure's line for it. The next press on that recipe
// clears the line. The line is the short form a status line says, such as
// "Could not confirm. Try again.", or a refusal's own line. Each fits the
// room of the recipe's figures line, measured: the longest refusal takes two
// lines at 320 pixels wide, as the room holds there, and one from 375.
//
// Nothing crosses from one list to the list another device puts in its
// place (the view stays mounted, so a sheet open over it stays open):
//
// - A count waits with the id of the list it was pressed on, and is never
//   sent once the list shown has another id.
// - The counts shown as pressed and the failures' lines go when the id
//   changes. A failure that answers a send on the list before says why only
//   when it is "The list changed": that line is about the list now shown.
// ---------------------------------------------------------------------------

/** A count asked for, with the list it was pressed on. */
interface Wanted {
  listId: string | null;
  count: number;
}

/** A failure's line, with the list it is shown on. Null: a "list changed" refusal, shown on the list that follows. */
interface Failure {
  listId: string | null;
  line: string;
}

export interface BatchSteps {
  /** The count a recipe's stepper shows: the one pressed while it is on its way, else the list's. */
  countOf: (recipe: GroceryRecipe) => number;
  /** A press on a stepper: shows `next` and sends it. */
  step: (recipe: GroceryRecipe, next: number) => void;
  /** Why the last send of a recipe's count failed, or null. */
  failureOf: (recipe: GroceryRecipe) => string | null;
  /** Clears every failure's line, as the sheet opens. */
  clearFailures: () => void;
}

export function useBatchSteps(list: GroceryList, actions: GroceryActions): BatchSteps {
  const listId = list.list?.id ?? null;
  const [pending, setPending] = useState<ReadonlyMap<string, number>>(new Map());
  const [failures, setFailures] = useState<ReadonlyMap<string, Failure>>(new Map());
  // Another list in place of this one: what was pressed or failed on the one before goes, as the React docs
  // adjust state for a changed prop, in the render that shows the new list.
  const [shownId, setShownId] = useState(listId);
  if (shownId !== listId) {
    setShownId(listId);
    setPending(new Map());
    setFailures((prev) => {
      const next = new Map<string, Failure>();
      for (const [id, f] of prev) if (f.listId === null) next.set(id, { listId, line: f.line });
      return next;
    });
  }
  const failureLine = useFailureLine("status", "save");
  /** Whether a send is on its way: a pressed count shows while one is. */
  const [sending, setSending] = useState(false);
  /** The latest list, for a send that starts after another answered. */
  const latest = useRef(list);
  latest.current = list;
  /** The count each recipe's last press asked for, until it is sent or given up. */
  const wanted = useRef(new Map<string, Wanted>());
  /** A count that landed and the list did not show yet when the next send was chosen: what the server holds. */
  const held = useRef(new Map<string, number>());
  /** The list the held counts landed on. */
  const heldOn = useRef(listId);
  const running = useRef(false);
  /** The list shown when the last send ended. */
  const endedOn = useRef<GroceryList | null>(null);

  /** The held counts, forgotten once another list is shown: they are what the list before held. */
  const heldNow = useCallback((): Map<string, number> => {
    const now = latest.current.list?.id ?? null;
    if (heldOn.current !== now) {
      held.current.clear();
      heldOn.current = now;
    }
    return held.current;
  }, []);

  // With no send on its way, a pressed count goes once the list shows it, or once the list changed after the
  // send ended, which is the answer, so a count another device set meanwhile is not hidden behind it.
  //
  // The last send's answer is in the cache when the loop ends, and it renders in either order with `sending`:
  // - The answer renders first. `endedOn` is then that list, so `moved` is false, and each pressed count goes
  //   as the list shows it.
  // - `sending` turns false first. `endedOn` is then the list before the answer, so `moved` is false and the
  //   pressed counts stay. The answer renders next, `moved` is true, and they all go, now shown by the list.
  // A pressed count never gives way to the list from before its answer, so no count flickers back.
  useEffect(() => {
    const shown = new Map(list.recipes.map((r) => [r.recipe.id, r.batches]));
    const holding = heldNow();
    for (const [id, count] of holding) if (shown.get(id) === count) holding.delete(id);
    if (sending) return;
    const moved = list !== endedOn.current;
    // The list read after the sends ended is what the server holds now.
    if (moved) holding.clear();
    const done = [...pending]
      .filter(([id, count]) => moved || shown.get(id) === count || !shown.has(id))
      .map(([id]) => id);
    if (done.length === 0) return;
    setPending((prev) => {
      const next = new Map(prev);
      for (const id of done) next.delete(id);
      return next;
    });
  }, [list, pending, sending, heldNow]);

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
        const now = latest.current.list?.id ?? null;
        const holding = heldNow();
        const next = [...wanted.current].find(([id, w]) => {
          const on = latest.current.recipes.find((r) => r.recipe.id === id);
          return w.listId !== now || !on || w.count !== (holding.get(id) ?? on.batches);
        });
        // Every count asked for is what the server holds: nothing left to send.
        if (!next) {
          wanted.current.clear();
          break;
        }
        const [id, w] = next;
        const recipe = latest.current.recipes.find((r) => r.recipe.id === id);
        // Pressed on a list that is no longer shown, or for a recipe no longer on it: never sent.
        if (w.listId !== now || !recipe) {
          drop(id);
          continue;
        }
        const done = await actions.setBatches(latest.current, recipe, w.count);
        if (!done.ok) {
          const changed = getErrorCode(done.cause) === "grocery_list_changed";
          const after = latest.current.list?.id ?? null;
          // A failure on a list since replaced says nothing about the list shown, unless it says the list changed.
          if (after === now || changed) {
            const failure: Failure = { listId: changed && after === now ? null : after, line: failureLine(done.cause) };
            setFailures((prev) => new Map(prev).set(id, failure));
          }
          drop(id);
          continue;
        }
        // Landed on the list it was pressed on: held there until the list shows it.
        if ((latest.current.list?.id ?? null) === now) heldNow().set(id, w.count);
      }
    } finally {
      running.current = false;
      endedOn.current = latest.current;
      setSending(false);
    }
  }, [actions, drop, failureLine, heldNow]);

  const step = useCallback(
    (recipe: GroceryRecipe, next: number) => {
      const id = recipe.recipe.id;
      setFailures((prev) => {
        if (!prev.has(id)) return prev;
        const without = new Map(prev);
        without.delete(id);
        return without;
      });
      wanted.current.set(id, { listId: latest.current.list?.id ?? null, count: next });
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

  const failureOf = useCallback(
    (recipe: GroceryRecipe) => {
      const f = failures.get(recipe.recipe.id);
      return f && (f.listId === null || f.listId === listId) ? f.line : null;
    },
    [failures, listId],
  );
  const clearFailures = useCallback(() => setFailures(new Map()), []);

  return { countOf, step, failureOf, clearFailures };
}
