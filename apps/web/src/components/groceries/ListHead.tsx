"use client";

import { listDays } from "@/components/groceries/groceryFormat";
import { RecipeChips } from "@/components/groceries/RecipeChips";
import { Icon } from "@/components/Icon";
import { btnSecondary, chip, chipOff, listRow, pageChipRow, rowEdges, rowList, rowMain } from "@/components/ui/styles";
import type { GroceryList } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement, Ref } from "react";

// ---------------------------------------------------------------------------
// ListHead: the top of a list. The days it shops for, as a row that opens the
// days sheet; the recipes on it as chips; Add item and Copy as text, one row
// of two buttons; and the line that counts the ticks this device has not
// saved yet.
//
// The waiting line keeps its one line of room while nothing waits, so its
// words appearing or going move nothing under it. Each of its forms fits
// one line at 320px, and a longer one is cut rather than wrapped.
//
// ListHeadFrame is the head before the first read lands: the days label, and
// the room of the days row and the chips row, drawn from the same recipes.
// At a phone's width it is the head's own height. Where the days or the chips
// wrap, the head lands taller, and only what is under it moves.
// ---------------------------------------------------------------------------

/** The head's blocks, one above the other. */
const headStack = "flex flex-col gap-3";
/** The days row's height, in the head and in its frame. */
const daysRowRoom = "min-h-14";

export interface ListHeadProps {
  list: GroceryList;
  /** This device's ticks on the list not yet saved. */
  waiting: number;
  /** False when the ticks live only while the app is open. */
  persistent: boolean;
  onDays: (opener: HTMLElement) => void;
  onRecipes: (opener: HTMLElement) => void;
  onCopy: () => void;
  /** Opens the add item sheet, returning focus to `opener`. */
  onAdd: (opener: HTMLElement) => void;
  /** The days button, for focus to land on once the first list is saved. */
  daysButtonRef?: Ref<HTMLButtonElement>;
}

/** The waiting line's words: empty while nothing waits. */
function useWaitingText(): (waiting: number, persistent: boolean) => string {
  const t = useTranslations("groceries.head");
  return (waiting, persistent) =>
    waiting === 0 ? "" : t(persistent ? "waiting" : "waitingMemory", { count: waiting });
}

export function ListHead({
  list,
  waiting,
  persistent,
  onDays,
  onRecipes,
  onCopy,
  onAdd,
  daysButtonRef,
}: ListHeadProps): ReactElement {
  const t = useTranslations("groceries");
  const waitingText = useWaitingText();
  const days = listDays(list);
  return (
    <div data-list-head="" className={headStack}>
      <div>
        <p className="section-label">{t("head.daysLabel")}</p>
        <div className={rowList}>
          <button
            ref={daysButtonRef}
            type="button"
            data-row-main=""
            data-days-button=""
            aria-haspopup="dialog"
            aria-label={days ? t("head.daysSpoken", days) : undefined}
            onClick={(e) => onDays(e.currentTarget)}
            className={`${listRow} ${rowMain} ${rowEdges} ${daysRowRoom} w-full items-center justify-between gap-3 text-left`}
          >
            <span className="min-w-0 font-display text-2xl text-ink">{days ? t("head.days", days) : ""}</span>
            <Icon name="chevronRight" className="size-5 shrink-0 text-ink-muted" />
          </button>
        </div>
      </div>
      {list.recipes.length > 0 && <RecipeChips recipes={list.recipes} onOpen={onRecipes} />}
      <div className="flex flex-wrap justify-between gap-3">
        <button
          type="button"
          data-add-item=""
          aria-haspopup="dialog"
          onClick={(e) => onAdd(e.currentTarget)}
          className={btnSecondary}
        >
          <Icon name="plus" className="size-5" />
          {t("head.add")}
        </button>
        <button type="button" data-copy-text="" onClick={onCopy} className={btnSecondary}>
          {t("head.copy")}
        </button>
      </div>
      <p role="status" data-waiting-line="" className="h-5 truncate text-sm leading-5 text-ink-muted">
        {waitingText(waiting, persistent)}
      </p>
    </div>
  );
}

/** The head's frame before the first read lands: the days label, and the room of the days row and the chips row. */
export function ListHeadFrame(): ReactElement {
  const t = useTranslations("groceries");
  return (
    <div data-grocery-loading="" aria-busy="true" className={headStack}>
      <div>
        <p className="section-label">{t("head.daysLabel")}</p>
        <div className={daysRowRoom} />
      </div>
      <div aria-hidden="true" className={pageChipRow}>
        <span className={`${chip} ${chipOff} invisible`}>{"\u00a0"}</span>
      </div>
    </div>
  );
}
