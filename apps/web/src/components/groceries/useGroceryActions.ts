"use client";

import { useFailureLine } from "@/hooks/useFailureLine";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { changeGroceryLine, setGroceryDays } from "@/lib/api/groceries";
import { getErrorCode } from "@/lib/errors";
import { OfflineError } from "@/lib/failure";
import { newId } from "@/lib/newId";
import { queryKeys } from "@/lib/queryKeys";
import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

// ---------------------------------------------------------------------------
// The list's writes from the screen, other than a tick (useTick): choosing
// the days and putting a left-off line back. Each waits for the answer,
// which is the whole list, and puts it in the cache. A press while the app
// knows it is offline sends nothing and answers the offline line.
//
// A refusal because the list changed meanwhile (another device or an
// assistant moved or cleared it) reads the list again, so the screen shows
// it as it is.
// ---------------------------------------------------------------------------

/** How a write went: done, or the line to show. */
export type GroceryOutcome = { ok: true } | { ok: false; failure: string; cause: unknown };

export interface GroceryActions {
  /** Starts a list on `from` to `to`, or moves the one shown there. */
  setDays: (shown: GroceryList, from: string, to: string) => Promise<GroceryOutcome>;
  /** Puts a line left off back on this and later lists. */
  putBack: (listId: string, line: GroceryLine) => Promise<GroceryOutcome>;
}

export function useGroceryActions(): GroceryActions {
  const client = useQueryClient();
  const failureLine = useFailureLine("form");
  const offline = useKnownOffline();

  /** Runs one write that answers the list, and puts the answer in the cache. */
  const write = useCallback(
    async (send: () => Promise<GroceryList>): Promise<GroceryOutcome> => {
      if (offline) {
        const cause = new OfflineError();
        return { ok: false, failure: failureLine(cause), cause };
      }
      try {
        const list = await send();
        // A read already out would answer the list from before this write.
        await client.cancelQueries({ queryKey: queryKeys.groceryList() });
        client.setQueryData(queryKeys.groceryList(), list);
        return { ok: true };
      } catch (cause) {
        if (getErrorCode(cause) === "grocery_list_changed") {
          void client.invalidateQueries({ queryKey: queryKeys.groceryList() });
        }
        return { ok: false, failure: failureLine(cause), cause };
      }
    },
    [client, failureLine, offline],
  );

  const setDays = useCallback(
    (shown: GroceryList, from: string, to: string) =>
      write(() => setGroceryDays({ id: newId(), ifList: shown.list?.id ?? null, from, to })),
    [write],
  );

  const putBack = useCallback(
    (listId: string, line: GroceryLine) => write(() => changeGroceryLine(listId, { key: line.key, leftOff: false })),
    [write],
  );

  return { setDays, putBack };
}
