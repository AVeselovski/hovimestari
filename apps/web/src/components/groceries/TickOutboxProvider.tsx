"use client";

import { TickOutbox, type TickEntry } from "@/components/groceries/tickOutbox";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { setGroceryTicks } from "@/lib/api/groceries";
import { getErrorCode } from "@/lib/errors";
import { browserStorage } from "@/lib/groceryTicks";
import { queryKeys } from "@/lib/queryKeys";
import type { GroceryList, GrocerySeen } from "@hovimestari/types";
import { hashKey, MutationObserver, onlineManager, useQueryClient, type QueryClient } from "@tanstack/react-query";
import axios from "axios";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";

// ---------------------------------------------------------------------------
// Sends the outbox's ticks. One per user, mounted in the signed-in layout,
// so a tick keeps going after the Groceries tab unmounts.
//
// Each press is a mutation keyed and scoped by its line, so presses on one
// line go out in the order pressed. A press a later one replaced, before it
// went out, is not sent. A press waits while the browser is offline
// (`networkMode: "online"`) and is tried again without end while the server
// cannot be reached, a little less often each time. When the browser comes
// back online, a press waiting to be tried again goes at once. The press is
// in the device's storage first, so a closed app loses nothing: the next
// open replays it.
//
// - On 204 the entry turns sent, and its tick goes into the cached list.
// - A 401 is the session renewing, not a refusal, so the press is tried
//   again. A session that really ends unmounts the provider, which stops it.
// - `grocery_list_changed`: the list the ticks were for is gone. Every entry
//   of that list goes, the list is read again, and a toast counts them.
// - Any other refusal: that entry goes, the list is read again, and a toast
//   names the line.
// - A press is marked stalled, which draws the waiting cue, when it is made
//   offline, when the browser goes offline while it waits, or when a send
//   fails and it waits to be tried again. A new press on a stalled line stays
//   stalled, and ends the old press's wait so it goes at once.
// - An offline wait ends on the browser's return, or after 60 s at most, so a
//   tab the phone froze through that event still tries again.
// - Another tab's press that leaves storage was confirmed or refused there.
//   This tab cannot tell which, so it reads the list again.
// - Two contexts: the outbox and `press`, which never change, and the
//   outbox's version. A row reads only the first, so it redraws for its own
//   entry and not for every change.
//
// With no user id, at an offline launch before the session is renewed, the
// provider reads, replays and accepts nothing. The tree remounts under the
// user once the renewal lands.
// ---------------------------------------------------------------------------

/** Seconds between tries of a tick the server did not answer: then every 60 s, without end. */
const RETRY_SECONDS = [2, 4, 8, 16, 30] as const;
const RETRY_EVERY_SECONDS = 60;

/** How long to wait after a failure, given how many failed before it (0 after the first). */
export function tickRetryDelay(failuresBefore: number): number {
  return (RETRY_SECONDS[failuresBefore] ?? RETRY_EVERY_SECONDS) * 1000;
}

/**
 * Whether a failed tick is tried again: when no answer came, the request
 * timed out, the session was renewing (401) or the server failed (5xx). A
 * refusal (any other 4xx) never is: sending it again would be refused again.
 */
export function retryTick(err: unknown): boolean {
  if (!axios.isAxiosError(err)) return false;
  if (err.code === "ERR_CANCELED") return false;
  const status = err.response?.status;
  return status === undefined || status === 401 || status >= 500;
}

/**
 * Sleeps, by line, that `wake()` ends early: a press waiting to be tried
 * again goes as soon as the browser is back online, a new press replaces it,
 * or the provider unmounts.
 */
function makeWaker(): { sleep: (line: string, ms: number) => Promise<void>; wake: (line?: string) => void } {
  const sleepers = new Map<() => void, string>();
  return {
    sleep: (line, ms) =>
      new Promise((resolve) => {
        const done = (): void => {
          clearTimeout(timer);
          sleepers.delete(done);
          resolve();
        };
        const timer = setTimeout(done, ms);
        sleepers.set(done, line);
      }),
    wake: (line) => {
      for (const [done, of] of [...sleepers]) if (line === undefined || of === line) done();
    },
  };
}

/** What a press sends. */
interface TickSend {
  listId: string;
  key: string;
  entry: TickEntry;
}

export interface TickOutboxApi {
  /** Null with no user id: nothing is shown or sent. */
  outbox: TickOutbox | null;
  /** Records a press and sends it. */
  press: (listId: string, key: string, press: { ticked: boolean; seen: GrocerySeen; name: string }) => void;
  /**
   * Drops this device's presses on lines that leave the list by the person's
   * own change, with no toast: `keys` of `listId`, or every press of it when
   * `keys` is left out (Clear). A press waiting to be tried again ends at once,
   * so a write queued behind it in the line's scope (`tickScope`) goes next.
   */
  withdraw: (listId: string, keys?: readonly string[]) => void;
}

/**
 * The mutation scope a line's presses run in, one after another. A write
 * that takes the line off the list runs in it too, after `withdraw`, so a
 * press already on its way lands first and never brings the line back.
 */
export function tickScope(listId: string, key: string): string {
  return `groceryTick:${listId}:${key}`;
}

/** The toast's words, for the callbacks of a mutation that outlives a render. */
type ToastWords = ReturnType<typeof useTranslations<"groceries.toast">>;

/** The outbox, `press` and `withdraw`: the same for the provider's whole life, so reading it redraws nothing. */
const TickOutboxContext = createContext<TickOutboxApi | null>(null);
/** The outbox's version, which changes whenever an entry does. */
const TickVersionContext = createContext(0);

/** Puts a confirmed tick into the cached list, when the cache holds that list. */
function writeTick(client: QueryClient, listId: string, key: string, ticked: boolean): void {
  client.setQueryData<GroceryList>(queryKeys.groceryList(), (list) => {
    if (!list || list.list?.id !== listId) return list;
    let found = false;
    const aisles = list.aisles.map((a) => {
      if (!a.lines.some((l) => l.key === key)) return a;
      found = true;
      return { ...a, lines: a.lines.map((l) => (l.key === key ? { ...l, ticked, more: null } : l)) };
    });
    return found ? { ...list, aisles } : list;
  });
}

export function TickOutboxProvider({ children }: { children: ReactNode }): ReactElement {
  const { user } = useAuth();
  const userId = user?.id ?? null;
  const client = useQueryClient();
  const toast = useToast();
  const tToast = useTranslations("groceries.toast");
  const [outbox] = useState(() => (userId === null ? null : new TickOutbox(userId, browserStorage())));
  const [version, setVersion] = useState(0);
  const [waker] = useState(makeWaker);
  /** The press each line has on its way, by `listId:key`, so a replay never sends it twice. */
  const live = useRef(new Map<string, number>());
  /** True once this provider has unmounted: a press it left paused, offline, never goes out under it. */
  const gone = useRef(false);
  // The latest callbacks, for mutations that outlive a render.
  const toastRef = useRef(toast);
  toastRef.current = toast;
  const tRef = useRef(tToast);
  tRef.current = tToast;

  const send = useCallback(
    ({ listId, key, entry }: TickSend) => {
      if (!outbox) return;
      const liveId = `${listId}:${key}`;
      if (live.current.get(liveId) === entry.at) return;
      live.current.set(liveId, entry.at);
      if (!onlineManager.isOnline()) outbox.stall(listId, key);
      const observer = new MutationObserver<boolean, unknown, TickSend>(client, {
        mutationKey: ["groceryTick", listId, key],
        scope: { id: tickScope(listId, key) },
        networkMode: "online",
        // The press is tried again here, not by the query client, so the browser's return can cut a wait short.
        retry: false,
        mutationFn: async (v) => {
          for (let failures = 0; ; failures += 1) {
            // A provider that unmounted (sign-out, another user) sends nothing more. Its entries stay stored for the next.
            // A press a later one replaced, or one the server already answered, has nothing to send.
            if (gone.current || !outbox.isCurrent(v.listId, v.key, v.entry.at)) return false;
            try {
              await setGroceryTicks(v.listId, { ticked: v.entry.ticked, lines: [{ key: v.key, seen: v.entry.seen }] });
              return true;
            } catch (err) {
              if (gone.current || !retryTick(err)) throw err;
              if (!outbox.isCurrent(v.listId, v.key, v.entry.at)) return false;
              outbox.stall(v.listId, v.key);
              // Offline as far as the query client knows: the browser's return wakes it, or a try in a minute at most.
              await waker.sleep(
                liveId,
                onlineManager.isOnline() ? tickRetryDelay(failures) : RETRY_EVERY_SECONDS * 1000,
              );
            }
          }
        },
        onSuccess: (sent, v) => {
          if (!sent || gone.current) return;
          if (outbox.confirm(v.listId, v.key, v.entry.at)) writeTick(client, v.listId, v.key, v.entry.ticked);
        },
        onError: (err, v) => {
          if (gone.current) return undefined;
          // A fault in the code, not a refusal: the toast alone would read as the server's answer.
          if (!axios.isAxiosError(err)) console.error("[grocery ticks] a tick failed without a request answering", err);
          // The latest translator. Typed by its alias, so the catalog's orphan sweep reads its keys.
          const t: ToastWords = tRef.current;
          if (getErrorCode(err) === "grocery_list_changed") {
            const dropped = outbox.dropList(v.listId);
            if (dropped > 0) toastRef.current.show({ message: t("ticksDropped", { count: dropped }) });
          } else if (outbox.refuse(v.listId, v.key, v.entry.at)) {
            toastRef.current.show({ message: t("tickFailed", { name: v.entry.name }) });
          } else {
            return undefined;
          }
          return client.invalidateQueries({ queryKey: queryKeys.groceryList() });
        },
        onSettled: (_data, _err, v) => {
          if (live.current.get(liveId) === v.entry.at) live.current.delete(liveId);
        },
      });
      // The outcome is handled above. A failure is not thrown again. Once settled the observer lets go, so
      // the mutation leaves the cache when its time is up rather than staying for the session.
      observer
        .mutate({ listId, key, entry })
        .catch(() => undefined)
        .finally(() => observer.reset());
    },
    [client, outbox, waker],
  );

  // Every waiting entry, in the order pressed: on mount and when the browser is back online.
  const replay = useCallback(() => {
    if (!outbox) return;
    for (const w of outbox.waiting()) send(w);
  }, [outbox, send]);

  useEffect(() => {
    if (!outbox) return undefined;
    gone.current = false;
    const unsubscribe = outbox.subscribe(() => setVersion(outbox.getVersion()));
    outbox.load();
    replay();
    const onOnline = (): void => {
      // A press waiting to be tried again goes now. One with nothing on its way is sent.
      waker.wake();
      replay();
    };
    const onStorage = (e: StorageEvent): void => {
      // Another tab's press went, confirmed or refused there: the list is read again, so the row shows what the
      // server holds and the entry goes as the read lands. Offline, the read waits for the connection.
      if (outbox.onStorage(e.key, e.oldValue, e.newValue, !onlineManager.isOnline())) {
        void client.invalidateQueries({ queryKey: queryKeys.groceryList() });
      }
    };
    const unsubscribeOnline = onlineManager.subscribe((online) => {
      if (!online) outbox.stallAll();
    });
    window.addEventListener("online", onOnline);
    window.addEventListener("storage", onStorage);
    return () => {
      // `live` stays: under StrictMode this instance mounts again, and its presses are still on their way.
      gone.current = true;
      waker.wake();
      unsubscribe();
      unsubscribeOnline();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("storage", onStorage);
    };
  }, [client, outbox, replay, waker]);

  // A sent entry goes once a read of the list that started after its confirmation has landed.
  useEffect(() => {
    if (!outbox) return undefined;
    const hash = hashKey(queryKeys.groceryList());
    let start: number | null = null;
    return client.getQueryCache().subscribe((event) => {
      if (event.type !== "updated" || event.query.queryHash !== hash) return;
      const action = event.action;
      if (action.type === "fetch") start = outbox.readStarted();
      else if (action.type === "success" && !action.manual && start !== null) {
        outbox.readLanded(start);
        start = null;
      }
    });
  }, [client, outbox]);

  const press = useCallback<TickOutboxApi["press"]>(
    (listId, key, p) => {
      if (!outbox) return;
      const entry = outbox.put(listId, key, p);
      // An earlier press of this line waiting to be tried again stops waiting: it is no longer current, so it ends.
      waker.wake(`${listId}:${key}`);
      send({ listId, key, entry });
    },
    [outbox, send, waker],
  );

  const withdraw = useCallback<TickOutboxApi["withdraw"]>(
    (listId, keys) => {
      if (!outbox) return;
      if (keys === undefined) {
        outbox.dropList(listId);
        waker.wake();
        return;
      }
      for (const key of keys) {
        outbox.discard(listId, key);
        waker.wake(`${listId}:${key}`);
      }
    },
    [outbox, waker],
  );

  const value = useMemo(() => ({ outbox, press, withdraw }), [outbox, press, withdraw]);
  return (
    <TickOutboxContext.Provider value={value}>
      <TickVersionContext.Provider value={version}>{children}</TickVersionContext.Provider>
    </TickOutboxContext.Provider>
  );
}

/** The outbox and `press`, from the signed-in layout. Reading them alone redraws on no change. */
export function useTickOutbox(): TickOutboxApi {
  const api = useContext(TickOutboxContext);
  if (!api) throw new Error("useTickOutbox needs a TickOutboxProvider");
  return api;
}

/** The outbox's version: a component that reads a count from the outbox calls this to redraw when it changes. */
export function useTickVersion(): number {
  return useContext(TickVersionContext);
}
