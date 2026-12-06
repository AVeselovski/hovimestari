"use client";

import type { ToastApi } from "@/components/ui/Toast";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { useToday } from "@/hooks/useToday";
import { setRecipeFavourite } from "@/lib/api/recipes";
import { getErrorCode } from "@/lib/errors";
import { OfflineError } from "@/lib/failure";
import { afterRecipeFavourite, afterRecipeGone } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import { putRecipeFavourite } from "@/lib/recipeCache";
import type { RecipeSummary } from "@hovimestari/types";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

// ---------------------------------------------------------------------------
// useRecipeFavourite: a recipe's favourite star, pressed from its row or its
// page. The shape is the food favourite's (components/foods/useFavourite.ts):
// marks are mutations under one key, counted with `isMutating`, with the
// server's last confirmed mark kept per query client.
//
// - A press sends the opposite of the mark the person last pressed for the
//   recipe while that press is out, and otherwise the opposite of the star
//   the pressed control shows (the `recipe` the caller drew from). Two quick
//   presses send on, then off. Another cached read is never asked: the page
//   and the list can hold different reads, and the press follows the one the
//   person sees.
// - The star turns at once, in every cached place (`putRecipeFavourite`).
// - Marks of one recipe reach the server one after another, so the last
//   press is the one the server keeps.
// - The lists are read again only once the last mark out, of any recipe, has
//   settled. A read that answered while another mark was out would draw that
//   mark's star the old way until its own read landed.
// - A failure puts back what the server last confirmed for that recipe, and
//   only when no later press of it is out: a later press, and every other
//   recipe's star, stand. A recipe found gone leaves every list
//   (`afterRecipeGone`), and its page is never read again.
// - The callbacks live on the mutation, so a mark settles, rolls back and
//   reads again after the screen that sent it has gone. A mark lets the next
//   one of its recipe go once its request has an answer, and again when it
//   settles, so even a mark that fails before its request leaves the queue.
//   Every write answers within the API client's timeout, so the count always
//   comes back down.
// ---------------------------------------------------------------------------

/** How a failed mark ended. */
export type FavouriteAnswer =
  | { ok: true }
  | {
      ok: false;
      /** The line to show, or null when a later press of the recipe decides and there is nothing to say. */
      failure: string | null;
      /** The mark the star went back to, or null when nothing was put back. */
      back: boolean | null;
      /** The recipe is gone: it has left the lists. */
      gone: boolean;
    };

/** A press: nothing sent (writes wait, or known offline, with its line), or the mark sent and its answer. */
export type FavouritePress =
  { sent: false; failure: string | null } | { sent: true; favourite: boolean; answer: Promise<FavouriteAnswer> };

/** Every favourite mark runs under this key, so the marks out can be counted. */
const MARK_KEY = ["recipeFavourite"] as const;

interface Mark {
  id: string;
  favourite: boolean;
  /** Settles when the previous mark of this recipe has had its answer. */
  turn: Promise<void>;
  /** Lets the next mark of this recipe go. Calling it again does nothing. */
  done: () => void;
  /** Set on a failure: the mark put back, and whether the recipe is gone. */
  failed?: { back: boolean | null; gone: boolean };
}

/** The recipe's marks out: what the server last confirmed, the last press, and the end of its queue. */
interface Run {
  confirmed: boolean;
  wanted: boolean;
  tail: Promise<void>;
}

interface Ledger {
  runs: Map<string, Run>;
  /** The recipes marked since the lists were last read, whose pages are read with them. */
  touched: Set<string>;
}

const ledgers = new WeakMap<QueryClient, Ledger>();
function ledgerOf(client: QueryClient): Ledger {
  let ledger = ledgers.get(client);
  if (!ledger) {
    ledger = { runs: new Map(), touched: new Set() };
    ledgers.set(client, ledger);
  }
  return ledger;
}

export function useRecipeFavourite(): (recipe: RecipeSummary) => FavouritePress {
  const client = useQueryClient();
  const failureLine = useFailureLine("form");
  const offline = useKnownOffline();
  const { holding } = useToday();

  const mutation = useMutation({
    mutationKey: MARK_KEY,
    networkMode: "always",
    mutationFn: async ({ id, favourite, turn, done }: Mark): Promise<void> => {
      await turn;
      try {
        await setRecipeFavourite(id, favourite);
      } finally {
        done();
      }
    },
    onMutate: async ({ id, favourite }): Promise<void> => {
      // A read already out would answer the old mark over the new one.
      await client.cancelQueries({ queryKey: queryKeys.recipes() });
      putRecipeFavourite(client, id, favourite);
    },
    onSuccess: (_data, { id, favourite }) => {
      const run = ledgerOf(client).runs.get(id);
      if (run) run.confirmed = favourite;
    },
    onError: (err, mark) => {
      // A later press of this recipe is out: it sets the mark the person left.
      if (marksOut(client, mark.id) > 1) {
        mark.failed = { back: null, gone: false };
        return;
      }
      const gone = getErrorCode(err) === "recipe_not_found";
      if (gone) {
        void afterRecipeGone(client, mark.id);
        mark.failed = { back: null, gone: true };
        return;
      }
      const back = ledgerOf(client).runs.get(mark.id)?.confirmed ?? !mark.favourite;
      putRecipeFavourite(client, mark.id, back);
      mark.failed = { back, gone: false };
    },
    onSettled: (_data, _err, mark) => {
      const { id } = mark;
      mark.done();
      const ledger = ledgerOf(client);
      const gone = mark.failed?.gone === true;
      // A recipe found gone is never read again: `afterRecipeGone` has marked its page stale.
      if (gone) ledger.touched.delete(id);
      else ledger.touched.add(id);
      if (marksOut(client, id) <= 1) ledger.runs.delete(id);
      if (marksOut(client) > 1) return;
      const ids = [...ledger.touched];
      ledger.touched.clear();
      // `afterRecipeGone` reads the lists again already.
      if (gone && ids.length === 0) return;
      // Not waited for, so this mark stops counting as out while the read runs.
      void afterRecipeFavourite(client, ids);
    },
  });
  const { mutateAsync } = mutation;

  return useCallback(
    (recipe: RecipeSummary): FavouritePress => {
      if (holding) return { sent: false, failure: null };
      if (offline) return { sent: false, failure: failureLine(new OfflineError()) };
      const { runs } = ledgerOf(client);
      const prior = runs.get(recipe.id);
      const now = prior?.wanted ?? recipe.favourite;
      const favourite = !now;
      const run: Run = prior ?? { confirmed: now, wanted: favourite, tail: Promise.resolve() };
      run.wanted = favourite;
      const turn = run.tail;
      let done!: () => void;
      run.tail = new Promise<void>((resolve) => (done = resolve));
      runs.set(recipe.id, run);
      const mark: Mark = { id: recipe.id, favourite, turn, done };
      const answer = mutateAsync(mark).then(
        (): FavouriteAnswer => ({ ok: true }),
        (err: unknown): FavouriteAnswer => {
          const failed = mark.failed ?? { back: null, gone: false };
          return { ok: false, failure: failed.back === null && !failed.gone ? null : failureLine(err), ...failed };
        },
      );
      return { sent: true, favourite, answer };
    },
    [client, failureLine, holding, mutateAsync, offline],
  );
}

/** Shows a press's failure line: at once when nothing was sent, or once its answer has one. */
export function toastFailure(press: FavouritePress, toast: ToastApi): void {
  if (!press.sent) {
    if (press.failure !== null) toast.show({ message: press.failure });
    return;
  }
  void press.answer.then((answer) => {
    if (!answer.ok && answer.failure !== null) toast.show({ message: answer.failure });
  });
}

/** The favourite marks out, of one recipe or of all. A mark settling still counts itself. */
function marksOut(client: QueryClient, id?: string): number {
  return client.isMutating({
    mutationKey: MARK_KEY,
    predicate: id === undefined ? undefined : (m) => (m.state.variables as Mark | undefined)?.id === id,
  });
}
