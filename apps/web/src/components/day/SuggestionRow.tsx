"use client";

import { MacroDot } from "@/components/figures/MacroDot";
import { KindLine, useKindWord } from "@/components/items/KindMark";
import { LogAgainButton } from "@/components/log/LogAgainButton";
import { listRow, rowEdges, rowMain } from "@/components/ui/styles";
import { formatGrams, formatKcal } from "@/lib/foodFormat";
import { suggestionKind } from "@/lib/itemKind";
import type { Suggestion } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { suggestionName } from "./gapLine";

// ---------------------------------------------------------------------------
// SuggestionRow: one item of "From your library" on the Day tab. An `<li>`
// holding two siblings, as a row of the log sheet does: the body, a button
// that opens the log sheet on the item, and "+", which adds it to the plan.
// The body spans the row, and "+" sits over its end beside the first lines,
// so the "Planned becomes" line under them has the row's whole width: at 320
// pixels wide it holds the longest figures in one line.
//
// The body shows the name (two lines at most) over the amount, written as an
// entry row writes it after the item's kind mark, with the item's kcal over its protein at the end, each
// after its macro's dot. Under them a muted line says what the day's plan
// becomes with the item added. While the list on screen was answered for an
// older plan, that line keeps its room and holds nothing (`afterShown`), so
// no figure from another plan is ever on screen and no row changes height.
//
// The body is named by one sentence from the catalog, built from the same
// values it shows, so a screen reader hears "Chicken curry, Recipe, 1
// serving, 620 kcal, 48 g protein. Planned becomes 1980 kcal, 132 g
// protein." A catalogue food's sentence has no kind. Read from its parts,
// the name ran them together.
//
// The row takes the one row form (styles.ts, Rows): a press on the body
// washes the whole row, and a press on "+" washes only its circle.
// ---------------------------------------------------------------------------

/** The attribute a row's body carries, with the item's key, so focus can find the row again. */
export const GAP_ROW_ATTRIBUTE = "data-gap-row";

export interface SuggestionRowProps {
  suggestion: Suggestion;
  /** The key the row is held under. */
  rowKey: string;
  /** How its amount reads: "1 serving", "250 g". */
  amount: string;
  /** The list was answered for the plan on screen: its "Planned becomes" figures are true now. */
  afterShown: boolean;
  /** This row's add is on its way. */
  busy: boolean;
  /** "+" does nothing: another add runs, or writes wait. */
  unavailable: boolean;
  onOpen: (suggestion: Suggestion, opener: HTMLElement) => void;
  onAdd: (suggestion: Suggestion) => void;
}

export function SuggestionRow({
  suggestion,
  rowKey,
  amount,
  afterShown,
  busy,
  unavailable,
  onOpen,
  onAdd,
}: SuggestionRowProps): ReactElement {
  const t = useTranslations("day.gap");
  const tRow = useTranslations("day.row");
  const name = suggestionName(suggestion);
  const kind = suggestionKind(suggestion);
  const kindWord = useKindWord(kind);
  const { figures, after } = suggestion;
  const approx = after.includesEstimate ? tRow("approx") : "";
  const afterValues = {
    kcal: `${approx}${formatKcal(after.figures.energyKcal)}`,
    protein: formatGrams(after.figures.proteinG),
  };
  const ownValues = { name, amount, kcal: formatKcal(figures.energyKcal), protein: formatGrams(figures.proteinG) };
  const ownSpoken = kindWord ? t("rowSpokenKind", { ...ownValues, kind: kindWord }) : t("rowSpoken", ownValues);
  const spoken = afterShown ? `${ownSpoken} ${t("afterSpoken", afterValues)}` : ownSpoken;
  return (
    <li className={`${listRow} border-b border-rule`}>
      <button
        type="button"
        aria-haspopup="dialog"
        aria-label={spoken}
        {...{ [GAP_ROW_ATTRIBUTE]: rowKey }}
        data-row-main=""
        onClick={(e) => onOpen(suggestion, e.currentTarget)}
        className={`${rowMain} ${rowEdges} flex min-h-16 w-full flex-col gap-1 py-2.5 text-left`}
      >
        <span className="flex min-h-11 w-full items-start gap-3 pr-13">
          <span className="min-w-0 flex-1">
            <span className="line-clamp-2 text-base break-words text-ink">{name}</span>
            <KindLine kind={kind} className="text-sm text-ink-muted" textClassName="truncate">
              {amount}
            </KindLine>
          </span>
          <span className="shrink-0 space-y-0.5 text-right font-mono text-sm text-ink tabular-nums">
            <span className="flex items-center justify-end gap-1.5">
              <MacroDot macro="energy" />
              <span>{tRow("kcal", { value: formatKcal(figures.energyKcal) })}</span>
            </span>
            <span className="flex items-center justify-end gap-1.5">
              <MacroDot macro="protein" />
              <span>
                <span aria-hidden="true">{tRow("protein", { value: formatGrams(figures.proteinG) })}</span>
                <span className="sr-only">{tRow("proteinSpoken", { value: formatGrams(figures.proteinG) })}</span>
              </span>
            </span>
          </span>
        </span>
        {/* One line of small type, with or without its words. */}
        <span data-gap-after="" className="block min-h-5 truncate text-sm text-ink-muted tabular-nums">
          {afterShown && t("after", afterValues)}
        </span>
      </button>
      <span className="absolute top-2.5 right-0">
        <LogAgainButton
          label={t("add", { name })}
          busy={busy}
          unavailable={unavailable}
          onPress={() => onAdd(suggestion)}
        />
      </span>
    </li>
  );
}
