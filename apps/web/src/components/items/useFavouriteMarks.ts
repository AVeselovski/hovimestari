"use client";

import type { ToastApi } from "@/components/ui/Toast";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { useToday } from "@/hooks/useToday";
import { getErrorCode } from "@/lib/errors";
import { OfflineError } from "@/lib/failure";
import type { ErrorCode } from "@hovimestari/types";
import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

// ---------------------------------------------------------------------------
// useFavouriteMarks: an item's favourite star, pressed from its row or its
// view, for every kind of item that can be a favourite. A kind
// (`FavouriteKind`) says how its mark is sent, how its cached places turn,
// how a gone item leaves and what is read after. The rules are the same for
// every kind:
//
// - A press sends the opposite of the mark the person last pressed for the
//   item while that press is out, and otherwise the opposite of the star the
//   pressed control shows (the item the caller drew from). Two quick presses
//   send on, then off. Another cached read is never asked: a view and a list
//   can hold different reads, and the press follows the one the person sees.
// - The star turns at once, in every cached place (`put`).
// - Marks of one item reach the server one after another, so the last press
//   is the one the server keeps.
// - The lists are read again only once the last mark out, of any item of the
//   kind, has settled (`afterLast`). A read that answered while another
//   mark was out would draw that mark's star the old way until its own read
//   landed.
// - A failure puts back what the server last confirmed for that item, and
//   only when no later press of it is out: a later press, and every other
//   item's star, stand. The star turns back in place, so no list on screen
//   moves a row for it. An item found gone (`goneCode`) leaves every list
//   (`gone`), and is never read again.
// - The callbacks live on the mutation, so a mark settles, rolls back and
//   reads again after the screen that sent it has gone. A mark lets the next
//   one of its item go once its request has an answer, and again when it
//   settles, so even a mark that fails before its request leaves the queue.
//   Every write answers within the API client's timeout, so the count always
//   comes back down.
// - Nothing is sent while writes wait (the app asking the server for today),
//   or while the app knows it is offline, which the press's line says.
// - Every failure line is the full one (`useFailureLine("full", "save")`),
//   as a toast or the Library's food view shows it. Each failure also carries
//   its cause, so the log sheet's views word it short for their status line.
//
// The record of marks out is kept per query client and per kind, so a test's
// fresh client starts clean.
// ---------------------------------------------------------------------------

/** An item that can be a favourite: what a kind's marks are about. */
export interface Markable {
  id: string;
}

/**
 * How one kind of item is marked. `K` is what a run keeps from before its
 * first mark, to put back on a failure (a food's place in the favourites).
 */
export interface FavouriteKind<T extends Markable, K = undefined> {
  /**
   * The mutation key every mark of the kind runs under, as `[key]`, so the marks out can be counted. Unique per
   * kind, and never the first element of another mutation's key: `isMutating` matches keys by prefix.
   */
  key: string;
  /** Whether the item, as the pressed star draws it, is a favourite. */
  favouriteOf: (item: T) => boolean;
  /** Sends the mark. */
  send: (id: string, favourite: boolean) => Promise<unknown>;
  /** Turns the star in every cached place, after cancelling the reads out that would answer over it. */
  put: (client: QueryClient, item: T, favourite: boolean) => Promise<void> | void;
  /** What a run keeps from before its first mark, handed to `putBack`. */
  keep?: (client: QueryClient, id: string) => K;
  /**
   * Puts back the server's last confirmed mark after a failure. `kept` is the run's, or undefined once a mark
   * worked. It turns the star back in place, as a mark that lands turns it: a list on screen, held
   * (components/log/heldList.tsx) or not, keeps its order, and the next open sorts it.
   */
  putBack: (client: QueryClient, item: T, favourite: boolean, kept: K | undefined) => void;
  /** The refusal that says the item is gone. */
  goneCode: ErrorCode;
  /** Takes a gone item out of every list, and reads the lists again. */
  gone: (client: QueryClient, id: string) => Promise<unknown>;
  /**
   * Reads the lists, and the items marked, again: once the last mark out of the kind has settled. `ids` holds
   * the items marked since the last read, never one found gone, and may be empty.
   */
  afterLast: (client: QueryClient, ids: readonly string[]) => Promise<unknown>;
}

/** How a failed mark ended. */
export type FavouriteAnswer =
  | { ok: true }
  | {
      ok: false;
      /** The line to show, or null when a later press of the item decides and there is nothing to say. */
      failure: string | null;
      /** The failure itself, for a place that words it its own way. */
      error: unknown;
      /** The mark the star went back to, or null when nothing was put back. */
      back: boolean | null;
      /** The item is gone: it has left the lists. */
      gone: boolean;
    };

/**
 * A press: nothing sent (writes wait, or known offline, with its line and its cause), or the mark sent and its
 * answer. `error` is null when nothing went wrong: writes wait.
 */
export type FavouritePress =
  | { sent: false; failure: string | null; error: unknown }
  | { sent: true; favourite: boolean; answer: Promise<FavouriteAnswer> };

interface Mark<T> {
  item: T;
  favourite: boolean;
  /** Settles when the previous mark of this item has had its answer. */
  turn: Promise<void>;
  /** Lets the next mark of this item go. Calling it again does nothing. */
  done: () => void;
  /** Set on a failure: the mark put back, and whether the item is gone. */
  failed?: { back: boolean | null; gone: boolean };
}

/** The item's marks out: what the server last confirmed, the last press, and the end of its queue. */
interface Run<K> {
  confirmed: { favourite: boolean; kept: K | undefined };
  wanted: boolean;
  tail: Promise<void>;
}

interface Ledger<K> {
  runs: Map<string, Run<K>>;
  /** The items marked since the lists were last read, read again with them. */
  touched: Set<string>;
}

const ledgers = new WeakMap<QueryClient, Map<string, Ledger<unknown>>>();
function ledgerOf<K>(client: QueryClient, key: string): Ledger<K> {
  let kinds = ledgers.get(client);
  if (!kinds) {
    kinds = new Map();
    ledgers.set(client, kinds);
  }
  let ledger = kinds.get(key);
  if (!ledger) {
    ledger = { runs: new Map(), touched: new Set() };
    kinds.set(key, ledger);
  }
  return ledger as Ledger<K>;
}

/** The favourite marks out of a kind, of one item or of all. A mark settling still counts itself. */
function marksOut(client: QueryClient, key: string, id?: string): number {
  return client.isMutating({
    mutationKey: [key],
    predicate: id === undefined ? undefined : (m) => (m.state.variables as Mark<Markable> | undefined)?.item.id === id,
  });
}

/** The press of a star of `kind`. Pass a kind defined once, outside any component. */
export function useFavouriteMarks<T extends Markable, K = undefined>(
  kind: FavouriteKind<T, K>,
): (item: T) => FavouritePress {
  const client = useQueryClient();
  const failureLine = useFailureLine("full", "save");
  const offline = useKnownOffline();
  const { holding } = useToday();
  const { key } = kind;

  const mutation = useMutation({
    mutationKey: [key],
    networkMode: "always",
    mutationFn: async ({ item, favourite, turn, done }: Mark<T>): Promise<void> => {
      await turn;
      try {
        await kind.send(item.id, favourite);
      } finally {
        done();
      }
    },
    onMutate: async ({ item, favourite }): Promise<void> => {
      await kind.put(client, item, favourite);
    },
    onSuccess: (_data, { item, favourite }) => {
      const run = ledgerOf<K>(client, key).runs.get(item.id);
      if (run) run.confirmed = { favourite, kept: undefined };
    },
    onError: (err, mark) => {
      const { id } = mark.item;
      // A later press of this item is out: it sets the mark the person left.
      if (marksOut(client, key, id) > 1) {
        mark.failed = { back: null, gone: false };
        return;
      }
      if (getErrorCode(err) === kind.goneCode) {
        void kind.gone(client, id);
        mark.failed = { back: null, gone: true };
        return;
      }
      const confirmed = ledgerOf<K>(client, key).runs.get(id)?.confirmed ?? {
        favourite: !mark.favourite,
        kept: undefined,
      };
      kind.putBack(client, mark.item, confirmed.favourite, confirmed.kept);
      mark.failed = { back: confirmed.favourite, gone: false };
    },
    onSettled: (_data, _err, mark) => {
      const { id } = mark.item;
      mark.done();
      const ledger = ledgerOf<K>(client, key);
      const gone = mark.failed?.gone === true;
      // An item found gone is never read again: `gone` has dealt with it.
      if (gone) ledger.touched.delete(id);
      else ledger.touched.add(id);
      if (marksOut(client, key, id) <= 1) ledger.runs.delete(id);
      if (marksOut(client, key) > 1) return;
      const ids = [...ledger.touched];
      ledger.touched.clear();
      // `gone` reads the lists again already.
      if (gone && ids.length === 0) return;
      // Not waited for, so this mark stops counting as out while the read runs.
      void kind.afterLast(client, ids);
    },
  });
  const { mutateAsync } = mutation;

  return useCallback(
    (item: T): FavouritePress => {
      if (holding) return { sent: false, failure: null, error: null };
      if (offline) {
        const error = new OfflineError();
        return { sent: false, failure: failureLine(error), error };
      }
      const { runs } = ledgerOf<K>(client, key);
      const prior = runs.get(item.id);
      const now = prior?.wanted ?? kind.favouriteOf(item);
      const favourite = !now;
      const run: Run<K> = prior ?? {
        confirmed: { favourite: now, kept: kind.keep?.(client, item.id) },
        wanted: favourite,
        tail: Promise.resolve(),
      };
      run.wanted = favourite;
      const turn = run.tail;
      let done!: () => void;
      run.tail = new Promise<void>((resolve) => (done = resolve));
      runs.set(item.id, run);
      const mark: Mark<T> = { item, favourite, turn, done };
      const answer = mutateAsync(mark).then(
        (): FavouriteAnswer => ({ ok: true }),
        (err: unknown): FavouriteAnswer => {
          const failed = mark.failed ?? { back: null, gone: false };
          return {
            ok: false,
            failure: failed.back === null && !failed.gone ? null : failureLine(err),
            error: err,
            ...failed,
          };
        },
      );
      return { sent: true, favourite, answer };
    },
    [client, failureLine, holding, key, kind, mutateAsync, offline],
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
