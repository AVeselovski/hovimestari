import { uuid } from "@/components/foods/__tests__/support";
import { holdRecipe } from "@/components/log/__tests__/logHarness";
import { recipeOf } from "@/components/recipes/__tests__/recipeFixtures";
import { getSuggestions } from "@/lib/api/gap";
import { recipeSummaryOf } from "@/lib/recipeCache";
import { foodGapItem, positionOf, type FavouriteFood, type SavedMeal, type Suggestion } from "@hovimestari/types";
import { waitFor, within } from "@testing-library/react";
import { FakeDays, serve } from "./harness";
import { foodEntry, TODAY } from "./support";

// ---------------------------------------------------------------------------
// The world and the reads the suites of "From your library" share. Each suite
// mocks the API modules itself, because `jest.mock` applies to the file that
// calls it.
// ---------------------------------------------------------------------------

/** A timeout as axios rejects it: the request may have landed. */
export const timeout = (): Error =>
  Object.assign(new Error("timeout of 10000ms exceeded"), { isAxiosError: true, code: "ECONNABORTED" });

export interface World {
  server: FakeDays;
  bowl: SavedMeal;
  pizza: SavedMeal;
}

export function meal(name: string, energyKcal: number, proteinG: number, source: string | null = null): SavedMeal {
  return {
    id: uuid(),
    name,
    source,
    description: null,
    figures: { energyKcal, proteinG, carbsG: 10, fatG: 10 },
    archived: false,
    favourite: false,
    lastCount: null,
  };
}

/**
 * Today with 250 g of quark eaten, against 1900 to 2200 kcal and 140 to 180 g.
 * The library: Chicken curry, one serving of 620 kcal and 48 g; Salmon bowl,
 * 700 kcal and 45 g from Calori; Egg salad, 300 kcal and 20 g; and Pizza, 2400
 * kcal, past the upper bound with anything.
 */
export function world(): World {
  const server = new FakeDays([foodEntry("Quark", 250)]);
  const chicken = { id: uuid(), name: "Chicken", per100g: { energyKcal: 124, proteinG: 9.6, carbsG: 4, fatG: 6 } };
  holdRecipe(server, recipeSummaryOf(recipeOf("Chicken curry", 1, [{ food: chicken, grams: 500 }])));
  const bowl = meal("Salmon bowl", 700, 45, "Calori");
  const pizza = meal("Pizza", 2400, 90);
  for (const m of [bowl, meal("Egg salad", 300, 20), pizza]) server.meals.set(m.id, m);
  serve(server);
  return { server, bowl, pizza };
}

export const section = (): HTMLElement => document.querySelector<HTMLElement>("[data-gap-section]")!;
/** The row bodies' names, top to bottom. */
export const rowNames = (): string[] =>
  [...section().querySelectorAll<HTMLElement>("[data-gap-row]")].map(
    (b) => b.querySelector(".line-clamp-2")?.textContent ?? "",
  );
export const rowBody = (name: string): HTMLElement =>
  [...section().querySelectorAll<HTMLElement>("[data-gap-row]")].find(
    (b) => b.querySelector(".line-clamp-2")?.textContent === name,
  )!;
export const plusOf = (name: string): HTMLElement =>
  within(section()).getByRole("button", { name: `Add ${name} to the plan` });
export const armed = (): Promise<void> =>
  waitFor(() => expect(section().querySelector('[data-press-guard="waiting"]')).toBeNull());
/** The "Planned becomes" lines as they read on screen. */
export const afterLines = (): string[] =>
  [...section().querySelectorAll<HTMLElement>("[data-gap-after]")].map((l) => l.textContent ?? "");

/**
 * Lists `food`, a favourite whose last amount adds no figure, after the rows
 * the rule ranks, on every read of today's list from now on. The rule leaves
 * such an item out, so this stands in for a list that offers an add which
 * moves no figure of the plan. `food` must be in `server.foods` with the same
 * values, so the add counts it at zero too. Call it after `serve`.
 */
export function listWithNoFigures(server: FakeDays, food: FavouriteFood): void {
  jest.mocked(getSuggestions).mockImplementation(async (date, includeOver) => {
    const list = server.suggestions(date, includeOver);
    const day = server.day(TODAY);
    const item = foodGapItem(food, null);
    if (date !== TODAY || item === null || day.targets === null) return list;
    const planned = day.withPlan;
    const extra: Suggestion = {
      ...item,
      after: {
        figures: planned.figures,
        energy: positionOf(planned.figures.energyKcal, day.targets.energyKcal),
        protein: positionOf(planned.figures.proteinG, day.targets.proteinG),
        includesEstimate: planned.includesEstimate,
      },
      fits: true,
      nearestUse: null,
    };
    return { ...list, suggestions: [...list.suggestions, extra] };
  });
}
