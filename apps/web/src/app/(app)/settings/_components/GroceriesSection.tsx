"use client";

import { Card } from "@/components/ui/Card";
import { SelectField } from "@/components/ui/SelectField";
import { labelClass } from "@/components/ui/styles";
import { useSettingChoice } from "@/hooks/useSettingChoice";
import { afterGroceryStoreChange } from "@/lib/invalidation";
import { GROCERY_STORES, type GroceryStore } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { SettingLine } from "./SettingLine";

/**
 * The store the grocery list links to, S-kaupat or no store, as the
 * platform's own select. Saved as soon as it is chosen, and the list is read
 * again, so its rows gain or lose their links. The choice shows at once,
 * and goes back with a line saying why when the save fails.
 */
export function GroceriesSection(): ReactElement {
  const t = useTranslations("settings.groceries");
  const choice = useSettingChoice("groceryStore", afterGroceryStoreChange);
  // The account's default before it is read.
  const chosen = choice.chosen ?? "s_kaupat";

  return (
    <Card labelledBy="settings-groceries">
      <Card.Header id="settings-groceries" title={t("title")} />
      <label htmlFor="settings-grocery-store" className={labelClass}>
        {t("store")}
      </label>
      <SelectField
        id="settings-grocery-store"
        value={chosen}
        onChange={(e) => void choice.choose(e.target.value as GroceryStore)}
        aria-describedby="settings-grocery-store-line"
      >
        {GROCERY_STORES.map((store) => (
          <option key={store} value={store}>
            {t(`stores.${store}`)}
          </option>
        ))}
      </SelectField>
      <SettingLine id="settings-grocery-store-line" hint={t("storeHint")} error={choice.error} />
    </Card>
  );
}
