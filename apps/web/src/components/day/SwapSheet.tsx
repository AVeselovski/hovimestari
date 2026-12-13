"use client";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { btnSecondary, listLine, listRow, rowEdges, rowList, rowMain } from "@/components/ui/styles";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { getFillAlternatives } from "@/lib/api/fills";
import { getErrorCode } from "@/lib/errors";
import { leftOutOf } from "@/lib/leftOut";
import { queryKeys } from "@/lib/queryKeys";
import { itemOf, leftOutSize, type FillAlternativesBody, type GapItem, type Suggestion } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";
import { suggestionAmount, suggestionKey, useSuggestionAmountLabels } from "./gapLine";
import { SuggestionRowBody, useSuggestionSpoken } from "./SuggestionRowBody";

// ---------------------------------------------------------------------------
// SwapSheet: "Instead of Chicken curry", stacked on the fill sheet. It asks
// the server what else fits the day in place of one item of the proposal
// (`POST /fills/alternatives`), ranked with the rest of that day's proposal
// added and the whole proposal counted as used, and lists up to five.
//
// A row reads as a row of "From your library" on the Day tab: the name, the
// amount, the item's own calories over its protein after the macro dots, and
// what the day's plan becomes with it in the swapped item's place. A press
// on a row swaps the item and closes this sheet. Focus goes back to the
// item's Swap, whose row stays where it was.
//
// While it loads, five empty rows keep the room of the most it lists. A read that fails
// says so in place of the rows, with Try again. An item of the proposal that
// is no longer in the library is said with the app's line for it, which asks
// for a different proposal. With nothing to offer while the list leaves
// something out, it says nothing else listed fits. The footer holds Cancel.
// ---------------------------------------------------------------------------

/** How many empty rows show while the alternatives load: the most it lists, so the dialog never grows as they arrive. */
const LOADING_ROWS = 5;

export interface SwapSheetProps {
  open: boolean;
  onClose: () => void;
  returnFocusTo: HTMLElement | null;
  /** One open of this sheet, so each open asks again. */
  openKey: number;
  /** The name of the item it replaces. */
  name: string;
  /** The whole proposal on screen and the item to replace, as the server takes them. */
  body: FillAlternativesBody;
  /** An alternative was pressed: the item to put in the swapped item's place. */
  onPick: (item: GapItem) => void;
}

export function SwapSheet({ open, onClose, returnFocusTo, openKey, name, body, onPick }: SwapSheetProps): ReactElement {
  const t = useTranslations("day.fill");
  const tCommon = useTranslations("common");
  const errorCopy = useErrorCopy();
  const query = useQuery({
    queryKey: queryKeys.fillAlternatives(openKey),
    queryFn: () => getFillAlternatives(body),
    // An answer for this open alone: never read again, and gone once the sheet is.
    staleTime: Infinity,
    gcTime: 0,
  });
  const alternatives = query.data?.alternatives;
  // The list left something out when the server answered.
  const listedOnly = query.data !== undefined && leftOutSize(leftOutOf(query.data)) > 0;

  let content: ReactElement;
  if (alternatives !== undefined) {
    content =
      alternatives.length === 0 ? (
        <p className={listLine}>{listedOnly ? t("swapNoneListed") : t("swapNone")}</p>
      ) : (
        <ul data-swap-rows="" className={`${rowList} border-t border-rule`}>
          {alternatives.map((s) => (
            <SwapRow key={suggestionKey(s)} suggestion={s} onPick={() => onPick(itemOf(s))} />
          ))}
        </ul>
      );
  } else if (query.isError) {
    const gone = getErrorCode(query.error) === "fill_item_not_found";
    content = (
      <div className="flex flex-wrap items-center gap-3 py-2">
        <p role="status" className="text-base text-ink">
          {gone ? errorCopy.forCode("fill_item_not_found") : t("swapFailed")}
        </p>
        {!gone && (
          <button type="button" onClick={() => void query.refetch()} className={btnSecondary}>
            {t("retry")}
          </button>
        )}
      </div>
    );
  } else if (query.fetchStatus === "paused") {
    content = (
      <p role="status" className="py-3 text-base text-ink">
        {t("swapOffline")}
      </p>
    );
  } else {
    content = (
      <div aria-hidden="true" data-swap-loading="" className={`${rowList} border-t border-rule`}>
        {Array.from({ length: LOADING_ROWS }, (_, i) => (
          // A row's 88 pixels and its rule, as a row with a one-line name.
          <div key={i} className="border-b border-rule">
            <div className="h-22" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t("swapTitle", { name })}
      titleClassName="line-clamp-2 break-words"
      panelClassName="md:max-w-lg"
      returnFocusTo={returnFocusTo}
      footer={
        <button type="button" onClick={onClose} className={`${btnSecondary} w-full`}>
          {tCommon("cancel")}
        </button>
      }
    >
      <div data-swap-body="" aria-busy={alternatives === undefined && !query.isError ? true : undefined}>
        {content}
      </div>
    </BottomSheet>
  );
}

/** One alternative: a press puts it in the swapped item's place. */
function SwapRow({ suggestion, onPick }: { suggestion: Suggestion; onPick: () => void }): ReactElement {
  const amount = suggestionAmount(suggestion, useSuggestionAmountLabels());
  const spoken = useSuggestionSpoken(suggestion, amount, true);
  return (
    <li className={`${listRow} border-b border-rule`}>
      <button
        type="button"
        data-swap-row={suggestionKey(suggestion)}
        data-row-main=""
        aria-label={spoken}
        onClick={onPick}
        className={`${rowMain} ${rowEdges} flex min-h-16 w-full flex-col gap-1 py-2.5 text-left`}
      >
        <SuggestionRowBody suggestion={suggestion} amount={amount} afterShown />
      </button>
    </li>
  );
}
