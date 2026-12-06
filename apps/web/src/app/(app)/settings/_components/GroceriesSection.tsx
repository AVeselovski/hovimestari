"use client";

import { Card } from "@/components/ui/Card";
import { SelectField } from "@/components/ui/SelectField";
import { fieldErrorClass, fieldHintClass, labelClass } from "@/components/ui/styles";
import { useAuth } from "@/contexts/AuthContext";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { updateSettings } from "@/lib/api/settings";
import { afterGroceryStoreChange } from "@/lib/invalidation";
import { meQuery } from "@/lib/queryOptions";
import { GROCERY_STORES, type GroceryStore } from "@hovimestari/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useState, type ReactElement } from "react";

/**
 * The store the grocery list links to, S-kaupat or no store, as the
 * platform's own select. Saved as soon as it is chosen, and the list is read
 * again, so its rows gain or lose their links. The choice shows at once,
 * and goes back with a line saying why when the save fails.
 */
export function GroceriesSection(): ReactElement {
  const t = useTranslations("settings.groceries");
  const errors = useErrorCopy();
  const client = useQueryClient();
  const { user, status } = useAuth();
  const { data: me } = useQuery({ ...meQuery(), enabled: status === "authenticated" });
  const saved = (me ?? user)?.groceryStore ?? "s_kaupat";
  const [pending, setPending] = useState<GroceryStore | null>(null);
  const [error, setError] = useState<string | null>(null);
  const chosen = pending ?? saved;

  async function choose(next: GroceryStore): Promise<void> {
    if (next === chosen) return;
    setError(null);
    setPending(next);
    try {
      const answered = await updateSettings({ groceryStore: next });
      await afterGroceryStoreChange(client, answered);
    } catch (err) {
      setError(errors.forError(err));
    }
    setPending((current) => (current === next ? null : current));
  }

  return (
    <Card labelledBy="settings-groceries">
      <Card.Header id="settings-groceries" title={t("title")} />
      <label htmlFor="settings-grocery-store" className={labelClass}>
        {t("store")}
      </label>
      <SelectField
        id="settings-grocery-store"
        value={chosen}
        onChange={(e) => void choose(e.target.value as GroceryStore)}
        aria-describedby="settings-grocery-store-line"
      >
        {GROCERY_STORES.map((store) => (
          <option key={store} value={store}>
            {t(`stores.${store}`)}
          </option>
        ))}
      </SelectField>
      <p
        id="settings-grocery-store-line"
        role={error ? "alert" : undefined}
        className={`${error ? fieldErrorClass : fieldHintClass} min-h-5`}
      >
        {error ?? t("storeHint")}
      </p>
    </Card>
  );
}
