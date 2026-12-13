"use client";

import { seenOf } from "@/components/groceries/groceryLine";
import { tickScope, useTickOutbox } from "@/components/groceries/TickOutboxProvider";
import type { ShownTick } from "@/components/groceries/useTick";
import { useToast, type ToastPress } from "@/components/ui/Toast";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { useFailureLine, type FailureKind } from "@/hooks/useFailureLine";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import {
  addGroceryItem,
  changeGroceryLine,
  clearGroceryList,
  setGroceryBatches,
  setGroceryDays,
  setGroceryRemovals,
  setGroceryTicks,
} from "@/lib/api/groceries";
import { AnsweredRefusal, getErrorCode } from "@/lib/errors";
import { OfflineError, unconfirmed } from "@/lib/failure";
import { newId } from "@/lib/newId";
import { queryKeys } from "@/lib/queryKeys";
import { groceryListQuery } from "@/lib/queryOptions";
import type { GroceryAisle, GroceryLine, GroceryLineChangeBody, GroceryList, GroceryRecipe } from "@hovimestari/types";
import { MutationObserver, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useRef } from "react";

// ---------------------------------------------------------------------------
// The list's writes from the screen, other than a tick (useTick). Each waits
// for the answer, which is the whole list, and puts it in the cache. A press
// while the app knows it is offline sends nothing and answers the offline
// line. Clear answers nothing: the cache then holds no list.
//
// A refusal because the list changed meanwhile (another device or an
// assistant moved or cleared it) reads the list again, so the screen shows
// it as it is.
//
// Waiting presses. A line that leaves the list by the person's own change
// drops this device's press on it first (`withdraw`), so a press held back
// never replays onto it later and brings it back. The withdraw also wakes a
// press waiting to be tried again, so the change is not stuck behind it. A
// removal or a leave off then runs in the line's own mutation scope, behind
// a press already on its way, so that press lands first and the change has
// the last word. When the change fails, the line stays, and the press it
// withdrew is pressed again. Clear drops every press of the list once it
// has landed. A press that lands after Clear is refused as for a list that
// changed, quietly. A batch count, an item, and a name, amount or aisle
// keep the line's key, so they leave its presses alone.
//
// Clear answers nothing, also for a list another device replaced, which it
// leaves as it is. So a clear is followed by a read: a list there means the
// clear met another list, which answers a refusal for a list that changed,
// with that code on its cause.
//
// Undo. A removal and a leave off answer a toast with Undo, which puts back
// what the line showed, ticks included, in one request, and for a ticked
// item a tick after it:
//
// - A removed line not ticked: the removal taken back. A line that asked
//   for more comes back asking for its whole amount: the removal replaced
//   what its tick saw.
// - A removed line that showed ticked: ticked again with what it shows now,
//   which brings it back ticked. The tick goes straight to the server, not
//   through the outbox, because it must land before the read that follows:
//   a tick answers nothing, so the list is then read again.
// - A removed item: added again under its id, name, amount and aisle. The
//   server dropped its tick with it, so a ticked item is ticked again
//   through the outbox once it is back.
// - A line left off: put back in the aisle it was in, with the name and
//   amount it had when the same save changed them. A tick this device had
//   not sent goes again through the outbox.
//
// A failed Undo says so in a toast, with Try again where the request may not
// have landed. An Undo pressed from the keyboard asks the caller to focus
// the line once it is back (`onRestored`).
// ---------------------------------------------------------------------------

/** How a write went: done, or the line to show. */
export type GroceryOutcome = { ok: true } | { ok: false; failure: string; cause: unknown };

/** What an added item holds. `id` is chosen once per item, so the same add sent again is a replay. */
export interface GroceryItemFields {
  id: string;
  name: string;
  amount: string | null;
  aisle: GroceryAisle;
}

export interface GroceryActions {
  /** Starts a list on `from` to `to`, or moves the one shown there. */
  setDays: (shown: GroceryList, from: string, to: string) => Promise<GroceryOutcome>;
  /** Puts a line left off back on this and later lists. */
  putBack: (listId: string, line: GroceryLine) => Promise<GroceryOutcome>;
  /** Sets a recipe's batch count, with the servings and days the list showed. */
  setBatches: (list: GroceryList, recipe: GroceryRecipe, batches: number) => Promise<GroceryOutcome>;
  /** Changes a line's own name, amount or aisle. A leave off goes through `leaveOff`. */
  changeLine: (listId: string, change: GroceryLineChangeBody) => Promise<GroceryOutcome>;
  /** Adds an item of the person's own, and says in a toast which aisle it went to. */
  addItem: (listId: string, item: GroceryItemFields) => Promise<GroceryOutcome>;
  /** Removes a line, with Undo in its toast. `shown` is what its row showed. */
  removeLine: (list: GroceryList, line: GroceryLine, shown: ShownTick) => Promise<GroceryOutcome>;
  /** Leaves a line off this and later lists, with the name or amount the same save changed, and Undo in its toast. */
  leaveOff: (
    list: GroceryList,
    line: GroceryLine,
    shown: ShownTick,
    own?: Pick<GroceryLineChangeBody, "name" | "amount">,
  ) => Promise<GroceryOutcome>;
  /** Clears the list, and says so in a toast. */
  clear: (list: GroceryList) => Promise<GroceryOutcome>;
}

export interface GroceryActionOptions {
  /** An Undo brought `key` back. `fromKeyboard`: focus may move to it. */
  onRestored?: (key: string, fromKeyboard: boolean) => void;
}

/** The list's id and days, which every write names. */
function headOf(list: GroceryList): { id: string; from: string; to: string } {
  if (!list.list) throw new Error("No list to change");
  return list.list;
}

export function useGroceryActions(options: GroceryActionOptions = {}): GroceryActions {
  const client = useQueryClient();
  const saveLine = useFailureLine("form", "save");
  const otherLine = useFailureLine("form", "other");
  const offline = useKnownOffline();
  const toast = useToast();
  const { forError, forCode } = useErrorCopy();
  const t = useTranslations("groceries.toast");
  const tShared = useTranslations("toast");
  const tAisles = useTranslations("groceries.aisles");
  const { outbox, press, withdraw } = useTickOutbox();
  // Read inside a toast's action, which outlives the render that made it.
  const live = useRef({ offline, onRestored: options.onRestored });
  live.current = { offline, onRestored: options.onRestored };

  /** Puts an answered list in the cache, after any read already out, which would answer the list from before. */
  const store = useCallback(
    async (list: GroceryList): Promise<void> => {
      await client.cancelQueries({ queryKey: queryKeys.groceryList() });
      client.setQueryData(queryKeys.groceryList(), list);
    },
    [client],
  );

  /**
   * Runs one write that answers the list, and puts the answer in the cache. `kind` says what it is
   * (`useFailureLine`): a save says a server fault as one, and a removal or a clear says it as no answer.
   */
  const write = useCallback(
    async (send: () => Promise<GroceryList | void>, kind: FailureKind): Promise<GroceryOutcome> => {
      const failureLine = kind === "save" ? saveLine : otherLine;
      if (live.current.offline) {
        const cause = new OfflineError();
        return { ok: false, failure: failureLine(cause), cause };
      }
      try {
        const list = await send();
        if (list) await store(list);
        return { ok: true };
      } catch (cause) {
        if (getErrorCode(cause) === "grocery_list_changed") {
          void client.invalidateQueries({ queryKey: queryKeys.groceryList() });
        }
        return { ok: false, failure: failureLine(cause), cause };
      }
    },
    [client, otherLine, saveLine, store],
  );

  /** Sends `send` in the line's scope, behind a press of it already on its way. */
  const inLineScope = useCallback(
    <R>(listId: string, key: string, send: () => Promise<R>): Promise<R> => {
      const observer = new MutationObserver<R, unknown, void>(client, {
        scope: { id: tickScope(listId, key) },
        // Offline was refused before this: it is sent at once, or as soon as the press ahead of it lands.
        networkMode: "always",
        retry: false,
        mutationFn: send,
      });
      return observer.mutate().finally(() => observer.reset());
    },
    [client],
  );

  /** Runs an Undo from a toast, saying so when it fails. */
  const undo = useCallback(
    (key: string, send: () => Promise<void>, press: ToastPress) => {
      // `pressed` is the latest press, Undo's or Try again's: it decides whether focus may move.
      const run = async (pressed: ToastPress): Promise<void> => {
        try {
          if (live.current.offline) throw new OfflineError();
          await send();
        } catch (err) {
          if (err instanceof OfflineError || unconfirmed(err)) {
            toast.show({
              message: tShared("undoFailed"),
              action: { label: tShared("retry"), onPress: (again) => void run(again) },
            });
            return;
          }
          void client.invalidateQueries({ queryKey: queryKeys.groceryList() });
          toast.show({ message: forError(err) });
          return;
        }
        live.current.onRestored?.(key, pressed.fromKeyboard);
      };
      void run(press);
    },
    [client, forError, tShared, toast],
  );

  /**
   * Takes the line off the list with `send`, in its scope after its press
   * withdrawn. A failure leaves the line, so a press of it still waiting goes
   * again, as it was. `kind` says whether taking it off is a save (left off) or a removal.
   */
  const offList = useCallback(
    async (
      listId: string,
      key: string,
      send: () => Promise<GroceryList>,
      kind: FailureKind,
    ): Promise<GroceryOutcome> => {
      const held = outbox?.get(listId, key);
      const done = await write(() => {
        withdraw(listId, [key]);
        return inLineScope(listId, key, send);
      }, kind);
      const gone = !outbox?.get(listId, key);
      if (!done.ok && held?.state === "waiting" && gone) {
        press(listId, key, { ticked: held.ticked, seen: held.seen, name: held.name });
      }
      return done;
    },
    [inLineScope, outbox, press, withdraw, write],
  );

  /** Ticks `line` again through the outbox when the answered list shows it otherwise than `ticked`. */
  const pressAgain = useCallback(
    (answer: GroceryList, key: string, ticked: boolean) => {
      const head = answer.list;
      const line = answer.aisles.flatMap((a) => a.lines).find((l) => l.key === key);
      if (!head || !line || line.ticked === ticked) return;
      press(head.id, key, { ticked, seen: seenOf(line, head), name: line.name });
    },
    [press],
  );

  const setDays = useCallback(
    (shown: GroceryList, from: string, to: string) =>
      write(() => setGroceryDays({ id: newId(), ifList: shown.list?.id ?? null, from, to }), "save"),
    [write],
  );

  const putBack = useCallback(
    (listId: string, line: GroceryLine) =>
      write(() => changeGroceryLine(listId, { key: line.key, leftOff: false }), "save"),
    [write],
  );

  const setBatches = useCallback(
    (list: GroceryList, recipe: GroceryRecipe, batches: number) => {
      const head = headOf(list);
      return write(
        () =>
          setGroceryBatches(head.id, {
            recipeId: recipe.recipe.id,
            batches,
            seen: { planned: recipe.planned, from: head.from, to: head.to },
          }),
        "save",
      );
    },
    [write],
  );

  const changeLine = useCallback(
    (listId: string, change: GroceryLineChangeBody) => write(() => changeGroceryLine(listId, change), "save"),
    [write],
  );

  const addItem = useCallback(
    async (listId: string, item: GroceryItemFields) => {
      const done = await write(() => addGroceryItem(listId, item), "save");
      // The item may land far down the list: the toast says which aisle it went to.
      if (done.ok) toast.show({ message: t("added", { name: item.name, aisle: tAisles(item.aisle) }) });
      // The id holds another item: an earlier Add of it landed with an answer that was lost. The list is
      // read again, so that item shows, and the sheet takes a new id for the next press.
      if (!done.ok && getErrorCode(done.cause) === "grocery_item_id_taken") {
        void client.invalidateQueries({ queryKey: queryKeys.groceryList() });
      }
      return done;
    },
    [client, t, tAisles, toast, write],
  );

  const removeLine = useCallback(
    async (list: GroceryList, line: GroceryLine, shown: ShownTick) => {
      const head = headOf(list);
      const seen = seenOf(line, head);
      const done = await offList(
        head.id,
        line.key,
        () => setGroceryRemovals(head.id, { removed: true, lines: [{ key: line.key, seen }] }),
        "other",
      );
      if (!done.ok) return done;
      const putBackSend = async (): Promise<void> => {
        if (line.kind === "item") {
          const answer = await addGroceryItem(head.id, {
            id: line.key.slice(2),
            name: line.name,
            amount: line.own.amount,
            aisle: line.aisle,
          });
          await store(answer);
          if (shown.ticked) pressAgain(answer, line.key, true);
        } else if (shown.ticked) {
          // A tick on a removed line brings it back ticked. It answers nothing, so the list is read again.
          await inLineScope(head.id, line.key, () =>
            setGroceryTicks(head.id, { ticked: true, lines: [{ key: line.key, seen }] }),
          );
          await client.invalidateQueries({ queryKey: queryKeys.groceryList() });
        } else {
          const answer = await setGroceryRemovals(head.id, { removed: false, lines: [{ key: line.key }] });
          await store(answer);
        }
      };
      toast.show({
        message: t("removed", { name: line.name }),
        action: { label: tShared("undo"), onPress: (p) => undo(line.key, putBackSend, p) },
      });
      return done;
    },
    [client, inLineScope, offList, pressAgain, store, t, tShared, toast, undo],
  );

  const leaveOff = useCallback(
    async (
      list: GroceryList,
      line: GroceryLine,
      shown: ShownTick,
      own: Pick<GroceryLineChangeBody, "name" | "amount"> = {},
    ) => {
      const head = headOf(list);
      const done = await offList(
        head.id,
        line.key,
        () => changeGroceryLine(head.id, { key: line.key, ...own, leftOff: true }),
        "save",
      );
      if (!done.ok) return done;
      // The same save's name and amount go back too, to what the line had.
      const back: GroceryLineChangeBody = {
        key: line.key,
        leftOff: false,
        aisle: line.aisle,
        ...(own.name !== undefined && { name: line.own.name }),
        ...(own.amount !== undefined && { amount: line.own.amount }),
      };
      const putBackSend = async (): Promise<void> => {
        const answer = await changeGroceryLine(head.id, back);
        await store(answer);
        pressAgain(answer, line.key, shown.ticked);
      };
      // The toast names the line as it was: a name changed in the same save goes with the line.
      toast.show({
        message: t("leftOff", { name: line.name }),
        action: { label: tShared("undo"), onPress: (p) => undo(line.key, putBackSend, p) },
      });
      return done;
    },
    [offList, pressAgain, store, t, tShared, toast, undo],
  );

  const clear = useCallback(
    async (list: GroceryList) => {
      const head = headOf(list);
      const done = await write(() => clearGroceryList(head.id), "other");
      if (!done.ok) return done;
      // Only once it landed: a clear that failed leaves the list, and the presses on it still go.
      withdraw(head.id);
      await client.cancelQueries({ queryKey: queryKeys.groceryList() });
      let now: GroceryList | null = null;
      try {
        now = await client.fetchQuery({ ...groceryListQuery(), staleTime: 0 });
      } catch {
        // No list now, as far as this device knows. The cache says so, and the next read fills in the rest.
        client.setQueryData<GroceryList>(queryKeys.groceryList(), (cached) =>
          cached ? { ...cached, list: null, recipes: [], aisles: [], leftOff: [] } : cached,
        );
        void client.invalidateQueries({ queryKey: queryKeys.groceryList() });
      }
      if (now?.list) {
        // Another device replaced the list before the clear reached it: the clear changed nothing.
        const cause = new AnsweredRefusal("grocery_list_changed");
        return { ok: false, failure: forCode(cause.code), cause };
      }
      toast.show({ message: t("cleared") });
      return done;
    },
    [client, forCode, t, toast, withdraw, write],
  );

  return useMemo(
    () => ({ setDays, putBack, setBatches, changeLine, addItem, removeLine, leaveOff, clear }),
    [setDays, putBack, setBatches, changeLine, addItem, removeLine, leaveOff, clear],
  );
}
