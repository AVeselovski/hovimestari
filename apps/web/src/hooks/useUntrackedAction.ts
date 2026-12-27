"use client";

import type { ToastApi } from "@/components/ui/Toast";
import { setDaysUntracked } from "@/lib/api/days";
import { afterDaysMarked } from "@/lib/invalidation";
import type { QueryClient } from "@tanstack/react-query";
import type { useTranslations } from "next-intl";
import { useCallback, useMemo, useRef, useState, type RefObject } from "react";
import type { CountedSend, EntryActions } from "./entryActions";

// ---------------------------------------------------------------------------
// Marking a day untracked and taking the mark off, composed into
// `useEntryActions` as the copy and the fill are.
//
// - One press sends one request for its date and shows its new state at once
//   (`settingUntracked`), over the cached day's, until the answer is in the
//   cache or the send has failed. So the box never shows the old state
//   between the press and the answer.
// - A press on a date whose answer is out sends nothing.
// - The answered day and the cached weeks are all it changes, and a week on
//   screen is read once behind (`afterDaysMarked`). Its entries are the same.
// - A mark that lands shows no toast. The box says its state and is its own
//   undo, and a toast would stand over the row on a phone, and over the next
//   day's row when several days are marked in a row.
// - A failure is worded as every one-tap mark's, with Try again where the
//   request may have landed. The request states the end, so a repeat is safe.
//   A mark that lands closes the line an earlier press for the same date put
//   up. A line about another date stays: nothing else says that mark was not
//   confirmed.
// ---------------------------------------------------------------------------

type ToastT = ReturnType<typeof useTranslations<"toast">>;

/** What the mark borrows from `useEntryActions`. */
export interface UntrackedDeps {
  client: QueryClient;
  toast: ToastApi;
  t: ToastT;
  live: RefObject<{ offline: boolean; holding: boolean; today: string | null }>;
  counted: CountedSend;
  /** Says why a one-tap write failed. Answers what closes the line. */
  oneTapFailed: (err: unknown, retry: () => void) => () => void;
}

export type UntrackedAction = Pick<EntryActions, "setUntracked" | "settingUntracked">;

export function useUntrackedAction(deps: UntrackedDeps): UntrackedAction {
  const { client, toast, t, live, counted, oneTapFailed } = deps;
  const [settingUntracked, setSetting] = useState<ReadonlyMap<string, boolean>>(new Map());
  // Read at the press: two presses in one frame see the same render.
  const out = useRef(new Map<string, boolean>());
  // The last failure line, and the date it is about.
  const failure = useRef<{ date: string; close: () => void } | null>(null);
  const showSetting = useCallback((date: string, untracked: boolean | null) => {
    if (untracked === null) out.current.delete(date);
    else out.current.set(date, untracked);
    setSetting(new Map(out.current));
  }, []);

  const mark = useCallback(
    async (date: string, untracked: boolean): Promise<void> => {
      if (live.current.holding || out.current.has(date)) return;
      if (live.current.offline) {
        failure.current = { date, close: toast.show({ message: t("offline") }) };
        return;
      }
      // Shown from here until the answer is in the cache.
      showSetting(date, untracked);
      try {
        await counted([date], async (zone) => {
          const { days } = await setDaysUntracked([date], untracked);
          await afterDaysMarked(client, days, zone, live.current.today);
        });
        if (failure.current?.date === date) {
          failure.current.close();
          failure.current = null;
        }
      } catch (err) {
        failure.current = { date, close: oneTapFailed(err, () => void mark(date, untracked)) };
      } finally {
        showSetting(date, null);
      }
    },
    [client, counted, live, oneTapFailed, showSetting, t, toast],
  );

  const setUntracked = useCallback((date: string, untracked: boolean) => void mark(date, untracked), [mark]);
  return useMemo(() => ({ setUntracked, settingUntracked }), [setUntracked, settingUntracked]);
}
