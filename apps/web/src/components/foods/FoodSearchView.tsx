"use client";

import { KindLabel } from "@/components/items/KindMark";
import { AgainButton } from "@/components/log/AgainButton";
import { foodAgainItem } from "@/components/log/againItems";
import { useAmountLabels } from "@/components/log/amountLabel";
import type { BrowseLogging } from "@/components/log/browseLogging";
import { CreateActions } from "@/components/log/CreateActions";
import { ListsGuard, useHeldList, useListsReady } from "@/components/log/heldList";
import { useLastLine } from "@/components/log/lastLine";
import { activeSource, mealFilter } from "@/components/log/mealFilter";
import { RecentList } from "@/components/log/RecentList";
import { RecipeBrowseList, RecipeRows, type RecipeBrowsing } from "@/components/log/RecipeRows";
import { MealRows, SavedMealList } from "@/components/log/SavedMealList";
import { btnSecondary, btnWide, fieldHintClass, rowList, sectionTitle } from "@/components/ui/styles";
import type { ItemKind } from "@/lib/itemKind";
import { favouriteFoodsQuery, ownFoodsQuery, recentsQuery } from "@/lib/queryOptions";
import {
  filterRecipes,
  sortRecipes,
  type FavouriteFood,
  type FoodSummary,
  type RecipeSummary,
  type SavedMeal,
} from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactElement, ReactNode } from "react";
import { FoodRow } from "./FoodRow";
import type { ResultsLead } from "./useFoodFinder";

// ---------------------------------------------------------------------------
// The log sheet's own content on its search view, which `useFoodFinder`
// shows around the food results (`FoodSheet` passes them in its slots):
//
// - `Browse`, with fewer than two characters typed: "New meal" and
//   "Add an estimate", the recent items, the favourites, the recipes (five
//   at most, and a button for the rest), the saved meals, the user's own
//   foods and a button to add one. A recent
//   item, a recipe, a saved meal, and a favourite with a last amount,
//   carries the "+" that logs it again. The sheet's one primary action is
//   its footer, so every button here is a secondary one.
// - `LeadResults`, the lead of the results: the recipes that match, then the
//   saved meals that match, both filtered on the device, or, when no meal
//   does, the lines that save the text as a meal or add it as an estimate.
// - `FoodList`, one titled list of foods, which the ingredient picker's
//   browse lists reuse.
// ---------------------------------------------------------------------------

/** What the saved meals in browsing and in the results need from the sheet. */
export interface MealBrowsing {
  /** The source chip chosen, or null for all. */
  source: string | null;
  onSource: (source: string | null) => void;
  /** Opens the saved meal sheet, with a name to start from. */
  onNewMeal: (name: string, opener: HTMLElement) => void;
  /** Opens the estimate sheet, with a name to start from. */
  onEstimate: (name: string, opener: HTMLElement) => void;
  onArchived: (opener: HTMLElement) => void;
}

/** What browsing in the log sheet needs from it. */
export interface BrowseProps {
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  /** Opens the own-food sheet, with a name to start from. */
  onAddOwn: (name: string, opener: HTMLElement) => void;
  /** What browsing needs to log an item again and to open it with its last amount. */
  logging: BrowseLogging;
  meals: MealBrowsing;
  /** Whether the Recipes list shows all of its recipes, kept by the sheet for one open. */
  recipes: RecipeBrowsing;
}

export function Browse({ onOpen, onAddOwn, logging, meals, recipes }: BrowseProps): ReactElement {
  const t = useTranslations("foods.sheet");
  const tLists = useTranslations("lists");
  const labels = useAmountLabels();
  const lastLine = useLastLine();
  const favourites = useQuery(favouriteFoodsQuery());
  const own = useQuery(ownFoodsQuery());
  // When the recent items cannot be read either, their line already names the saved meals.
  const recents = useQuery(recentsQuery());
  const recentsUnavailable = !recents.data && (recents.isError || recents.fetchStatus === "paused");
  // Neither list could be read and none is held: say so once, not twice, with the other lists.
  const unavailable =
    useListsReady() &&
    !favourites.data &&
    !own.data &&
    (favourites.isError || own.isError || favourites.fetchStatus === "paused");
  return (
    <div className="space-y-6">
      <CreateActions
        onNewMeal={(opener) => meals.onNewMeal("", opener)}
        onEstimate={(opener) => meals.onEstimate("", opener)}
      />
      {/* The lists show their rows together, and a press waits until they are in place (heldList.tsx). */}
      <ListsGuard className="space-y-6">
        <RecentList logging={logging} />
        {unavailable ? (
          <p className={fieldHintClass}>{t("listsUnavailable")}</p>
        ) : (
          <>
            <FoodList
              list="favourites"
              title={t("favourites")}
              empty={t("favouritesEmpty")}
              foods={favourites.data?.foods}
              // A food leaves the favourites when its star is cleared, or turns back after a failed press: its
              // row keeps its place, unstarred, until the next open.
              left={unstarred}
              onOpen={(food, opener) => logging.onOpenFood(food, opener, food.lastAmount)}
              rowExtras={(food: FavouriteFood) => {
                if (food.lastAmount === null) return {};
                const again = foodAgainItem(food, food.lastAmount, labels);
                return {
                  meta: lastLine(food.lastAmount),
                  trailing: <AgainButton item={again} logging={logging} />,
                };
              }}
            />
          </>
        )}
        <RecipeBrowseList logging={logging} sayUnavailable={!recentsUnavailable} browsing={recipes} />
        <SavedMealList
          logging={logging}
          source={meals.source}
          onSource={meals.onSource}
          onArchived={meals.onArchived}
          sayUnavailable={!recentsUnavailable}
        />
        {!unavailable && (
          <FoodList
            list="own"
            title={tLists("myFoods")}
            kind="ownFood"
            empty={t("ownFoodsEmpty")}
            foods={own.data?.foods}
            onOpen={onOpen}
          />
        )}
        <button type="button" onClick={(e) => onAddOwn("", e.currentTarget)} className={`${btnSecondary} w-full`}>
          {tLists("newFood")}
        </button>
      </ListsGuard>
    </div>
  );
}

/** A food drawn without its star, for a row that left the Favourites while it keeps its place. */
const unstarred = <F extends FoodSummary>(food: F): F => (food.isFavourite ? { ...food, isFavourite: false } : food);

export function FoodList<F extends FoodSummary>({
  list,
  title,
  empty,
  foods,
  onOpen,
  rowExtras,
  kind,
  left,
}: {
  /** The list's name, so focus can find the row opened from it among the others. */
  list: string;
  title: string;
  /** The kind every row of the list is, such as the person's own foods: its glyph stands before the title. */
  kind?: ItemKind;
  empty: string;
  /** Undefined while the list loads. */
  foods: F[] | undefined;
  onOpen: (food: F, opener: HTMLElement) => void;
  /** A row's meta line and trailing control, if any. */
  rowExtras?: (food: F) => { meta?: ReactNode; trailing?: ReactElement };
  /** How a row the list no longer holds draws while it keeps its place, if not as it last showed. */
  left?: (food: F) => F;
}): ReactElement {
  // The order this list showed holds while it can be pressed (heldList.tsx).
  const rows = useHeldList(foods, (food) => food.id, left);
  return (
    <section aria-label={title} data-list={list}>
      <h3 className={`${sectionTitle} mb-1`}>{kind ? <KindLabel kind={kind}>{title}</KindLabel> : title}</h3>
      {rows === undefined ? null : rows.length === 0 ? (
        <p className="py-3 text-base text-ink-muted">{empty}</p>
      ) : (
        <ul className={rowList}>
          {rows.map((food) => (
            <FoodRow key={food.id} food={food} onOpen={(_row, opener) => onOpen(food, opener)} {...rowExtras?.(food)} />
          ))}
        </ul>
      )}
    </section>
  );
}

/**
 * What matches the text among the person's own things, before the food
 * results: the recipes, every word part of a recipe's name or a tag (the
 * shared `filterRecipes`), then the saved meals, every word part of a meal's
 * name or source, from the chosen source alone when one is. Both are
 * filtered on the device, from lists read once, so they follow every key and
 * show offline from what is cached. When no meal matches, the lines that
 * save the text as a meal or add it as an estimate, each opening its sheet
 * with the name filled in.
 */
export function LeadResults({
  query,
  recipes,
  found,
  logging,
  meals,
}: {
  query: string;
  recipes: readonly RecipeSummary[];
  found: readonly SavedMeal[];
  logging: BrowseLogging;
  meals: MealBrowsing;
}): ReactElement {
  const t = useTranslations("log.results");
  const tBrowse = useTranslations("log.browse");
  const tLists = useTranslations("lists");
  const said = [
    recipes.length > 0 ? t("recipeCount", { count: recipes.length }) : "",
    found.length > 0 ? t("mealCount", { count: found.length }) : "",
  ];
  return (
    <div className="mb-6 space-y-6">
      <p aria-live="polite" className="sr-only">
        {said.filter(Boolean).join(" ")}
      </p>
      {recipes.length > 0 && (
        <section aria-label={tBrowse("recipes")} data-list="recipe-results">
          <h3 className={`${sectionTitle} mb-1`}>
            <KindLabel kind="recipe">{tBrowse("recipes")}</KindLabel>
          </h3>
          <RecipeRows recipes={recipes} logging={logging} />
        </section>
      )}
      {found.length > 0 ? (
        <section aria-label={tLists("myMeals")} data-list="meal-results">
          <h3 className={`${sectionTitle} mb-1`}>
            <KindLabel kind="meal">{tLists("myMeals")}</KindLabel>
          </h3>
          <MealRows meals={found} logging={logging} />
        </section>
      ) : (
        <div data-create-from-query="" className="flex flex-col gap-2">
          <button type="button" onClick={(e) => meals.onNewMeal(query, e.currentTarget)} className={btnWide}>
            {t("saveAsMeal", { query })}
          </button>
          <button type="button" onClick={(e) => meals.onEstimate(query, e.currentTarget)} className={btnWide}>
            {t("addAsEstimate", { query })}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * The lead of the log sheet's results for a typed text: the recipes and the
 * saved meals it matches, from the lists the sheet holds, the meals from the
 * chosen source alone when one is. A plain function of the text, as
 * `useFoodFinder` asks of a lead.
 */
export function leadResults({
  recipes,
  meals,
  logging,
  browsing,
}: {
  /** The active recipes and saved meals, undefined while not read. */
  recipes: readonly RecipeSummary[] | undefined;
  meals: readonly SavedMeal[] | undefined;
  logging: BrowseLogging;
  browsing: MealBrowsing;
}): ResultsLead {
  return function lead(query) {
    const found = mealFilter(meals ?? [], query, activeSource(meals ?? [], browsing.source));
    const matched = sortRecipes(filterRecipes(recipes ?? [], { archived: false, q: query }), "name");
    return {
      node: <LeadResults query={query} recipes={matched} found={found} logging={logging} meals={browsing} />,
      foodsTitled: found.length > 0 || matched.length > 0,
    };
  };
}
