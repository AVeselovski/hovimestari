"use client";

import { SearchField } from "@/components/foods/SearchField";
import { KindLabel, type LabelGlyph } from "@/components/items/KindMark";
import { useRowStars } from "@/components/items/useRowStars";
import { FilterButton } from "@/components/library/FilterButton";
import { FilterSheet, useMealFilterCopy, useRecipeFilterCopy, type FilterCopy } from "@/components/library/FilterSheet";
import {
  filtersInForce,
  mealChipsOf,
  NO_CHIPS,
  NO_SEGMENT_CHIPS,
  recipeChipsOf,
  type ChipState,
} from "@/components/library/librarySegments";
import { ListChips } from "@/components/library/ListChips";
import { filterCount, NO_FILTER, type ListFilter } from "@/components/library/listFilterDraft";
import { sourcesOf } from "@/components/log/mealFilter";
import { MEAL_ROW_ATTRIBUTE } from "@/components/log/SavedMealRow";
import { SavedMealSheet, type EditSavedMeal } from "@/components/log/SavedMealSheet";
import { sayIfFailed, useMealActions } from "@/components/log/useMealActions";
import { useMealFavourite } from "@/components/log/useMealFavourite";
import type { FormSheetCallerProps } from "@/components/ui/FormSheet";
import { PageContainer } from "@/components/ui/PageContainer";
import {
  btnWide,
  fieldWithButtonField,
  fieldWithButtonRow,
  segmentActive,
  segmentButton,
  segmentButtonFieldHeight,
  segmentedTray,
  segmentedTrayFieldHeight,
  segmentInactive,
} from "@/components/ui/styles";
import { useToast } from "@/components/ui/Toast";
import { useRovingChoice } from "@/hooks/useRovingChoice";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { useToday } from "@/hooks/useToday";
import { focusAfterRowRemoval } from "@/lib/focusAfterRemoval";
import { afterSavedMealGone } from "@/lib/invalidation";
import { recipesQuery, savedMealsQuery } from "@/lib/queryOptions";
import { markOpenedInApp, readListPlace, scrollPageToTop, takeFocusAfterDelete } from "@/lib/recipeNav";
import type { MealSort, RecipeSort, SavedMeal } from "@hovimestari/types";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Fragment, useCallback, useId, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { RecipeEditorSheet } from "./RecipeEditorSheet";
import { RecipeList, type ListArrival } from "./RecipeList";
import { SavedMealsSection } from "./SavedMealsSection";
import { useLibraryFoods } from "./useLibraryFoods";

// ---------------------------------------------------------------------------
// RecipesTab: the Library, where a person keeps their recipes, their saved
// meals and their own foods. Three segments, Recipes, Meals and Foods, each
// after its kind's glyph (components/items/KindMark.tsx), one list at a time, the segment in the address (`?show=recipes|meals|foods`,
// written with `replace`, so Back and a reload keep it). The segments, the
// segment's one action (New recipe, New meal or New food) and its search
// field are one height, 48px, and sit in the same place whatever the
// segment. On Recipes and Meals the search filters the list on the device.
// On Foods it is the food finder's, which searches every food (useLibraryFoods.tsx).
// Each segment keeps its own search while the page is open. On Recipes and
// Meals the search row ends in Filter (`FilterButton`), which opens the
// segment's filter sheet: the order of the list and bounds on a serving's or
// a meal's figures. On Foods the search field takes the whole row. Under the
// search row, the one chip row (`ListChips`): Favourites, then the tags on
// Recipes or the sources on Meals (librarySegments.ts). It is drawn from the
// first frame on every segment, so each list starts at the same place. The
// chips, the order and the bounds are held here for the segment that shows,
// given to its list, and let go of when another segment is chosen. Each
// list's way out of a filter that matches nothing (`ListEmpty`) lets go of
// all of them and of the search.
//
// - Back from a recipe opened by a row, the tab opens on the list as that
//   row left it: its search here, and the chips, the archived list, the
//   scroll and the row in `RecipeList` (lib/recipeNav.ts). After a delete
//   on a recipe's page, the row that page named takes focus. Reached any
//   other way, such as by the tab bar or by a way back with nothing kept,
//   it opens fresh at its top: `<main>` keeps the scroll of the page before.
// - Recipes: the chips and the list (`RecipeList`). A row opens the recipe's
//   page. New recipe opens the editor, and a saved recipe opens its page.
// - Meals: the saved meals with the archived ones. A row opens its edit
//   sheet directly: this page keeps things, and the log sheet logs them.
// - Foods: the person's own foods and their recently scanned products at
//   rest, and a search of every food (`useLibraryFoods`, `LibraryFoods`). A
//   row opens the food's view, from which an own food is edited and a
//   catalogue food is copied as the person's own.
// - The sheets are the log sheet's own, top-level here: `SavedMealSheet`
//   without `logging` (save only) and with `archive`, the food finder's
//   sheets and the food view. Each delete confirmation is stacked on its own
//   sheet.
// - The lists read the same cached queries as the log sheet, and every
//   write edits them, so a change in either place shows in the other.
// - Writes wait while the app asks the server for today, as on the Day tab.
// - After a delete, focus goes to the next row of that list, else the row
//   before, else the segment's action. After Clear search, to the search
//   field.
// ---------------------------------------------------------------------------

const SEGMENTS = ["recipes", "meals", "foods"] as const;
export type Segment = (typeof SEGMENTS)[number];

/**
 * The glyph before each segment's name: the kind it lists, and for Foods an apple, which stands for every food,
 * the person's own, Fineli's and the scanned products alike.
 */
const SEGMENT_GLYPH: Record<Segment, LabelGlyph> = {
  recipes: { kind: "recipe" },
  meals: { kind: "meal" },
  foods: { icon: "foods" },
};

/** A segment's filter, its order type let go of: what is in force, and its sheet over that. */
interface SegmentFilter {
  filter: ListFilter<string>;
  sheet: (props: FormSheetCallerProps) => ReactElement;
}

/** The filter of a segment that has one, from its words, what is in force and how a new filter is applied. */
function segmentFilterOf<S extends string>(
  copy: FilterCopy<S>,
  filter: ListFilter<S>,
  apply: (next: ListFilter<S>) => void,
): SegmentFilter {
  return { filter, sheet: (props) => <FilterSheet {...props} copy={copy} filter={filter} onApply={apply} /> };
}

/** The segment an address names, recipes by default. */
export function segmentOf(show: string | null): Segment {
  return (SEGMENTS as readonly string[]).includes(show ?? "") ? (show as Segment) : "recipes";
}

export function RecipesTab(): ReactElement {
  const t = useTranslations("recipes");
  const tSegments = useTranslations("recipes.segments");
  const tSearch = useTranslations("recipes.search");
  const tLists = useTranslations("lists");
  const tLog = useTranslations("log");
  const client = useQueryClient();
  const toast = useToast();
  const { holding } = useToday();

  const pageRef = useRef<HTMLDivElement>(null);
  const actionRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const searchId = `${useId()}-search`;
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  // The segment the address names. A tap on the tab bar's Recipes, with no ?show=, comes back to Recipes.
  const named = segmentOf(params.get("show"));
  const [segment, setSegment] = useState<Segment>(named);
  const [seen, setSeen] = useState(named);
  // How the tab was reached: the list as a row left it, on the way back from that recipe, or the row
  // a delete named. It serves the list's first showing only.
  const [arrival, setArrival] = useState<ListArrival | null>(() =>
    typeof window === "undefined" ? null : { place: readListPlace(), focus: takeFocusAfterDelete() },
  );
  // The chips pressed, and each list's order and bounds, set in the filter sheet. They last as long as their
  // segment shows. Back from a recipe, the Recipes segment's come back as its row left them.
  const [chips, setChips] = useState<ChipState>({
    favourites: arrival?.place?.favourites ?? false,
    picks: arrival?.place?.tags ?? [],
  });
  const [filter, setFilter] = useState<ListFilter<RecipeSort>>({
    sort: arrival?.place?.sort ?? "name",
    bounds: arrival?.place?.bounds ?? {},
  });
  const [mealFilter, setMealFilter] = useState<ListFilter<MealSort>>(NO_FILTER);
  /** Leaving a segment, or Clear search and filters: no chip, by name, no bound. */
  const letGo = (): void => {
    setChips(NO_CHIPS);
    setFilter(NO_FILTER);
    setMealFilter(NO_FILTER);
  };
  const filterSheet = useSheetTarget();
  const [atTop] = useState(arrival === null || (arrival.place === null && arrival.focus === null));
  useLayoutEffect(() => {
    if (atTop) scrollPageToTop();
  }, [atTop]);
  if (named !== seen) {
    setSeen(named);
    setSegment(named);
    setArrival(null);
    letGo();
  }
  // The searches of Recipes and Meals. Foods searches through the food finder, which keeps its own text.
  const [queries, setQueries] = useState<Record<Exclude<Segment, "foods">, string>>({
    recipes: arrival?.place?.query ?? "",
    meals: "",
  });
  const query = segment === "foods" ? "" : queries[segment];
  const setQuery = (text: string): void => {
    if (segment !== "foods") setQueries((q) => ({ ...q, [segment]: text }));
  };
  /** Clear search, from the line that says none match: the line and its button go, so focus moves to the search field. */
  const clearQuery = (): void => {
    setQuery("");
    searchRef.current?.focus();
  };
  const recipeEditor = useSheetTarget();
  const roving = useRovingChoice(SEGMENTS, segment, choose);

  function choose(next: Segment): void {
    // The chosen segment pressed again changes nothing: its list stays mounted, so dropping the filter here would
    // leave the chips and lose the order and the bounds.
    if (next === segment) return;
    setSegment(next);
    setArrival(null);
    letGo();
    router.replace(next === "recipes" ? pathname : `${pathname}?show=${next}`, { scroll: false });
  }
  // A meal to edit, or null for a new one.
  const mealSheet = useSheetTarget<SavedMeal | null>();
  const [archivedOpen, setArchivedOpen] = useState(false);
  /** Clear search and filters, from a list that nothing matches: focus moves to the search field. */
  const clearAll = (): void => {
    letGo();
    clearQuery();
  };
  const foods = useLibraryFoods({
    showing: segment === "foods",
    searchRef,
    pageRef,
    actionRef,
    favourites: segment === "foods" && chips.favourites,
    onClearFilters: letGo,
  });

  const activeMeals = useQuery(savedMealsQuery(false)).data?.meals;
  const sources = activeMeals ? sourcesOf(activeMeals) : [];
  // The tags the chips offer. The list itself reads the recipes while Recipes shows.
  const activeRecipes = useQuery({ ...recipesQuery(false), enabled: segment === "recipes" }).data?.recipes;
  const segmentChips =
    segment === "recipes"
      ? recipeChipsOf(activeRecipes, chips.picks)
      : segment === "meals"
        ? mealChipsOf(activeMeals, chips.picks)
        : NO_SEGMENT_CHIPS;
  const recipeCopy = useRecipeFilterCopy();
  const mealCopy = useMealFilterCopy();
  // Recipes and Meals have a filter. Foods has none, so it has no Filter and no sheet.
  const segmentFilter =
    segment === "recipes"
      ? segmentFilterOf(recipeCopy, filter, setFilter)
      : segment === "meals"
        ? segmentFilterOf(mealCopy, mealFilter, setMealFilter)
        : null;
  const inForce = filtersInForce(chips, segmentFilter?.filter);

  const say = useCallback((message: string) => toast.show({ message }), [toast]);
  // The star on every active meal row. A meal deleted, archived or found gone is let go of, so a row held with its
  // star pressed off leaves the list.
  const mealStars = useRowStars(useMealFavourite());
  const forgetMeal = mealStars.forget;

  /** The meal is gone, deleted on another device: its sheet closes and the lists drop it. */
  const closeMeal = mealSheet.close;
  const mealGone = useCallback(
    (id: string) => {
      forgetMeal(id);
      closeMeal();
      void afterSavedMealGone(client, id);
      say(tLog("mealGone"));
    },
    [client, closeMeal, forgetMeal, say, tLog],
  );
  const meals = useMealActions({ held: holding, onGone: mealGone });

  const mealOpen = mealSheet.shown;
  const rowOpens = t("rowOpens");

  /** The edit sheet's part for `meal`: archive in place, and focus after a delete. */
  function editMeal(meal: SavedMeal): EditSavedMeal {
    return {
      kind: "edit",
      meal,
      archive: {
        busy: meals.busyId === meal.id,
        set: async (archived) => {
          const outcome = await meals.setArchived(meal, archived);
          if (outcome.ok && archived) forgetMeal(meal.id);
          return outcome;
        },
      },
      onGone: mealGone,
      onDeleted: forgetMeal,
      focusAfterDelete: () => {
        // The row may have moved between the two lists since the sheet opened.
        const row = pageRef.current?.querySelector<HTMLElement>(`[${MEAL_ROW_ATTRIBUTE}="${CSS.escape(meal.id)}"]`);
        return focusAfterRowRemoval(row ?? null, actionRef.current);
      },
    };
  }

  return (
    <PageContainer clearToast="full">
      <div ref={pageRef} className="space-y-4">
        <div
          role="tablist"
          aria-label={tSegments("label")}
          data-recipes-segments=""
          className={`${segmentedTray} ${segmentedTrayFieldHeight} grid-cols-3`}
        >
          {SEGMENTS.map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              id={`${searchId}-${key}-tab`}
              aria-selected={segment === key}
              aria-controls={`${searchId}-panel`}
              onClick={() => choose(key)}
              {...roving.optionProps(key)}
              className={`${segmentButton} ${segmentButtonFieldHeight} ${segment === key ? segmentActive : segmentInactive}`}
            >
              <KindLabel {...SEGMENT_GLYPH[key]} tone="inherit">
                {tSegments(key)}
              </KindLabel>
            </button>
          ))}
        </div>
        <div
          role="tabpanel"
          id={`${searchId}-panel`}
          aria-labelledby={`${searchId}-${segment}-tab`}
          className="space-y-4"
        >
          <button
            ref={actionRef}
            type="button"
            data-recipes-action=""
            onClick={(e) => {
              if (segment === "recipes") recipeEditor.open(e.currentTarget);
              else if (segment === "meals") mealSheet.open(e.currentTarget, null);
              else foods.newFood(e.currentTarget);
            }}
            className={btnWide}
          >
            {{ recipes: tLists("newRecipe"), meals: tLists("newMeal"), foods: tLists("newFood") }[segment]}
          </button>
          <div data-recipes-search-row="" className={fieldWithButtonRow}>
            <div className={fieldWithButtonField}>
              {segment === "foods" ? (
                foods.field
              ) : (
                <SearchField
                  key={segment}
                  id={searchId}
                  inputRef={searchRef}
                  value={query}
                  onChange={setQuery}
                  autoFocus={false}
                  label={tSearch(segment)}
                />
              )}
            </div>
            {segmentFilter && (
              <FilterButton inForce={filterCount(segmentFilter.filter)} onOpen={(opener) => filterSheet.open(opener)} />
            )}
          </div>
          <div className="pt-2">
            <ListChips
              favourites={chips.favourites}
              onFavourites={() => setChips((c) => ({ ...c, favourites: !c.favourites }))}
              options={segmentChips.options}
              isOn={segmentChips.isOn}
              onToggle={(option) => setChips((c) => ({ ...c, picks: segmentChips.toggle(option) }))}
            />
            {segment === "recipes" ? (
              <RecipeList
                query={query}
                newRecipe={actionRef}
                arrival={arrival}
                favourites={chips.favourites}
                tags={chips.picks}
                filter={filter}
                inForce={inForce}
                onClearAll={clearAll}
              />
            ) : segment === "meals" ? (
              <SavedMealsSection
                onOpenMeal={(meal, opener) => mealSheet.open(opener, meal)}
                archivedOpen={archivedOpen}
                onToggleArchived={() => setArchivedOpen((open) => !open)}
                onRestore={(meal) => void meals.setArchived(meal, false).then((outcome) => sayIfFailed(outcome, say))}
                busyId={meals.busyId}
                held={holding}
                rowDescription={rowOpens}
                query={query}
                favourites={chips.favourites}
                source={chips.picks[0]}
                filter={mealFilter}
                inForce={inForce}
                onClearAll={clearAll}
                stars={mealStars}
              />
            ) : (
              foods.body
            )}
          </div>
        </div>
      </div>
      {filterSheet.shown && segmentFilter && (
        <Fragment key={`filter-${segment}-${filterSheet.shown.key}`}>
          {segmentFilter.sheet({
            open: filterSheet.isOpen,
            returnFocusTo: filterSheet.shown.opener,
            onClose: filterSheet.close,
          })}
        </Fragment>
      )}
      {recipeEditor.shown && (
        <RecipeEditorSheet
          key={`recipe-${recipeEditor.shown.key}`}
          open={recipeEditor.isOpen}
          returnFocusTo={recipeEditor.shown.opener}
          onClose={recipeEditor.close}
          onSavedRecipe={(saved) => {
            markOpenedInApp();
            router.push(`/recipes/${saved.id}`);
          }}
        />
      )}
      {mealOpen && (
        <SavedMealSheet
          key={`meal-${mealOpen.key}`}
          open={mealSheet.isOpen}
          returnFocusTo={mealOpen.opener}
          onClose={mealSheet.close}
          sources={sources}
          {...(mealOpen.value ? editMeal(mealOpen.value) : { kind: "new" as const, initialName: "" })}
        />
      )}
      {foods.sheets}
    </PageContainer>
  );
}
