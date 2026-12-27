"use client";

import { inverseOf } from "@/components/entries/entryForm";
import { useToast, type ToastPress } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { dayWordOf } from "@/hooks/useDayWord";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useToday } from "@/hooks/useToday";
import { patchEntry, removeEntry, restoreEntry, setEntriesStatus } from "@/lib/api/entries";
import { getErrorCode, getErrorStatus } from "@/lib/errors";
import { afterEntryWrite, beginEntryWrite, zoneEpoch } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import type { Day, Entry, EntryPatchBody, EntryStatus } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, useRef, useState } from "react";
import {
  chunksOf,
  focusRow,
  OfflineError,
  unconfirmed,
  type EntryActions,
  type FocusRequest,
  type SheetOutcome,
  type UndoOptions,
} from "./entryActions";
import { useAddActions } from "./useAddActions";
import { useCookActions } from "./useCookActions";
import { useCopyActions } from "./useCopyActions";
import { useFillActions } from "./useFillActions";
import { useUntrackedAction } from "./useUntrackedAction";

// ---------------------------------------------------------------------------
// useEntryActions: every write the Day tab makes to an entry, and each one's
// undo. Each write checks for a known offline state (nothing is sent), sends,
// puts the days it answered in the cache (`afterEntryWrite`) and shows the
// toast with the exact inverse as Undo.
//
// - An add (the log sheet's "+", Log, an estimate, and Save and log) throws
//   on a failure, so the sheet shows it in its own status or refusal line.
//   It answers `announce` instead of showing its toast (`useAddActions`).
// - One-tap writes on the page (mark one eaten or planned, mark all, Log
//   another) report a failure in the toast with Try again, which resends the
//   same request (a status change sets a state, and an add keeps its id, so
//   a repeat applies once). A server fault says "Could not save. Try
//   again.", and no answer "Could not confirm…" (`useFailureLine`).
// - A sheet's writes (save, remove) throw, so the sheet shows the failure in
//   its own refusal line with the typed values kept. An entry that is gone
//   answers "gone": the sheet closes and the toast says so.
// - Every write waits while `useToday().holding`: a one-tap write does
//   nothing, and a sheet's write answers "held" without sending. Undo does
//   not wait: it names explicit ids and dates, so a midnight changes nothing
//   it sends.
// - A failed Undo offers Try again only where the request may not have
//   landed (offline, a timeout, a server fault). A refusal (a 4xx, such as a
//   restore after its window) shows its own line with no action, and the
//   days are read again. With `goneIsDone`, a 404 counts as undone.
// - An Undo pressed from the keyboard puts focus on the affected row's main
//   button at once when the row is on screen, so focus never waits in the
//   closing toast. A row that is not on screen (a removal, or a save that
//   moved the entry) takes focus once the answer shows it (`focusRequest`).
//   A request is used once (`focusDone`), so a row that mounts again later
//   does not take focus back.
// - A mark's undo is counted against the date the mark was made on, not the
//   date shown when Undo is pressed.
// - Each write is tagged with the time zone it was sent in (`zoneEpoch`). An
//   answer that lands after a zone change does not go into the cache: its
//   days are read again in the new zone, so an old zone's later today never
//   moves the app's today forward.
// - Two writes out at once on one date read that day again once both have
//   settled (`beginEntryWrite`), so an older answer landing last never
//   stands.
// - A copy to another day and its Undo live in `useCopyActions`, a fill's Add
//   to plan and its Undo in `useFillActions`, and a day's untracked mark in
//   `useUntrackedAction`, composed here as the adds are.
// ---------------------------------------------------------------------------

export { OfflineError } from "./entryActions";
export type {
  AddDone,
  AddRequest,
  CopyDone,
  CopyRequest,
  EntryActions,
  FocusRequest,
  PlanDone,
  PlanRequest,
  SaveAndLogDone,
  SaveAndLogRequest,
  SheetOutcome,
  UndoOptions,
} from "./entryActions";

/**
 * What a one-tap mark sets, with the name its toast uses. A mark eaten may
 * cover several entries (Mark all eaten) and then has no name. A mark planned
 * is one entry's check, so it always has one.
 */
type StatusMark = { status: "eaten"; name: string | null } | { status: "planned"; name: string };

export function useEntryActions(shownDate: string | null): EntryActions {
  const client = useQueryClient();
  const toast = useToast();
  const t = useTranslations("toast");
  const errorCopy = useErrorCopy();
  const oneTapLine = useFailureLine("full", "save");
  const online = useOnlineStatus();
  const { status: authStatus } = useAuth();
  const { today, holding } = useToday();
  const offline = !online || authStatus === "offline";

  // Read inside callbacks that outlive a render, such as a toast's action.
  const live = useRef({ offline, holding, today, shownDate });
  live.current = { offline, holding, today, shownDate };

  const [busyIds, setBusyIds] = useState<ReadonlySet<string>>(new Set());
  const setBusy = useCallback((ids: readonly string[], busy: boolean) => {
    setBusyIds((prev) => {
      const next = new Set(prev);
      for (const id of ids) {
        if (busy) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  }, []);

  /** Puts a write's days in the cache, and starts the reads that follow without waiting for them. */
  const apply = useCallback(
    async (days: readonly Day[], sentInZone: number): Promise<void> => {
      await afterEntryWrite(client, days, live.current.shownDate ?? undefined, live.current.today, sentInZone);
    },
    [client],
  );

  /**
   * Runs a write counted against `dates`, so overlapping writes on one date
   * end in a read of it. `send` receives the zone the write was sent in, for `apply`.
   */
  const counted = useCallback(
    async <R>(dates: readonly (string | null | undefined)[], send: (zone: number) => Promise<R>): Promise<R> => {
      const zone = zoneEpoch(client);
      const end = beginEntryWrite(
        client,
        dates.filter((d): d is string => typeof d === "string"),
      );
      try {
        return await send(zone);
      } finally {
        end();
      }
    },
    [client],
  );

  const [focusRequest, setFocusRequest] = useState<FocusRequest | null>(null);
  const focusCount = useRef(0);
  const focusDone = useCallback((n: number) => setFocusRequest((cur) => (cur?.n === n ? null : cur)), []);

  /**
   * Sends a status for `ids` on `date`, chunk by chunk, putting each chunk's
   * days in the cache. Answers the ids it changed. `onChunk` hears each
   * chunk once it has landed, with the ids it changed, so a caller knows how
   * far a send got when a later chunk throws.
   */
  const sendStatus = useCallback(
    async (
      ids: readonly string[],
      status: EntryStatus,
      date: string | null,
      onChunk?: (chunk: readonly string[], changedIds: readonly string[]) => void,
    ): Promise<string[]> => {
      const changed: string[] = [];
      for (const chunk of chunksOf(ids)) {
        await counted([date], async (zone) => {
          const res = await setEntriesStatus(chunk, status);
          changed.push(...res.changedIds);
          await apply(res.days, zone);
          onChunk?.(chunk, res.changedIds);
        });
      }
      return changed;
    },
    [apply, counted],
  );

  /**
   * Runs an undo. Try again is offered only where the request may not have
   * landed. A refusal says why and reads the days again, since the entry is
   * not as the undo expected.
   */
  const undo = useCallback(
    (send: () => Promise<void>, options: UndoOptions = {}) => {
      // Pressed from the keyboard with the row on screen: focus moves there now,
      // before the toast hides. Otherwise the row takes it once the answer shows it.
      const focusLater = options.fromKeyboard === true && options.focusId !== undefined && !focusRow(options.focusId);
      const run = async (): Promise<void> => {
        try {
          if (live.current.offline) throw new OfflineError();
          await send();
        } catch (err) {
          const gone = getErrorStatus(err) === 404;
          if (gone && options.goneIsDone) {
            void client.invalidateQueries({ queryKey: queryKeys.days() });
            // The entry is gone, so a recipe's latest day may have moved.
            void client.invalidateQueries({ queryKey: queryKeys.recipes() });
            return;
          }
          if (err instanceof OfflineError || unconfirmed(err)) {
            toast.show({ message: t("undoFailed"), action: { label: t("retry"), onPress: () => void run() } });
            return;
          }
          void client.invalidateQueries({ queryKey: queryKeys.days() });
          toast.show({ message: errorCopy.forError(err) });
          return;
        }
        if (focusLater && options.focusId) {
          focusCount.current += 1;
          setFocusRequest({ id: options.focusId, n: focusCount.current });
        }
      };
      void run();
    },
    [client, errorCopy, t, toast],
  );

  const undoStatus = useCallback(
    (ids: readonly string[], back: EntryStatus, date: string | null, press: ToastPress) =>
      undo(
        async () => {
          await sendStatus(ids, back, date);
        },
        { focusId: ids[0], fromKeyboard: press.fromKeyboard },
      ),
    [undo, sendStatus],
  );

  /** A one-tap write failed: say so in the toast, with Try again where the request may not have landed. Answers what closes it. */
  const oneTapFailed = useCallback(
    (err: unknown, retry: () => void): (() => void) => {
      if (getErrorCode(err) === "entry_not_found") {
        const date = live.current.shownDate;
        if (date) void client.invalidateQueries({ queryKey: queryKeys.day(date) });
        return toast.show({ message: errorCopy.forCode("entry_not_found") });
      }
      // The line words every failure. Try again is offered where the request may not have landed.
      return toast.show({
        message: oneTapLine(err),
        action: unconfirmed(err) ? { label: t("retry"), onPress: retry } : undefined,
      });
    },
    [client, errorCopy, oneTapLine, t, toast],
  );

  /**
   * Sets a status on `ids`: one path for a mark eaten and a mark planned
   * again, with the busy ring, offline, held, failure with Try again, and
   * the toast whose Undo sends the other status for the ids it changed.
   *
   * @param mark The status and the name its toast uses. A mark planned is
   *   always one named entry, so it never reads as a count.
   * @param changedEarlier Ids an earlier attempt of the same press already
   *   changed, so the final Undo covers them too. Only Try again passes it.
   */
  const setIds = useCallback(
    async (ids: readonly string[], mark: StatusMark, changedEarlier: readonly string[] = []): Promise<boolean> => {
      if (live.current.holding) return false;
      if (live.current.offline) {
        toast.show({ message: t("offline") });
        return false;
      }
      setBusy(ids, true);
      // The marks' date, for their undo, whatever day is shown when Undo is pressed.
      const date = live.current.shownDate;
      const changed = [...changedEarlier];
      let sent = 0;
      try {
        await sendStatus(ids, mark.status, date, (chunk, changedIds) => {
          sent += chunk.length;
          changed.push(...changedIds);
        });
      } catch (err) {
        // The failed chunk and every unsent one go again on Try again.
        const rest = ids.slice(sent);
        oneTapFailed(err, () => void setIds(rest, mark, changed));
        return false;
      } finally {
        setBusy(ids, false);
      }
      if (changed.length === 0) return false;
      const back: EntryStatus = mark.status === "eaten" ? "planned" : "eaten";
      const message =
        mark.status === "planned"
          ? t("plannedOne", { name: mark.name })
          : mark.name !== null && ids.length === 1
            ? t("markedOne", { name: mark.name })
            : t("markedMany", { count: changed.length });
      toast.show({
        message,
        action: { label: t("undo"), onPress: (press) => undoStatus(changed, back, date, press) },
      });
      return true;
    },
    [oneTapFailed, sendStatus, setBusy, t, toast, undoStatus],
  );

  const markOne = useCallback((entry: Entry) => setIds([entry.id], { status: "eaten", name: entry.name }), [setIds]);
  const unmarkOne = useCallback(
    (entry: Entry) => setIds([entry.id], { status: "planned", name: entry.name }),
    [setIds],
  );
  const markAll = useCallback(
    (entries: readonly Entry[]) =>
      setIds(
        entries.map((e) => e.id),
        { status: "eaten", name: entries.length === 1 ? entries[0].name : null },
      ),
    [setIds],
  );

  /** Before a sheet's write: refused while offline, false (send nothing) while holding. */
  const ready = useCallback((): boolean => {
    if (live.current.offline) throw new OfflineError();
    return !live.current.holding;
  }, []);

  /** A sheet's write met an entry that is gone: read the day again and say so. */
  const gone = useCallback((): SheetOutcome => {
    const date = live.current.shownDate;
    if (date) void client.invalidateQueries({ queryKey: queryKeys.day(date) });
    toast.show({ message: errorCopy.forCode("entry_not_found") });
    return "gone";
  }, [client, errorCopy, toast]);

  const dayWord = useCallback(
    (date: string): string =>
      dayWordOf(date, live.current.today, { today: t("today"), yesterday: t("yesterday"), tomorrow: t("tomorrow") }),
    [t],
  );

  const save = useCallback(
    async (before: Entry, patch: EntryPatchBody, onAnswered?: () => void): Promise<SheetOutcome> => {
      if (!ready()) return "held";
      let res;
      try {
        res = await counted([before.date, patch.date], async (zone) => {
          const answer = await patchEntry(before.id, patch);
          onAnswered?.();
          await apply(answer.days, zone);
          return answer;
        });
      } catch (err) {
        if (getErrorCode(err) === "entry_not_found") return gone();
        throw err;
      }
      const after = res.entry ?? before;
      const inverse = inverseOf(before, after);
      // The name the answer holds, so a renamed estimate's toast names it as it is now.
      const name = after.name;
      const message =
        after.date !== before.date
          ? t("moved", { name, day: dayWord(after.date) })
          : Object.keys(inverse).length === 1 && inverse.status !== undefined
            ? after.status === "eaten"
              ? t("markedOne", { name })
              : t("plannedOne", { name })
            : t("saved", { name });
      toast.show({
        message,
        action:
          Object.keys(inverse).length === 0
            ? undefined
            : {
                label: t("undo"),
                onPress: (press) =>
                  undo(
                    () =>
                      counted([before.date, after.date], async (zone) => {
                        const back = await patchEntry(before.id, inverse);
                        await apply(back.days, zone);
                      }),
                    { focusId: before.id, fromKeyboard: press.fromKeyboard },
                  ),
              },
      });
      return "done";
    },
    [apply, counted, dayWord, gone, ready, t, toast, undo],
  );

  const remove = useCallback(
    async (entry: Entry, onAnswered?: () => void): Promise<SheetOutcome> => {
      if (!ready()) return "held";
      try {
        await counted([entry.date], async (zone) => {
          const res = await removeEntry(entry.id);
          onAnswered?.();
          await apply(res.days, zone);
        });
      } catch (err) {
        if (getErrorCode(err) === "entry_not_found") return gone();
        throw err;
      }
      toast.show({
        message: t("removed", { name: entry.name }),
        action: {
          label: t("undo"),
          onPress: (press) =>
            undo(
              () =>
                counted([entry.date], async (zone) => {
                  const back = await restoreEntry(entry.id);
                  await apply(back.days, zone);
                }),
              { focusId: entry.id, fromKeyboard: press.fromKeyboard },
            ),
        },
      });
      return "done";
    },
    [apply, counted, gone, ready, t, toast, undo],
  );

  const { add, saveAndLog, withdrawAdd, logCook } = useAddActions({
    client,
    toast,
    t,
    live,
    ready,
    counted,
    apply,
    undo,
    oneTapFailed,
    dayWord,
  });

  const { saveCook } = useCookActions({ client, toast, t, ready, counted, apply });
  const { copy, readDaysAgain } = useCopyActions({ client, toast, t, ready, counted, apply, undo, dayWord });
  const { plan } = useFillActions({ client, toast, t, ready, counted, apply, undo });
  const untracked = useUntrackedAction({ client, toast, t, live, counted, oneTapFailed });

  return useMemo(
    () => ({
      holding,
      busyIds,
      focusRequest,
      focusDone,
      markOne,
      unmarkOne,
      markAll,
      save,
      remove,
      add,
      saveAndLog,
      logCook,
      saveCook,
      withdrawAdd,
      copy,
      readDaysAgain,
      plan,
      ...untracked,
    }),
    [
      holding,
      busyIds,
      focusRequest,
      focusDone,
      markOne,
      unmarkOne,
      markAll,
      save,
      remove,
      add,
      saveAndLog,
      logCook,
      saveCook,
      withdrawAdd,
      copy,
      readDaysAgain,
      plan,
      untracked,
    ],
  );
}
