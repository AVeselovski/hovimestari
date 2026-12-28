"use client";

import { listRow, rowEdges, rowList, sectionTitle } from "@/components/ui/styles";
import { formatDayShort } from "@/lib/localDate";
import type { Entry } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// CookBatchEntries: "Servings from this batch", the last section of the
// batch sheet when it changes a logged batch. One row per serving from the
// batch, in the batch's order, as its day, its servings and whether it is
// eaten or planned: "Sat 21 Nov · 1 serving · Eaten". Nothing here can be
// pressed. Each serving's own day, amount and state change in its own
// entry sheet. What a save reaches is said above Save, in the sheet's footer.
// ---------------------------------------------------------------------------

export interface CookBatchEntriesProps {
  idPrefix: string;
  /** Every entry from the batch, by date and place. */
  entries: readonly Entry[];
  today: string | null;
}

export function CookBatchEntries({ idPrefix, entries, today }: CookBatchEntriesProps): ReactElement {
  const t = useTranslations("recipes.cook");
  const tRow = useTranslations("day.row");
  const tSheet = useTranslations("entries.sheet");
  return (
    <section aria-labelledby={`${idPrefix}-servings-title`} data-cook-entries="">
      <h3 id={`${idPrefix}-servings-title`} className={`${sectionTitle} mb-2`}>
        {t("fromBatch")}
      </h3>
      <ul className={rowList}>
        {entries.map((entry) => (
          <li key={entry.id} data-cook-entry={entry.id} className={`${listRow} border-b border-rule last:border-b-0`}>
            <span className={`${rowEdges} flex min-h-12 min-w-0 flex-1 items-center py-2 text-base text-ink`}>
              <span className="min-w-0 break-words">
                {t("entryRow", {
                  day: formatDayShort(entry.date, undefined, today ?? undefined),
                  amount: tRow("servings", { count: entry.servings ?? 0 }),
                  status: tSheet(entry.status),
                })}
              </span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
