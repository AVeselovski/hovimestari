import { LOG_RECIPE_ROW_ATTRIBUTE } from "@/components/log/RecipeRows";
import { MEAL_ROW_ATTRIBUTE } from "@/components/log/SavedMealRow";
import type { PressGuard } from "@/hooks/usePressGuard";
import type { EntryStatus, FoodSummary, GapItem, LastAmount, RecipeSummary, SavedMeal } from "@hovimestari/types";
import { useState } from "react";
import { FOOD_ROW_ATTRIBUTE, rowSelectorOf } from "./FoodRow";
import type { View } from "./foodSheetView";
import { useSheetNavigation, type SheetNavigation, type SheetNavigationRefs } from "./useSheetNavigation";

// ---------------------------------------------------------------------------
// useFoodSheetStack: the log sheet's navigation stack and the moves that open
// a view on it, apart from `FoodSheet` so that file stays the sheet itself.
//
// - The sheet opens on the search, or on one item's view when it is opened
//   on an item (`start`), such as a row of the Day tab's "From your library".
//   That view starts with the item's proposed amount in the field and its
//   status chosen (`defaultStatus`), as if it had been opened from the top of
//   the search. Back leaves it for the search at its top, with focus in the
//   field.
// - The status holds while that first view is on top. Once the person goes
//   back or opens another view, every view starts as one opened from the
//   lists does.
// - A view a press in the lists opens appears under the finger, so it holds
//   presses for half a second (`opened`, `foodSheetView.ts`).
// ---------------------------------------------------------------------------

/** What the log sheet opens on: an item and the status its view starts with. */
export interface FoodSheetStart {
  item: GapItem;
  status: EntryStatus;
}

/**
 * The view an item opens: its food, meal or recipe, at the amount the item
 * proposes. A meal or a recipe proposes its last count or servings, else one,
 * which is what its view fills in. A food proposes its last amount, its
 * portion weighed as the portion is now.
 */
export function viewOfItem(item: GapItem): View {
  if (item.kind === "recipe") return { kind: "recipe", recipe: item.recipe, lastServings: item.recipe.lastServings };
  if (item.kind === "saved_meal") return { kind: "meal", meal: item.meal, lastCount: item.meal.lastCount };
  const last: LastAmount = { grams: item.amount.grams, portion: item.amount.portion };
  return { kind: "food", food: item.food, last };
}

export interface FoodSheetStack {
  nav: SheetNavigation<View>;
  view: View;
  /** The status the view on top starts with: the start's while its view is on top, else none. */
  defaultStatus: EntryStatus | undefined;
  /**
   * Opens the food view. `row` is the row that opened it, or a selector for
   * the row Back focuses. `held`: a press in the lists opened it, a row's or
   * Look up's, so it waits out the second tap of a double tap.
   */
  showFood: (
    food: FoodSummary,
    row: HTMLElement | string | null,
    last: LastAmount | null | undefined,
    held?: boolean,
  ) => void;
  showMeal: (meal: SavedMeal, opener: HTMLElement, lastCount: number | null) => void;
  showRecipe: (recipe: RecipeSummary, opener: HTMLElement, lastServings: number | null) => void;
  /** The meal view shows `meal` as it now is, edited, archived or restored, keeping what was typed. */
  showMealAs: (meal: SavedMeal) => void;
}

export interface UseFoodSheetStackOptions {
  refs: SheetNavigationRefs;
  start?: FoodSheetStart;
  /** The hold on a view a press in the lists opened. */
  opened: Pick<PressGuard, "hold">;
  /** A view is about to show: the sheet clears its notice. */
  onShow: () => void;
}

export function useFoodSheetStack({ refs, start, opened, onShow }: UseFoodSheetStackOptions): FoodSheetStack {
  // Fixed for the open: the sheet mounts fresh on every open.
  const [startView] = useState<View | undefined>(() => (start ? viewOfItem(start.item) : undefined));
  const nav = useSheetNavigation<View>({ kind: "search" }, refs, startView);
  // Whether the start's view is still the one on top. Any move away lets its status go.
  const [onStart, setOnStart] = useState(startView !== undefined);
  const leave = (): void => setOnStart(false);
  const tracked: SheetNavigation<View> = {
    ...nav,
    open: (view, row) => {
      leave();
      nav.open(view, row);
    },
    swap: (view) => {
      leave();
      nav.swap(view);
    },
    back: () => {
      leave();
      nav.back();
    },
    reset: () => {
      leave();
      nav.reset();
    },
  };

  function showFood(
    food: FoodSummary,
    row: HTMLElement | string | null,
    last: LastAmount | null | undefined,
    held = true,
  ): void {
    onShow();
    if (held) opened.hold();
    const next: View = { kind: "food", food, last };
    // A view over the search goes back to the search, never to another food.
    if (tracked.depth > 1) tracked.swap(next);
    else tracked.open(next, typeof row === "string" || row === null ? row : rowSelectorOf(row, FOOD_ROW_ATTRIBUTE));
  }

  function showMeal(meal: SavedMeal, opener: HTMLElement, lastCount: number | null): void {
    onShow();
    opened.hold();
    tracked.open({ kind: "meal", meal, lastCount }, rowSelectorOf(opener, MEAL_ROW_ATTRIBUTE));
  }

  function showRecipe(recipe: RecipeSummary, opener: HTMLElement, lastServings: number | null): void {
    onShow();
    opened.hold();
    tracked.open({ kind: "recipe", recipe, lastServings }, rowSelectorOf(opener, LOG_RECIPE_ROW_ATTRIBUTE));
  }

  function showMealAs(meal: SavedMeal): void {
    if (nav.view.kind === "meal" && nav.view.meal.id === meal.id) nav.replace({ ...nav.view, meal });
  }

  return {
    nav: tracked,
    view: nav.view,
    defaultStatus: onStart && start ? start.status : undefined,
    showFood,
    showMeal,
    showRecipe,
    showMealAs,
  };
}
