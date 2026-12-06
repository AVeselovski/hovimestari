"use client";

import { midDot } from "@/components/ui/styles";
import type { RecipeSummary } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useCallback, useMemo, type ReactNode } from "react";

/**
 * How a recipe's servings and time read, "Serves 2 · 25 min". The room around the dot is the dot's own margin
 * (`midDot`), so the catalog holds plain spaces and no character nobody can see. Its figures per serving are
 * `PerOneFiguresLine`.
 */
export function useRecipeMeta(): {
  serves: (recipe: Pick<RecipeSummary, "servings" | "timeMinutes">) => ReactNode;
} {
  const t = useTranslations("recipes.list");
  const serves = useCallback(
    (r: Pick<RecipeSummary, "servings" | "timeMinutes">) =>
      r.timeMinutes === null
        ? t("serves", { servings: r.servings })
        : t.rich("servesTime", {
            servings: r.servings,
            minutes: r.timeMinutes,
            dot: (chunks) => <span className={midDot}>{chunks}</span>,
          }),
    [t],
  );
  return useMemo(() => ({ serves }), [serves]);
}
