"use client";

import type { AddDone, AddRequest, EntryActions } from "@/hooks/useEntryActions";
import { useFailureLine } from "@/hooks/useFailureLine";
import { getErrorCode } from "@/lib/errors";
import { newId } from "@/lib/newId";
import { pendingIdFor, pendingKey, settlePending } from "@/lib/pendingIds";
import type { AddEntryBody, EntryStatus } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useLayoutEffect, useRef, useState } from "react";

// ---------------------------------------------------------------------------
// useLogAgain: the "+" of the log sheet, which adds a recent or favourite
// item, a saved meal or a recipe again with its last amount in one press.
//
// - The id comes from `pendingIds` under the item's key (the date, the kind
//   and the food, meal or recipe), so a press again after a timeout resends the same
//   id and the server adds one entry.
// - One add at a time: while one runs, every "+" ignores a press.
// - Success, or a replay, hands the toast to `onLogged`, which closes the
//   sheet and shows it once the sheet has closed. The "+" stays busy while
//   the sheet slides out, and the closing sheet swallows a second tap.
// - A failure keeps the sheet open and says so on the header's status line,
//   for 6 seconds or until the next press or keystroke: "You are offline."
//   when nothing was sent, "Could not save. Try again." for a server fault,
//   "Could not confirm. Try again." when no answer came, else the refusal's
//   copy. A food, meal or recipe that is gone goes to
//   `onGone`.
// - An add that may have landed keeps its id for six seconds, as long as its
//   line shows at most (the add path holds it, lib/pendingIds.ts), so
//   pressing "+" again sends the same id and a landed add answers as a
//   replay. An `entry_id_taken` lets the id go: it can never succeed.
//
// The Day tab's "From your library" uses it too, where no sheet closes: there
// the "+" is free again as soon as the add is answered (`staysBusy: false`),
// a failure goes to the toast with the press to send again, and an add that
// sent nothing, because the app asks for today, says so (`onHeld`).
// ---------------------------------------------------------------------------

/** An item "+" can add: what it is and the amount it adds. */
export interface LogAgainItem {
  kind: "food" | "saved_meal" | "recipe";
  /** The food's, the saved meal's or the recipe's id. */
  sourceId: string;
  name: string;
  /** How the amount reads: "200 g", "1 meal", "1 serving". */
  amount: string;
  /** Never eaten before: the amount is one meal or one serving, not a last amount, so "+" is not named "again". */
  first?: boolean;
  /** The request for `id` on `date`, at `status`. */
  body: (id: string, date: string, status: EntryStatus) => AddEntryBody;
}

export interface LogAgain {
  /** The key of the item whose add runs, or null. */
  busyKey: string | null;
  /** The key an item's add is kept under. */
  keyOf: (item: LogAgainItem) => string;
  press: (item: LogAgainItem) => void;
}

/** A failed add: what failed, and the same press again, which resends the same id while the add may have landed. */
export interface LogAgainFailure {
  error: unknown;
  retry: () => void;
}

export interface UseLogAgainOptions {
  /** The sheet's date. */
  date: string;
  /** Eaten on today and past days, planned on a future day, read at the press. */
  statusAt: () => EntryStatus;
  actions: Pick<EntryActions, "add" | "holding">;
  /** The add was answered: close the sheet, then `done.announce()`. */
  onLogged: (done: AddDone) => void;
  /** The food, meal or recipe is gone. */
  onGone: (kind: LogAgainItem["kind"], sourceId: string) => void;
  /** Puts a failure on the sheet's status line, the one the sheet's other messages share. */
  sayFailure: (text: string, failure: LogAgainFailure) => void;
  /** Whether the "+" stays busy once its add is answered, while the sheet that holds it slides out. True by default. */
  staysBusy?: boolean;
  /** The add sent nothing: the app asks the server for today. */
  onHeld?: () => void;
}

export function useLogAgain({
  date,
  statusAt,
  actions,
  onLogged,
  onGone,
  sayFailure,
  staysBusy = true,
  onHeld,
}: UseLogAgainOptions): LogAgain {
  const failureLine = useFailureLine("short", "save");
  const client = useQueryClient();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const busyRef = useRef(false);
  // Try again in a failure's toast presses again with what is current then.
  const pressRef = useRef<(item: LogAgainItem) => void>(() => {});

  // The status is read now, as a press reads it, so a row's busy look matches the press it shows.
  const keyOf = useCallback(
    (item: LogAgainItem, status: EntryStatus = statusAt()) => pendingKey(date, item.kind, item.sourceId, status),
    [date, statusAt],
  );

  const press = useCallback(
    (item: LogAgainItem) => {
      if (busyRef.current || actions.holding) return;
      const status = statusAt();
      const key = keyOf(item, status);
      const requestFor = (id: string): AddRequest => ({
        body: item.body(id, date, status),
        name: item.name,
        amount: item.amount,
        again: () => requestFor(newId()),
      });
      const request = requestFor(pendingIdFor(client, key));
      busyRef.current = true;
      setBusyKey(key);
      void (async () => {
        try {
          const done = await actions.add(request);
          if (done !== "held") {
            // This runs before the busy flag clears, so `onLogged` must not call `press`: it would return unsent.
            onLogged(done);
            // Busy while the sheet slides out, showing what was pressed.
            if (staysBusy) return;
          } else onHeld?.();
        } catch (err) {
          const code = getErrorCode(err);
          if (code === "food_not_found" || code === "saved_meal_not_found" || code === "recipe_not_found")
            onGone(item.kind, item.sourceId);
          else {
            // An id another account holds can never succeed: the next press mints a new one.
            if (code === "entry_id_taken") settlePending(client, request.body.id);
            sayFailure(failureLine(err), { error: err, retry: () => pressRef.current(item) });
          }
        }
        busyRef.current = false;
        setBusyKey(null);
      })();
    },
    [actions, client, date, failureLine, keyOf, onGone, onHeld, onLogged, sayFailure, staysBusy, statusAt],
  );
  useLayoutEffect(() => {
    pressRef.current = press;
  });

  return { busyKey, keyOf, press };
}
