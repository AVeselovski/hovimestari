"use client";

import { useAuth } from "@/contexts/AuthContext";
import { setListLeftOut } from "@/lib/api/settings";
import { leftOutKey, listLeftOutOf } from "@/lib/leftOut";
import { queryKeys } from "@/lib/queryKeys";
import { meQuery } from "@/lib/queryOptions";
import { sameLeftOut, type ListLeftOut, type ListLeftOutBody, type Me } from "@hovimestari/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";

// ---------------------------------------------------------------------------
// useListLeftOut: what "From your library" and every fill leave out, the
// choice stored on the account (docs/features/the-gap.md, "Leaving things
// out of the list").
//
// The choice in force is the cached account's, else the session's user, so
// it is there from the first frame. The account is read from the cache only:
// this hook never asks for it. An adopt with no account cached seeds one from
// the session's user and marks it stale, so the next read of it asks.
//
// An answer built under a choice says which (`leftOut`). One that differs
// from the choice in force was built after a change made elsewhere, such as
// on another device, so `adopt` writes it into the cached account. The line,
// the Filter count and the sheet then follow the answer. Only an answer to a
// read made under the choice in force may be adopted: a list keyed by an
// older choice was asked before the change and says the old one.
//
// `save` sends the whole choice and puts the answered account in the cache.
// The list is keyed by the choice, so it is read again under the new one,
// and the list read under the old one is never shown beside the new line.
//
// A save or an adopt that changes the choice drops every cached list, because
// a list cached under an older key can say a newer choice. Kept, it would be
// adopted again the moment its key is back in force, and undo the change.
// ---------------------------------------------------------------------------

export interface ListLeftOutState {
  /** The choice in force. */
  leftOut: ListLeftOut;
  /** The choice as a query key part (`leftOutKey`). */
  key: string;
  /** Stores the whole choice. Throws what the write threw. */
  save: (body: ListLeftOutBody) => Promise<void>;
  /**
   * An answer built under `answered` landed: when it differs from the choice in force, it becomes it, and every
   * cached list is dropped. A caller that keeps the answer's list seeds it after adopting.
   */
  adopt: (answered: ListLeftOut) => void;
}

export function useListLeftOut(): ListLeftOutState {
  const client = useQueryClient();
  const user = useAuth().user;
  const { data: me } = useQuery({ ...meQuery(), enabled: false });
  const leftOut = listLeftOutOf(me ?? user);

  const save = useCallback(
    async (body: ListLeftOutBody): Promise<void> => {
      const answered = await setListLeftOut(body);
      // A read of the account that left before the write would answer the old choice over it.
      await client.cancelQueries({ queryKey: queryKeys.me() });
      client.removeQueries({ queryKey: queryKeys.suggestions() });
      client.setQueryData<Me>(queryKeys.me(), answered);
    },
    [client],
  );

  const adopt = useCallback(
    (answered: ListLeftOut): void => {
      const cached = client.getQueryData<Me>(queryKeys.me());
      const base = cached ?? user;
      if (base === null || sameLeftOut(listLeftOutOf(base), answered)) return;
      client.removeQueries({ queryKey: queryKeys.suggestions() });
      client.setQueryData<Me>(queryKeys.me(), { ...base, listLeftOut: answered });
      // Seeded from the session's user, the account is not one the server answered: the next read of it asks.
      if (cached === undefined) void client.invalidateQueries({ queryKey: queryKeys.me(), refetchType: "none" });
    },
    [client, user],
  );

  return { leftOut, key: leftOutKey(leftOut), save, adopt };
}
