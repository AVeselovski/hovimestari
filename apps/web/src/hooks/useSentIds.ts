"use client";

import { useMemo, useRef } from "react";
import type { SentCopy } from "./entryActions";

// ---------------------------------------------------------------------------
// The ids a batch sheet (the copy sheet, the fill sheet) has sent in one
// open, with the date each went to. The sheet owns its ids, so a press again
// after no answer sends the same ones and nothing lands twice.
//
// `record` takes the ids one press sends and answers:
// - `sent`: every id sent in this open, these included: what Undo removes;
// - `stale`: the ids sent earlier and not in this press, such as an item
//   since removed or a copy to a date since changed: removed once this
//   press succeeds;
// - `unsend`: the press reached no server (offline, or held while the app
//   asks for today), so the ids it added count as never sent.
//
// An id keeps the date it was first sent with.
// ---------------------------------------------------------------------------

export interface SentRecord {
  sent: SentCopy[];
  stale: SentCopy[];
  unsend: () => void;
}

export function useSentIds(): { record: (ids: readonly SentCopy[]) => SentRecord } {
  const ref = useRef(new Map<string, string>());
  return useMemo(
    () => ({
      record(ids: readonly SentCopy[]): SentRecord {
        const sentBefore = ref.current;
        const firstSent = ids.filter((c) => !sentBefore.has(c.id));
        for (const c of firstSent) sentBefore.set(c.id, c.date);
        const now = new Set(ids.map((c) => c.id));
        const sent = [...sentBefore].map(([id, date]) => ({ id, date }));
        return {
          sent,
          stale: sent.filter((c) => !now.has(c.id)),
          unsend: () => {
            for (const c of firstSent) sentBefore.delete(c.id);
          },
        };
      },
    }),
    [],
  );
}
