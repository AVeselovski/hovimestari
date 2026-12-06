"use client";

import { usePortionChipLabel } from "@/components/entries/portionLabel";
import { formatCount } from "@/lib/entryFormat";
import { formatGrams } from "@/lib/foodFormat";
import type { LastAmount } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useCallback, type ReactNode } from "react";
import { useAmountLabels } from "./amountLabel";

// ---------------------------------------------------------------------------
// A food's "Last" line in the log sheet's Recent and Favourites:
// "Last 200 g", or "Last 2 × Medium piece · 110 g". The dot and the grams
// after it never break apart, so a narrow row shows "Last 2 × Medium piece"
// over "· 110 g", never a dot left at a line's end. A changed batch's line
// on the Day tab keeps its dot with its words the same way (entryMeta.tsx).
// ---------------------------------------------------------------------------

const tail = (chunks: ReactNode): ReactNode => (
  <span data-last-tail="" className="whitespace-nowrap">
    {chunks}
  </span>
);

/** A food's last amount as its row's line. */
export function useLastLine(): (last: LastAmount) => ReactNode {
  const t = useTranslations("log.browse");
  const labels = useAmountLabels();
  const portionLabel = usePortionChipLabel();
  return useCallback(
    (last: LastAmount): ReactNode =>
      last.portion?.id
        ? t.rich("lastPortion", {
            count: formatCount(last.portion.count),
            portion: portionLabel(last.portion),
            grams: formatGrams(last.grams),
            tail,
          })
        : t("last", { amount: labels.food(last) }),
    [t, labels, portionLabel],
  );
}
