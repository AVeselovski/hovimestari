"use client";

import { FOOD_ROW_ATTRIBUTE } from "@/components/foods/FoodRow";
import { FoodViewSheet } from "@/components/foods/FoodViewSheet";
import { useFoodFavourite } from "@/components/foods/useFoodFavourite";
import { MIN_QUERY_LENGTH, useFoodFinder, type FoodFinder } from "@/components/foods/useFoodFinder";
import { useRowStars } from "@/components/items/useRowStars";
import { useToast } from "@/components/ui/Toast";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { focusAfterRowRemoval } from "@/lib/focusAfterRemoval";
import { afterFoodGone } from "@/lib/invalidation";
import type { FoodDetail, FoodSummary } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useState, type ReactElement, type RefObject } from "react";
import { LibraryFoods, OWN_FOODS_LIST } from "./LibraryFoods";

// ---------------------------------------------------------------------------
// useLibraryFoods: the Library's Foods segment, for `RecipesTab`. It calls
// the food finder once, at the page, so the field keeps its text while
// another segment shows and comes back with it. It gives the page:
//
// - `field`: the finder's search field, "Search foods", with its camera
//   button, for the page's search row on the Foods segment.
// - `body`: the segment's body (`LibraryFoods`).
// - `sheets`: the finder's scanner and own-food sheets, and the food view
//   (`FoodViewSheet`), for the page's top level.
// - `newFood`: New food, which opens the finder's own-food sheet.
//
// A food row, or a food a barcode found while the Foods segment shows and no
// view is open, opens the food view, which returns focus to that row when it
// closes. A new food saved from the finder's sheet closes it and opens no
// view: focus goes to the barcode answer's row when the finder holds one,
// else to the new food's row in My foods at rest, once it is drawn and unless
// the person pressed or typed first, else to the search field.
// Every food row carries its star (`useRowStars`). A food deleted or found
// gone is let go of every list that held its row. While the page's
// Favourites chip is pressed, the body shows the favourites at rest and the
// search asks for favourites only (`filter`).
// A delete moves focus to the next row of the list the view came from, else
// the one before, else New food. A food found gone closes the view, focus
// goes to the search field, and a toast says so.
// ---------------------------------------------------------------------------

export interface LibraryFoodsOptions {
  /** The Foods segment shows. */
  showing: boolean;
  /** The page's search field, whichever segment shows. */
  searchRef: RefObject<HTMLInputElement | null>;
  /** The page, which the scanner returns focus within. */
  pageRef: RefObject<HTMLDivElement | null>;
  /** The segment's action, New food here: focus after the last row is deleted. */
  actionRef: RefObject<HTMLButtonElement | null>;
  /** The Favourites chip is pressed: the favourites at rest, and a search of favourites only. */
  favourites: boolean;
  /** Lets go of the chip: Clear search and filters, with the finder's own clear. */
  onClearFilters: () => void;
}

export interface LibraryFoodsPart {
  field: ReactElement;
  body: ReactElement;
  sheets: ReactElement;
  newFood: (opener: HTMLElement) => void;
}

/** How long a new food's row is waited for before focus is left where it is. */
const NEW_ROW_WAIT_MS = 3000;

export function useLibraryFoods({
  showing,
  searchRef,
  pageRef,
  actionRef,
  favourites,
  onClearFilters,
}: LibraryFoodsOptions): LibraryFoodsPart {
  const t = useTranslations("recipes.search");
  const tFoods = useTranslations("foods.sheet");
  const client = useQueryClient();
  const toast = useToast();
  const view = useSheetTarget<FoodSummary>();
  const stars = useRowStars(useFoodFavourite());
  // Where focus goes when the view closes, when not to the row that opened it: set by a delete or a gone food.
  const [viewReturn, setViewReturn] = useState<HTMLElement | null>(null);
  // A selector for the element to focus once it is on the page, or the search field: after a new food is saved.
  const [focusNext, setFocusNext] = useState<string | "field" | null>(null);
  // The barcode block's row the view was opened from, as a selector: the row is drawn in the same update as the
  // view opens, and a copy saved from the view puts the copy's row in its place.
  const [openerRow, setOpenerRow] = useState<string | null>(null);

  const say = (message: string): void => {
    toast.show({ message });
  };

  function openView(food: FoodSummary, opener: HTMLElement | string | null): void {
    setViewReturn(null);
    setOpenerRow(typeof opener === "string" ? opener : null);
    view.open(typeof opener === "string" ? null : opener, food);
  }

  /** Where focus goes once the food the view shows is deleted: read while its row is still on the page. */
  function focusAfterDelete(): HTMLElement | null {
    const next = focusAfterRowRemoval(view.shown?.opener ?? null, actionRef.current);
    setViewReturn(next);
    return next;
  }

  function foodGone(id: string): void {
    finder.forget(id);
    stars.forget(id);
    // Its row leaves every list, so focus goes to the field.
    setViewReturn(searchRef.current);
    view.close();
    void afterFoodGone(client, id);
    say(tFoods("gone"));
  }

  const finder: FoodFinder = useFoodFinder({
    open: showing,
    canPick: !view.isOpen,
    inputRef: searchRef,
    contentRef: pageRef,
    say,
    onPick: openView,
    onSavedOwnFood: (food, row) => {
      if (row !== null) setFocusNext(row);
      else if (finder.query.length < MIN_QUERY_LENGTH)
        setFocusNext(`[data-list="${OWN_FOODS_LIST}"] [${FOOD_ROW_ATTRIBUTE}="${CSS.escape(food.id)}"]`);
      else setFocusNext("field");
    },
    onOwnFoodDeleted: (id) => {
      finder.forget(id);
      stars.forget(id);
      view.close();
    },
    onFoodGone: foodGone,
    label: t("foods"),
    layout: "mineFirst",
    // Switching segments with the keyboard never moves focus into the field.
    autoFocus: false,
  });

  // After the finder's own-food sheet has closed and given focus back. The field takes focus at once. A row takes
  // it once, when it is first on the page, which can be later than its data: the rest lists draw no row until both
  // have answered. The wait has a fixed end, and ends early when the person moves: a press, a key, a click alone (as
  // some assistive technology sends one) or focus moved by anything but this wait. So focus never leaves a place the
  // person moved it to.
  useEffect(() => {
    if (focusNext === null) return;
    if (focusNext === "field") {
      searchRef.current?.focus();
      setFocusNext(null);
      return;
    }
    const done = (): void => setFocusNext(null);
    // The focus this wait gives the row ends the wait too, which is where it ends anyway.
    const focusRow = (): boolean => {
      const target = document.querySelector<HTMLElement>(focusNext);
      if (target) {
        target.focus();
        done();
      }
      return target !== null;
    };
    if (focusRow()) return;
    const page = pageRef.current;
    if (page === null) {
      done();
      return;
    }
    const drawn = new MutationObserver(() => void focusRow());
    drawn.observe(page, { childList: true, subtree: true });
    const timer = setTimeout(done, NEW_ROW_WAIT_MS);
    const ends = ["pointerdown", "keydown", "click", "focusin"] as const;
    for (const type of ends) document.addEventListener(type, done, true);
    return () => {
      drawn.disconnect();
      clearTimeout(timer);
      for (const type of ends) document.removeEventListener(type, done, true);
    };
  }, [focusNext, searchRef, pageRef]);

  const handlers = {
    ...finder.ownSheetHandlers,
    onSavedFood: (saved: FoodDetail): string | null => {
      const row = finder.ownSheetHandlers.onSavedFood(saved);
      // A copy of the food the barcode found is the block's food now: Back returns to its row.
      if (row !== null && openerRow !== null) setOpenerRow(row);
      return row;
    },
  };

  const shown = view.shown;

  /** The view closes from Back or a swipe: focus goes to the block's row as it is drawn then, if the view came from it. */
  function closeView(): void {
    if (openerRow !== null) setViewReturn(document.querySelector<HTMLElement>(openerRow));
    view.close();
  }
  return {
    field: finder.field,
    body: (
      <LibraryFoods
        finder={finder}
        onOpen={(food, opener) => openView(food, opener)}
        stars={stars}
        filter={favourites ? { favourites: true, clear: onClearFilters } : undefined}
      />
    ),
    sheets: (
      <>
        {finder.stacked}
        {shown && (
          <FoodViewSheet
            key={`view-${shown.key}`}
            open={view.isOpen}
            onClose={closeView}
            returnFocusTo={viewReturn ?? shown.opener ?? searchRef.current}
            food={shown.value}
            handlers={handlers}
            focusAfterDelete={focusAfterDelete}
          />
        )}
      </>
    ),
    newFood: (opener) => finder.ownSheet.open(opener, {}),
  };
}
