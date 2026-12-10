"use client";

import { PerOneFiguresLine } from "@/components/figures/PerOneFiguresLine";
import { KindLabel } from "@/components/items/KindMark";
import { btnText, fieldHintClass, rowList, sectionTitle } from "@/components/ui/styles";
import { favouritesFirst } from "@/lib/favouritesFirst";
import { savedMealsQuery } from "@/lib/queryOptions";
import type { SavedMeal } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useMemo, type ReactElement } from "react";
import { AgainButton } from "./AgainButton";
import { mealAgainItem } from "./againItems";
import { useAmountLabels } from "./amountLabel";
import type { BrowseLogging } from "./browseLogging";
import { useHeldList, useListsReady } from "./heldList";
import { activeSource, mealFilter, sourcesOf } from "./mealFilter";
import { SavedMealRow } from "./SavedMealRow";
import { SourceChips } from "./SourceChips";
import { isFavouriteMeal } from "./useMealFavourite";

// ---------------------------------------------------------------------------
// SavedMealList: the log sheet's "My meals" while browsing. The active
// meals, the favourites first and then the rest, each by name, each with
// its figures per meal and a "+" that logs it with its last count, else 1
// meal. A favourite's row has a star. The source chips sit above them when the
// meals name two sources or more, and the chosen one keeps its meals alone.
// "Archived meals" sits under the list, always, so no archived list is read
// to decide it. While the list loads only its title shows. The Day tab reads
// it ahead, so the sheet normally opens with it. Its order holds while it
// can be pressed (heldList.tsx): a mark that lands while it shows turns a
// row's star and moves no row. The next showing puts the favourites first.
// ---------------------------------------------------------------------------

/** The attribute "Archived meals" carries, so Back from the archived view puts focus on it again. */
export const ARCHIVED_ATTRIBUTE = "data-archived-meals";

export interface SavedMealListProps {
  logging: BrowseLogging;
  /** The chosen source, kept by the sheet, so the results filter by it too. */
  source: string | null;
  onSource: (source: string | null) => void;
  onArchived: (opener: HTMLElement) => void;
  /** The list cannot be read and nothing else says so already: say it here. */
  sayUnavailable: boolean;
}

/** Saved meal rows, each with its figures per meal and a "+" that logs its last count, else 1 meal. */
export function MealRows({ meals, logging }: { meals: readonly SavedMeal[]; logging: BrowseLogging }): ReactElement {
  const labels = useAmountLabels();
  return (
    <ul className={rowList}>
      {meals.map((meal) => (
        <SavedMealRow
          key={meal.id}
          meal={meal}
          meta={<PerOneFiguresLine figures={meal.figures} per="meal" />}
          onOpen={(m, opener) => logging.onOpenMeal(m, opener, m.lastCount)}
          trailing={<AgainButton item={mealAgainItem(meal, meal.lastCount, labels)} logging={logging} />}
        />
      ))}
    </ul>
  );
}

const mealId = (meal: SavedMeal): string => meal.id;

export function SavedMealList({
  logging,
  source,
  onSource,
  onArchived,
  sayUnavailable,
}: SavedMealListProps): ReactElement {
  const t = useTranslations("log.browse");
  const tLists = useTranslations("lists");
  const query = useQuery(savedMealsQuery(false));
  // Favourites first, each group by name. One array per answer, so the held list can tell a change.
  const ordered = useMemo(
    () => (query.data ? favouritesFirst(query.data.meals, isFavouriteMeal) : undefined),
    [query.data],
  );
  // The order and the chips this list showed hold while it can be pressed (heldList.tsx).
  const meals = useHeldList(ordered, mealId);
  // Its line waits for the other lists, as its rows do.
  const unavailable = useListsReady() && meals === undefined && (query.isError || query.fetchStatus === "paused");
  const sources = meals ? sourcesOf(meals) : [];
  const chosen = meals ? activeSource(meals, source) : null;
  const shown = meals ? mealFilter(meals, "", chosen) : undefined;
  return (
    <section aria-label={tLists("myMeals")} data-list="meals">
      <h3 className={`${sectionTitle} mb-1`}>
        <KindLabel kind="meal">{tLists("myMeals")}</KindLabel>
      </h3>
      {sources.length >= 2 && <SourceChips sources={sources} value={chosen} onChange={onSource} />}
      {shown === undefined ? (
        unavailable && sayUnavailable && <p className={fieldHintClass}>{t("recentUnavailable")}</p>
      ) : shown.length === 0 ? (
        <p className="py-3 text-base text-ink-muted">{t("savedMealsEmpty")}</p>
      ) : (
        <MealRows meals={shown} logging={logging} />
      )}
      <button
        type="button"
        {...{ [ARCHIVED_ATTRIBUTE]: "" }}
        onClick={(e) => onArchived(e.currentTarget)}
        className={`${btnText} mt-1`}
      >
        {t("archived")}
      </button>
    </section>
  );
}
