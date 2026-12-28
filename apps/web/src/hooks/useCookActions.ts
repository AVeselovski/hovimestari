"use client";

import type { ToastApi } from "@/components/ui/Toast";
import { updateEntryCook } from "@/lib/api/cooks";
import { getErrorCode } from "@/lib/errors";
import { OfflineError, unconfirmed } from "@/lib/failure";
import { afterCookUnconfirmed } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import type { QueryClient } from "@tanstack/react-query";
import type { useTranslations } from "next-intl";
import { useCallback } from "react";
import type { ApplyDays, CookEditDone, CookEditRequest, CountedSend } from "./entryActions";

// ---------------------------------------------------------------------------
// `saveCook`, the write of `useEntryActions` that changes the batch of one
// entry. No other entry changes, whatever else came from that batch.
//
// - It is counted against the entry's day, so a day read out for it waits.
// - The answer's day goes into the cache, as every entry write's does, so its
//   rows and both its readings show the entry's new figures with no read.
//   The answer's batch is cached under its own id, which is a new one when
//   the server gave the entry a batch of its own.
// - A save that could not confirm may have landed: the day is read again.
//   The next press sends the same request, which is safe, since it names the
//   entry and writes its batch whole.
// - An entry removed elsewhere since the sheet opened is refused as gone:
//   the day is read again, so its row and figures leave it.
// - Its toast, "Saved the batch of Shakshuka.", has no Undo, and waits for
//   `announce`, which the sheet calls once it has closed. An answer of
//   `unchanged` shows the same toast: the batch stored is the one asked for.
// ---------------------------------------------------------------------------

type ToastT = ReturnType<typeof useTranslations<"toast">>;

export interface CookActionsDeps {
  client: QueryClient;
  toast: ToastApi;
  t: ToastT;
  /** Throws `OfflineError` while known offline, false (send nothing) while holding. */
  ready: () => boolean;
  counted: CountedSend;
  apply: ApplyDays;
}

export function useCookActions({ client, toast, t, ready, counted, apply }: CookActionsDeps): {
  saveCook: (request: CookEditRequest) => Promise<CookEditDone | "held">;
} {
  const saveCook = useCallback(
    async (request: CookEditRequest): Promise<CookEditDone | "held"> => {
      if (!ready()) return "held";
      let result;
      try {
        result = await counted([request.date], async (zone) => {
          const answer = await updateEntryCook(request.entryId, request.body);
          client.setQueryData(queryKeys.cook(answer.cook.id), answer.cook);
          await apply(answer.days, zone);
          return answer;
        });
      } catch (err) {
        const gone = getErrorCode(err) === "entry_not_found";
        if (gone || (!(err instanceof OfflineError) && unconfirmed(err)))
          void afterCookUnconfirmed(client, [request.date]);
        throw err;
      }
      // "Saved" is true for both outcomes. The sheet sends when something in it changed, and always after a press
      // that got no answer. So `unchanged` means the stored batch already is what was asked, most often because an
      // earlier press was stored and its answer lost. Saying nothing would leave the person unsure it took.
      return { result, announce: () => toast.show({ message: t("savedBatch", { name: request.name }) }) };
    },
    [apply, client, counted, ready, t, toast],
  );
  return { saveCook };
}
