"use client";

import { Card } from "@/components/ui/Card";
import { segmentActive, segmentButton, segmentInactive, segmentedTray } from "@/components/ui/styles";
import { useRovingChoice } from "@/hooks/useRovingChoice";
import { useSettingChoice } from "@/hooks/useSettingChoice";
import { afterFoodNameLanguageChange } from "@/lib/invalidation";
import { FOOD_NAME_LANGUAGES } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { SettingLine } from "./SettingLine";

/**
 * The language food names are shown in, Finnish or English. Saved as soon as
 * it is chosen. The choice shows at once, and goes back with a line saying
 * why when the save fails.
 */
export function FoodNamesSection(): ReactElement {
  const t = useTranslations("settings.foodNames");
  const { chosen, error, choose } = useSettingChoice("foodNameLanguage", afterFoodNameLanguageChange);
  const roving = useRovingChoice(FOOD_NAME_LANGUAGES, chosen, (next) => void choose(next));

  return (
    <Card labelledBy="settings-food-names">
      <Card.Header id="settings-food-names" title={t("title")} />
      <div
        role="radiogroup"
        aria-labelledby="settings-food-names"
        aria-describedby="settings-food-names-line"
        className={`${segmentedTray} grid-cols-2`}
      >
        {FOOD_NAME_LANGUAGES.map((lang) => (
          <button
            key={lang}
            type="button"
            role="radio"
            aria-checked={chosen === lang}
            onClick={() => void choose(lang)}
            {...roving.optionProps(lang)}
            className={`${segmentButton} ${chosen === lang ? segmentActive : segmentInactive}`}
          >
            {lang === "fi" ? t("fi") : t("en")}
          </button>
        ))}
      </div>
      <SettingLine id="settings-food-names-line" hint={t("hint")} error={error} />
    </Card>
  );
}
