"use client";

import type { ToastApi } from "@/components/ui/Toast";
import { updateCook } from "@/lib/api/cooks";
import { OfflineError, unconfirmed } from "@/lib/failure";
import { afterCookUnconfirmed } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import type { QueryClient } from "@tanstack/react-query";
import type { useTranslations } from "next-intl";
import { useCallback } from "react";
import type { ApplyDays, CookEditDone, CookEditRequest, CountedSend } from "./entryActions";

// ---------------------------------------------------------------------------
// `saveCook`, the write of `useEntryActions` that changes a logged batch.
//
// - It is counted against every day one of the batch's servings is on, so a
//   day read out for one of them waits for it.
// - The answer's days go into the cache, as every entry write's do, so each
//   day's rows and both its readings show the batch's new figures with no
//   read. The batch's own read takes the answer's batch.
// - A save that could not confirm may have landed: the days are read again.
//   The next press sends the same request, which is safe, since it writes
//   the batch whole.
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
        result = await counted(request.dates, async (zone) => {
          const answer = await updateCook(request.cookId, request.body);
          client.setQueryData(queryKeys.cook(request.cookId), answer.cook);
          await apply(answer.days, zone);
          return answer;
        });
      } catch (err) {
        if (!(err instanceof OfflineError) && unconfirmed(err)) void afterCookUnconfirmed(client, request.dates);
        throw err;
      }
      // "Saved" is true for both outcomes. The web sends only a batch that differs from the one it opened on, so
      // `unchanged` means the stored batch already is what was asked, most often because an earlier press was
      // stored and its answer lost. Saying nothing would leave the person unsure it took.
      return { result, announce: () => toast.show({ message: t("savedBatch", { name: request.name }) }) };
    },
    [apply, client, counted, ready, t, toast],
  );
  return { saveCook };
}
