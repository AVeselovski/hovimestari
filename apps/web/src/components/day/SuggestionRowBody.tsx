"use client";

import { MacroDot } from "@/components/figures/MacroDot";
import { KindLine, KindWord, useKindWord } from "@/components/items/KindMark";
import { formatGrams, formatKcal } from "@/lib/foodFormat";
import { suggestionKind } from "@/lib/itemKind";
import type { Figures, GapItem, Suggestion } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { suggestionName } from "./gapLine";

// ---------------------------------------------------------------------------
// What a row of library items shows, wherever it is listed: "From your
// library" on the Day tab, the fill's proposal and its swap sheet.
//
// - `SuggestionLines`: the name (two lines at most) over the amount, written
//   as an entry row writes it after the item's kind mark, with the item's
//   kcal over its protein at the end, each after its macro's dot.
// - `SuggestionRowBody`: those lines and, under them, a muted line saying
//   what the day's plan becomes with the item. While `afterShown` is false
//   that line keeps its room and holds nothing.
// - `useSuggestionSpoken`: the one sentence a row's button is named by,
//   built from the same values it shows, so a screen reader hears
//   "Chicken curry, Recipe, 1 serving, 620 kcal, 48 g protein. Planned
//   becomes 1980 kcal, 132 g protein." A catalogue food's sentence has no
//   kind.
// ---------------------------------------------------------------------------

/** An item's own calories over its protein, each after its macro's dot, at the end of a row. */
export function ItemFigures({ figures }: { figures: Figures }): ReactElement {
  const tRow = useTranslations("day.row");
  return (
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
  );
}

export interface SuggestionLinesProps {
  item: GapItem;
  /** How its amount reads: "1 serving", "250 g". */
  amount: string;
  /** The kind is heard after the name. For a row whose button is not named by `useSuggestionSpoken`. */
  kindWord?: boolean;
  /** The lines' own box: its flex row, its height and its padding. */
  className: string;
}

/** The item's name over its amount, with its own figures at the end. */
export function SuggestionLines({ item, amount, kindWord = false, className }: SuggestionLinesProps): ReactElement {
  const kind = suggestionKind(item);
  return (
    <span className={className}>
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 text-base break-words text-ink">
          {suggestionName(item)}
          {kindWord && <KindWord kind={kind} />}
        </span>
        <KindLine kind={kind} className="text-sm text-ink-muted" textClassName="truncate">
          {amount}
        </KindLine>
      </span>
      <ItemFigures figures={item.figures} />
    </span>
  );
}

/** "Planned becomes 1980 kcal · 132 g", as shown and as heard. */
function useAfterValues(suggestion: Suggestion): { kcal: string; protein: string } {
  const tRow = useTranslations("day.row");
  const { after } = suggestion;
  const approx = after.includesEstimate ? tRow("approx") : "";
  return { kcal: `${approx}${formatKcal(after.figures.energyKcal)}`, protein: formatGrams(after.figures.proteinG) };
}

/** The sentence a suggestion's row is named by: what it is, and what the plan becomes with it while `afterShown`. */
export function useSuggestionSpoken(suggestion: Suggestion, amount: string, afterShown: boolean): string {
  const t = useTranslations("day.gap");
  const kindWord = useKindWord(suggestionKind(suggestion));
  const afterValues = useAfterValues(suggestion);
  const { figures } = suggestion;
  const name = suggestionName(suggestion);
  const ownValues = { name, amount, kcal: formatKcal(figures.energyKcal), protein: formatGrams(figures.proteinG) };
  const ownSpoken = kindWord ? t("rowSpokenKind", { ...ownValues, kind: kindWord }) : t("rowSpoken", ownValues);
  return afterShown ? `${ownSpoken} ${t("afterSpoken", afterValues)}` : ownSpoken;
}

export interface SuggestionRowBodyProps {
  suggestion: Suggestion;
  amount: string;
  /** The "Planned becomes" figures are true for the plan on screen. */
  afterShown: boolean;
  /** Room at the lines' end for a control laid over the row, such as "+". */
  endRoom?: boolean;
}

/** The inside of a suggestion row's button: its lines, then what the plan becomes with it. */
export function SuggestionRowBody({
  suggestion,
  amount,
  afterShown,
  endRoom = false,
}: SuggestionRowBodyProps): ReactElement {
  const t = useTranslations("day.gap");
  const afterValues = useAfterValues(suggestion);
  return (
    <>
      <SuggestionLines
        item={suggestion}
        amount={amount}
        className={`flex min-h-11 w-full items-start gap-3${endRoom ? " pr-13" : ""}`}
      />
      {/* One line of small type, with or without its words. */}
      <span data-gap-after="" className="block min-h-5 truncate text-sm text-ink-muted tabular-nums">
        {afterShown && t("after", afterValues)}
      </span>
    </>
  );
}
