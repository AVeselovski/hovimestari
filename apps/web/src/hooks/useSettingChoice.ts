"use client";

import { useAuth } from "@/contexts/AuthContext";
import { useSaveRefusalLine } from "@/hooks/useFailureLine";
import { updateSettings } from "@/lib/api/settings";
import { meQuery } from "@/lib/queryOptions";
import type { Me, SettingsBody } from "@hovimestari/types";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useState } from "react";

// ---------------------------------------------------------------------------
// useSettingChoice: one account setting chosen from a few options, saved as
// soon as it is chosen. The choice shows at once. A save that fails puts the
// saved choice back and answers a line saying why. `after` refreshes what the
// setting changes once the account answered.
// ---------------------------------------------------------------------------

/** The settings chosen from a fixed set of options. */
type ChoiceKey = "foodNameLanguage" | "groceryStore";

export interface SettingChoice<V> {
  /** The choice shown: the one on its way, else the saved one, else null before the account is read. */
  chosen: V | null;
  /** Why the last save failed, or null. */
  error: string | null;
  choose: (next: V) => Promise<void>;
}

export function useSettingChoice<K extends ChoiceKey>(
  key: K,
  after: (client: QueryClient, me: Me) => Promise<void>,
): SettingChoice<Me[K]> {
  const saveRefusal = useSaveRefusalLine();
  const client = useQueryClient();
  const { user, status } = useAuth();
  const { data: me } = useQuery({ ...meQuery(), enabled: status === "authenticated" });
  const saved = (me ?? user)?.[key] ?? null;
  const [pending, setPending] = useState<Me[K] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = pending ?? saved;

  async function choose(next: Me[K]): Promise<void> {
    if (next === chosen) return;
    setError(null);
    setPending(next);
    try {
      // One key of the body, named by `key`: the type cannot follow a computed key.
      const answered = await updateSettings({ [key]: next } as SettingsBody);
      await after(client, answered);
    } catch (err) {
      setError(saveRefusal(err));
    }
    setPending((current) => (current === next ? null : current));
  }

  return { chosen, error, choose };
}
