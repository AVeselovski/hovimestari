import { sortedSources, sourcesOf } from "@/components/log/mealFilter";
import { sameTag, tagsInUse } from "@/components/recipes/tags";
import { MAX_RECIPE_TAGS, type RecipeSummary, type SavedMeal } from "@hovimestari/types";
import { boundCount, filterCount, type ListFilter } from "./listFilterDraft";

// ---------------------------------------------------------------------------
// What each Library segment puts in the one chip row after Favourites, and
// what a press of one of those chips does. The page holds the chips of the
// segment that shows (`ChipState`) and lets go of them when another segment
// is chosen, as it lets go of the order and the bounds.
//
// - Recipes: every tag the recipes use, in Finnish order, each once whatever
//   its case. Any number can be pressed, up to the most a recipe filter
//   takes, and every one pressed must hold. A pressed tag stays a chip while
//   pressed, also once no recipe holds it.
// - Meals: every source the active meals name, in Finnish order. One at a
//   time, since a meal has one source: pressing another lets go of the
//   first. A pressed source stays a chip, in its place, while pressed, as the
//   log sheet's source chips do.
// - Foods: none. Favourites stands alone.
// ---------------------------------------------------------------------------

/** The chips pressed on the segment that shows: Favourites, and the segment's own (tags or a source). */
export interface ChipState {
  favourites: boolean;
  picks: readonly string[];
}

export const NO_CHIPS: ChipState = { favourites: false, picks: [] };

/** A segment's chips after Favourites, which are pressed, and the picks a press of one leaves. */
export interface SegmentChips {
  options: readonly string[];
  isOn: (option: string) => boolean;
  toggle: (option: string) => readonly string[];
}

/** The tag chips over `recipes`, undefined while they load. */
export function recipeChipsOf(recipes: readonly RecipeSummary[] | undefined, picks: readonly string[]): SegmentChips {
  const used = tagsInUse(recipes ?? []);
  const isOn = (tag: string): boolean => picks.some((chosen) => sameTag(chosen, tag));
  return {
    options: [...used, ...picks.filter((tag) => !used.some((u) => sameTag(u, tag)))],
    isOn,
    toggle: (tag) =>
      isOn(tag)
        ? picks.filter((chosen) => !sameTag(chosen, tag))
        : picks.length < MAX_RECIPE_TAGS
          ? [...picks, tag]
          : picks,
  };
}

/** The source chips over the active `meals`, undefined while they load. */
export function mealChipsOf(meals: readonly SavedMeal[] | undefined, picks: readonly string[]): SegmentChips {
  const isOn = (source: string): boolean => picks.includes(source);
  return {
    options: sortedSources([...(meals ? sourcesOf(meals) : []), ...picks]),
    isOn,
    toggle: (source) => (isOn(source) ? [] : [source]),
  };
}

/** Foods: no chip after Favourites. */
export const NO_SEGMENT_CHIPS: SegmentChips = { options: [], isOn: () => false, toggle: () => [] };

/**
 * What is in force on a list besides its search. `narrowed`: a chip or a bound takes rows out, so a screen reader
 * hears the count of what is left. An order alone takes nothing out, so it says no count. `filtered`: anything at
 * all, an order other than by name included, so the way out of an empty list says "Clear search and filters".
 */
export interface ListInForce {
  narrowed: boolean;
  filtered: boolean;
}

/** The one reading of what is in force on the segment that shows: its chips, and its filter where it has one. */
export function filtersInForce(chips: ChipState, filter?: ListFilter<string>): ListInForce {
  const chipsOn = chips.favourites || chips.picks.length > 0;
  return {
    narrowed: chipsOn || (filter !== undefined && boundCount(filter.bounds) > 0),
    filtered: chipsOn || (filter !== undefined && filterCount(filter) > 0),
  };
}
