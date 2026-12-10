"use client";

import { PerOneFiguresLine } from "@/components/figures/PerOneFiguresLine";
import { Icon } from "@/components/Icon";
import { useHeldStars, type RowStars } from "@/components/items/useRowStars";
import type { ListInForce } from "@/components/library/librarySegments";
import type { ListFilter } from "@/components/library/listFilterDraft";
import { ArchivedMealsView } from "@/components/log/ArchivedMealsView";
import { SavedMealRow } from "@/components/log/SavedMealRow";
import { ListEmpty } from "@/components/ui/ListEmpty";
import { btnText, fieldHintClass, listLine, listLineFrame, rowList, sectionTitle } from "@/components/ui/styles";
import { savedMealsQuery } from "@/lib/queryOptions";
import { filterMeals, sortMeals, type MealFilter, type MealSort, type SavedMeal } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// SavedMealsSection: the Library's saved meals, under "My meals". The active
// meals by name, each row with its source and its figures per meal, opening
// its edit sheet.
// Under them "Archived meals" opens the archived list in place, read on its
// first open, each row with Restore. While the list loads it keeps one
// line's room (`listLineFrame`), the height of the empty list, under the
// heading. An empty list and a list that cannot be read each say so in a
// line. Each row says what a press does (`rowDescription`).
//
// The Meals segment's search, the page's chips and its filter sheet narrow
// and order the active meals on the device, with the shared `filterMeals`
// and `sortMeals`: every word in a meal's name or source, Favourites, one
// source, the bounds per meal, and the order (by name, most protein per meal
// or fewest calories per meal). A filter that matches none says so, with the
// page's one way out under it (`ListEmpty`).
//
// Each active row has a star that marks or clears the favourite without
// opening the meal (`stars`, from the page, which lets go of a meal it
// deleted, archived or found gone). The star turns at once, and turns back
// with a toast that says why when the write fails. Nothing moves when a star
// is pressed. With Favourites off no order reads the mark, so the rows follow
// their data and a new meal takes its place. With Favourites on they hold
// (`useHeldStars` with a key) while the search, the chips and the filter stay
// as they are: a meal whose star was pressed off stays in its place, its star
// empty, until one of those changes or the segment is left. Archived meals
// carry no star.
// ---------------------------------------------------------------------------

const PAGE_MEALS_LIST = "recipes-meals";

export interface SavedMealsSectionProps {
  onOpenMeal: (meal: SavedMeal, opener: HTMLElement) => void;
  archivedOpen: boolean;
  onToggleArchived: () => void;
  onRestore: (meal: SavedMeal) => void;
  /** The id of the meal whose archive or restore runs, or null. */
  busyId: string | null;
  /** Writes wait: the app asks the server for today. */
  held: boolean;
  /** What a row's press does, for assistive tech. */
  rowDescription: string;
  /** The segment's search, as typed. */
  query: string;
  /** Whether the Favourites chip is pressed. */
  favourites: boolean;
  /** The source chip pressed, or undefined for every source. */
  source: string | undefined;
  /** The order and the bounds per meal in force, set in the filter sheet. */
  filter: ListFilter<MealSort>;
  /** What the chips and the filter put in force, read once by the page. */
  inForce: ListInForce;
  /** Lets go of the search, the chips, the order and the bounds. */
  onClearAll: () => void;
  /** The star on every active row. */
  stars: RowStars<SavedMeal>;
}

const mealId = (meal: SavedMeal): string => meal.id;
const withFavourite = (meal: SavedMeal, favourite: boolean): SavedMeal => ({ ...meal, favourite });

export function SavedMealsSection({
  onOpenMeal,
  archivedOpen,
  onToggleArchived,
  onRestore,
  busyId,
  held,
  rowDescription,
  query,
  favourites,
  source,
  filter,
  inForce,
  onClearAll,
  stars,
}: SavedMealsSectionProps): ReactElement {
  const t = useTranslations("recipes");
  const tLists = useTranslations("lists");
  const tMatch = useTranslations("recipes.noMatch");
  const tBrowse = useTranslations("log.browse");
  const id = useId();
  const read = useQuery(savedMealsQuery(false));
  const meals = read.data?.meals;
  const unavailable = meals === undefined && (read.isError || read.fetchStatus === "paused");
  // A chip that is off is left out of the filter, never sent as false.
  const narrowing: Omit<Partial<MealFilter>, "sort"> = {
    q: query,
    source,
    favourites: favourites || undefined,
    ...filter.bounds,
  };
  const filtered = meals === undefined ? undefined : sortMeals(filterMeals(meals, narrowing), filter.sort);
  // Only Favourites can take a row away at a press, so only then do the rows hold, on everything that decides them.
  const holdKey = favourites ? JSON.stringify([query, source, filter.sort, filter.bounds]) : null;
  const { rows: shown, toggle } = useHeldStars(filtered, mealId, withFavourite, holdKey, stars);
  return (
    <section aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className={`${sectionTitle} mb-1`}>
        {tLists("myMeals")}
      </h2>
      <p aria-live="polite" className="sr-only">
        {shown !== undefined && (query.trim() !== "" || inForce.narrowed)
          ? t("mealCount", { count: shown.length })
          : ""}
      </p>
      {meals === undefined ? (
        <div className={listLineFrame}>{unavailable && <p className={fieldHintClass}>{t("mealsUnavailable")}</p>}</div>
      ) : meals.length === 0 ? (
        <p className={listLine}>{tBrowse("savedMealsEmpty")}</p>
      ) : shown!.length === 0 ? (
        <>
          <p className={listLine}>{tMatch("meals")}</p>
          <ListEmpty filtered={inForce.filtered} onClear={onClearAll} />
        </>
      ) : (
        <ul data-list={PAGE_MEALS_LIST} className={rowList}>
          {shown!.map((meal) => (
            <SavedMealRow
              key={meal.id}
              meal={meal}
              meta={<PerOneFiguresLine figures={meal.figures} per="meal" />}
              onOpen={onOpenMeal}
              description={rowDescription}
              star={{ held: stars.held, onToggle: () => toggle(meal) }}
            />
          ))}
        </ul>
      )}
      <button
        type="button"
        aria-expanded={archivedOpen}
        aria-controls={`${id}-archived`}
        onClick={onToggleArchived}
        className={`${btnText} mt-1 gap-1.5`}
      >
        {tBrowse("archived")}
        <Icon
          name="chevronDown"
          className={`size-5 shrink-0 transition-transform duration-150 motion-reduce:transition-none${archivedOpen ? " rotate-180" : ""}`}
        />
      </button>
      <div id={`${id}-archived`}>
        {archivedOpen && (
          <ArchivedMealsView
            onOpenMeal={onOpenMeal}
            onRestore={onRestore}
            busyId={busyId}
            held={held}
            rowDescription={rowDescription}
          />
        )}
      </div>
    </section>
  );
}
