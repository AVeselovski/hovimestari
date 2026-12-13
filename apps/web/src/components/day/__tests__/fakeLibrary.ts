import { TEST_USER } from "@/__tests__/helpers/auth";
import { addDays } from "@/lib/localDate";
import {
  DEFAULT_SUGGESTIONS_LIMIT,
  foodGapItem,
  ListLeftOutBodySchema,
  mealGapItem,
  normalLeftOut,
  rankCandidates,
  recipeGapItem,
  USE_WINDOW_DAYS,
  withoutLeftOut,
  type GapItem,
  type ItemUse,
  type ListLeftOutBody,
  type Me,
  type SuggestionList,
} from "@hovimestari/types";
import type { FakeDays } from "./fakeDays";
import { refused } from "./support";

// ---------------------------------------------------------------------------
// What the server ranks a `FakeDays`'s library with, for its list and its
// fill (apps/backend/src/services/reads/gap.ts): the candidates, and the
// dates that hold each item in a window around the days asked about.
//
// `GET /days/:date/suggestions` runs `rankCandidates`, the rule the server
// answers through, over the active recipes in `recipeSummaries`, the active
// meals and the eaten favourites in `favourites`, less what the account's
// choice (`server.leftOut`) leaves out, with every entry as a use. A past
// day or a day without targets answers no list, as the server does.
// `PUT /users/me/list-left-out` stores the choice as the server stores it.
// ---------------------------------------------------------------------------

/** The library the list and the fill rank: active recipes, active saved meals and favourite foods. */
export function candidatesOf(server: FakeDays): GapItem[] {
  return [
    ...server.recipeSummaries.filter((r) => !r.archived).flatMap((r) => recipeGapItem(r) ?? []),
    ...[...server.meals.values()].filter((m) => !m.archived).map((m) => mealGapItem(m)),
    ...server.favourites.flatMap((food) => {
      // The portion as it is now: its name and unit as last eaten, its weight from `portionGrams`.
      const last = food.lastAmount?.portion ?? null;
      const id = last?.id ?? null;
      const grams = id === null ? undefined : server.portionGrams.get(id);
      const portion =
        last === null || id === null || grams === undefined ? null : { id, unit: last.unit, name: last.name, grams };
      return foodGapItem(food, portion) ?? [];
    }),
  ];
}

/** The window of uses the server reads around `dates`: 56 days before the first to 56 days after the last. */
export function useWindow(dates: readonly string[]): [string, string] {
  const sorted = [...dates].sort();
  return [addDays(sorted[0]!, -USE_WINDOW_DAYS), addDays(sorted.at(-1)!, USE_WINDOW_DAYS)];
}

/** The dates from `from` to `to` that hold each item now. */
export function usesOf(server: FakeDays, [from, to]: [string, string]): ItemUse[] {
  return server.entries
    .filter((e) => from <= e.date && e.date <= to)
    .flatMap((e): ItemUse[] => {
      if (e.recipe) return [{ kind: "recipe", id: e.recipe.id, date: e.date }];
      if (e.savedMeal) return [{ kind: "saved_meal", id: e.savedMeal.id, date: e.date }];
      if (e.food) return [{ kind: "food", id: e.food.id, date: e.date }];
      return [];
    });
}

/** The candidates the account's choice keeps, and how many it took out (`withoutLeftOut`, as the server). */
export function listedOf(server: FakeDays): { kept: GapItem[]; leftOutCount: number } {
  return withoutLeftOut(candidatesOf(server), server.leftOut);
}

/**
 * `GET /days/:date/suggestions`, as `getSuggestions` on the server: the
 * day's gap, and its listed candidates ranked by `rankCandidates`. A portion
 * is weighed at its grams in `portionGrams`.
 */
export function fakeSuggestions(server: FakeDays, date: string, includeOver: boolean): SuggestionList {
  const day = server.day(date);
  const leftOut = server.leftOut;
  if (day.gap === null || day.targets === null) {
    return { date, gap: null, suggestions: [], overCount: 0, leftOut, leftOutCount: 0 };
  }
  const { kept, leftOutCount } = listedOf(server);
  const ranked = rankCandidates({
    date,
    planned: day.withPlan,
    targets: day.targets,
    candidates: kept,
    uses: usesOf(server, useWindow([date])),
    includeOver,
    limit: DEFAULT_SUGGESTIONS_LIMIT,
  });
  return { date, gap: day.gap, ...ranked, leftOut, leftOutCount };
}

/** `PUT /users/me/list-left-out`: the whole choice, stored as the server stores it. Answers the account. */
export function fakeSetListLeftOut(server: FakeDays, body: ListLeftOutBody): Me {
  const parsed = ListLeftOutBodySchema.safeParse(body);
  if (!parsed.success) throw refused(400, "invalid_request");
  server.leftOut = normalLeftOut(parsed.data);
  return { ...TEST_USER, listLeftOut: server.leftOut };
}
