"use client";

import { usePortionChipLabel } from "@/components/entries/portionLabel";
import { formatCount } from "@/lib/entryFormat";
import { formatGrams } from "@/lib/foodFormat";
import type { Entry } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";

/** An entry's amount line, and whether the line may take a second line. */
export interface EntryMeta {
  text: ReactNode;
  /**
   * True only for a serving from a batch that differs: its "· batch with
   * changes" is one unit that drops whole under the amount when the row is
   * too narrow. Every other line keeps one line and ends in an ellipsis.
   */
  wraps: boolean;
}

/** The class of an amount line, by whether it may wrap. */
export function entryMetaLineClass(meta: EntryMeta): string {
  return meta.wraps ? "" : "truncate";
}

// The batch mark: its separator and words never break apart, so a narrow row
// shows "1 serving" over "· batch with changes", never a dot left at a line's end.
const mark = (chunks: ReactNode): ReactNode => (
  <span data-batch-mark="" className="whitespace-nowrap">
    {chunks}
  </span>
);

/**
 * An entry's amount line, as its row on the Day tab and its row in the copy
 * sheet show it: "250 g", "2 × Medium piece · 110 g", "1 meal · Foodora",
 * "1.5 servings", or "Estimate". A serving from a batch reads
 * "1 serving · batch with changes" while the batch differs from its recipe as the
 * recipe is now, which the server says (`cook.differs`). A batch made as
 * written reads as the recipe does.
 */
export function useEntryMeta(): (entry: Entry) => EntryMeta {
  const t = useTranslations("day.row");
  const portionLabel = usePortionChipLabel();
  const line = (text: string): EntryMeta => ({ text, wraps: false });
  return (entry) => {
    if (entry.kind === "estimate") return line(t("estimate"));
    if (entry.kind === "recipe") {
      const amount = t("servings", { count: entry.servings ?? 0 });
      // The server says whether the batch differs. The entry's sheet names the batch either way.
      return entry.cook?.differs ? { text: t.rich("batchWithChanges", { amount, mark }), wraps: true } : line(amount);
    }
    if (entry.kind === "saved_meal") {
      const amount = t("meals", { count: entry.count ?? 0 });
      const source = entry.savedMeal?.source;
      return line(source ? t("withSource", { amount, source }) : amount);
    }
    const grams = formatGrams(entry.grams ?? 0);
    return line(
      entry.portion
        ? t("portion", { count: formatCount(entry.portion.count), portion: portionLabel(entry.portion), grams })
        : t("grams", { grams }),
    );
  };
}
