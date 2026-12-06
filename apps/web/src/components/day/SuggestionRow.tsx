"use client";

import { LogAgainButton } from "@/components/log/LogAgainButton";
import { listRow, rowEdges, rowMain } from "@/components/ui/styles";
import type { Suggestion } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { suggestionName } from "./gapLine";
import { SuggestionRowBody, useSuggestionSpoken } from "./SuggestionRowBody";

// ---------------------------------------------------------------------------
// SuggestionRow: one item of "From your library" on the Day tab. An `<li>`
// holding two siblings, as a row of the log sheet does: the body, a button
// that opens the log sheet on the item, and "+", which adds it to the plan.
// The body spans the row, and "+" sits over its end beside the first lines,
// so the "Planned becomes" line under them has the row's whole width: at 320
// pixels wide it holds the longest figures in one line.
//
// The body is `SuggestionRowBody`, shared with the fill's swap sheet, and
// is named by `useSuggestionSpoken`. While the list on screen was answered
// for an older plan, its "Planned becomes" line keeps its room and holds
// nothing (`afterShown`), so no figure from another plan is ever on screen
// and no row changes height.
//
// The row takes the one row form (styles/rows.ts): a press on the body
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
  const name = suggestionName(suggestion);
  const spoken = useSuggestionSpoken(suggestion, amount, afterShown);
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
        <SuggestionRowBody suggestion={suggestion} amount={amount} afterShown={afterShown} endRoom />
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
