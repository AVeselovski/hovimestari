import { queryWrapper } from "@/__tests__/helpers/queryClient";
import { FakeDays, seededClient, serve } from "@/components/day/__tests__/harness";
import { TODAY } from "@/components/day/__tests__/support";
import { detailOf, ownFood, refusal, uuid } from "@/components/foods/__tests__/support";
import { TodayProvider } from "@/components/targets/TodayProvider";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { TodayContext } from "@/hooks/useToday";
import {
  createFood,
  deleteFood,
  getFood,
  getOwnFoods,
  getScannedFoods,
  searchFoodsSplit,
  updateFood,
} from "@/lib/api/foods";
import type { FoodDetail, FoodSummary, OwnFoodBody, SavedMeal } from "@hovimestari/types";
import type { QueryClient } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import type { ReactElement } from "react";
import { RecipesTab } from "../RecipesTab";

// ---------------------------------------------------------------------------
// The Library's suites run the real page against `FakeDays`, which
// answers the saved meal routes as the server does, and a small store of own
// foods that answers the food routes. A suite mocks the API modules itself,
// because `jest.mock` applies to the file that calls it.
// ---------------------------------------------------------------------------

/** The user's own foods on the fake server, by id, kept in name order on read. */
export const foodStore = new Map<string, FoodDetail>();
/** The catalogue foods on the fake server, by id: Fineli foods and scanned products, which a search finds. */
export const catalogueStore = new Map<string, FoodDetail>();
/** The ids of the products scanned, newest first, as `GET /foods/scanned` lists them. */
export const scannedIds: string[] = [];

const finnish = new Intl.Collator("fi");
const summaryOf = ({ barcode: _b, fineli: _f, portions: _p, lastAmount: _l, ...s }: FoodDetail): FoodSummary => s;

/** Puts `names` on the server as own foods and answers the food routes from the store. */
export function serveFoods(names: readonly string[], overrides: Partial<FoodSummary> = {}): FoodDetail[] {
  foodStore.clear();
  const foods = names.map((name) => detailOf(ownFood(name, overrides)));
  for (const food of foods) foodStore.set(food.id, food);
  jest.mocked(getOwnFoods).mockImplementation(async () => ({
    foods: [...foodStore.values()].map(summaryOf).sort((a, b) => finnish.compare(a.name, b.name)),
  }));
  catalogueStore.clear();
  scannedIds.length = 0;
  // A suite that mocks these routes gets them answered from the stores, the Library's Foods segment reads them.
  if (jest.isMockFunction(getScannedFoods))
    jest.mocked(getScannedFoods).mockImplementation(async (limit: number) => ({
      foods: scannedIds.slice(0, limit).flatMap((id) => {
        const food = catalogueStore.get(id);
        return food ? [summaryOf(food)] : [];
      }),
    }));
  if (jest.isMockFunction(searchFoodsSplit))
    jest.mocked(searchFoodsSplit).mockImplementation(async (q: string) => {
      const words = q.toLowerCase().split(/\s+/).filter(Boolean);
      const matches = (food: FoodDetail) => words.every((word) => food.name.toLowerCase().includes(word));
      const byName = (a: FoodSummary, b: FoodSummary) => finnish.compare(a.name, b.name);
      return {
        own: [...foodStore.values()].filter(matches).map(summaryOf).sort(byName),
        foods: [...catalogueStore.values()].filter(matches).map(summaryOf).sort(byName),
        near: [],
      };
    });
  if (jest.isMockFunction(createFood))
    jest.mocked(createFood).mockImplementation(async (body: OwnFoodBody) => {
      const food = detailOf(ownFood(body.name), { per100g: body.per100g, barcode: body.barcode ?? null });
      foodStore.set(food.id, food);
      return { ...food };
    });
  jest.mocked(getFood).mockImplementation(async (id) => {
    const catalogued = catalogueStore.get(id);
    if (catalogued) return { ...catalogued };
    const food = foodStore.get(id);
    if (!food) throw refusal(404, "food_not_found");
    return { ...food };
  });
  jest.mocked(updateFood).mockImplementation(async (id, body) => {
    const food = foodStore.get(id);
    if (!food) throw refusal(404, "food_not_found");
    const next: FoodDetail = {
      ...food,
      name: body.name,
      per100g: body.per100g,
      barcode: body.barcode ?? null,
    };
    foodStore.set(id, next);
    return { ...next };
  });
  jest.mocked(deleteFood).mockImplementation(async (id) => {
    foodStore.delete(id);
  });
  return foods;
}

/** Puts catalogue foods on the server, and lists those given as `scanned` as scanned, newest first. */
export function serveCatalogue(foods: readonly FoodDetail[], scanned: readonly FoodDetail[] = []): void {
  for (const food of [...foods, ...scanned]) catalogueStore.set(food.id, food);
  scannedIds.splice(0, scannedIds.length, ...scanned.map((food) => food.id));
}

export function savedMeal(name: string, source: string | null, overrides: Partial<SavedMeal> = {}): SavedMeal {
  return {
    id: uuid(),
    name,
    source,
    description: null,
    figures: { energyKcal: 600, proteinG: 40, carbsG: 60, fatG: 20 },
    archived: false,
    favourite: false,
    lastCount: null,
    ...overrides,
  };
}

/** A fake server with `meals` on it, behind the mocked saved meal and day routes. */
export function serveMeals(meals: readonly SavedMeal[]): FakeDays {
  const server = new FakeDays([]);
  for (const meal of meals) server.meals.set(meal.id, meal);
  // The recipes are the recipe server's (recipeServer.ts), which a suite puts up itself.
  serve(server, { recipes: false });
  return server;
}

export function RecipesHarness(): ReactElement {
  return (
    <TodayProvider>
      <ToastProvider>
        <RecipesTab />
        <ToastRegion />
      </ToastProvider>
    </TodayProvider>
  );
}

export function renderRecipes(client: QueryClient = seededClient()): { client: QueryClient; unmount: () => void } {
  const view = render(<RecipesHarness />, { wrapper: queryWrapper(client) });
  return { client, unmount: view.unmount };
}

/**
 * The page under a today the test holds, in place of the provider that asks
 * the server: `setHolding(true)` makes writes wait, as while the app asks
 * the server for today, and `setHolding(false)` is today's answer landing.
 */
export function renderRecipesHolding(
  holding: boolean,
  client: QueryClient = seededClient(),
): { client: QueryClient; setHolding: (holding: boolean) => void } {
  const tree = (held: boolean): ReactElement => (
    <TodayContext.Provider
      value={{ today: TODAY, holding: held, confirm: "fresh", unconfirmed: false, retry: () => {} }}
    >
      <ToastProvider>
        <RecipesTab />
        <ToastRegion />
      </ToastProvider>
    </TodayContext.Provider>
  );
  const view = render(tree(holding), { wrapper: queryWrapper(client) });
  return { client, setHolding: (held) => view.rerender(tree(held)) };
}

/** Pins the device's clock to the fixtures' today, in the morning. */
export function pinClock(): jest.SpyInstance {
  return jest.spyOn(Date, "now").mockReturnValue(Date.parse(`${TODAY}T10:00:00Z`));
}

/** The section with this heading. */
export const section = (name: string): HTMLElement => screen.getByRole("region", { name });

/**
 * The names on the rows of `list` inside the section headed `heading`, in
 * order: the first line of a meal row's button, the first line inside a food
 * row's text column. Read from the DOM, so it also reads a list behind an
 * open sheet. A list outside that section reads as no rows.
 */
export function rowNames(heading: string, list: string): string[] {
  const title = [...document.querySelectorAll("section > h2")].find((h) => h.textContent === heading);
  const root = title?.parentElement?.querySelector<HTMLElement>(`[data-list="${list}"]`);
  if (!root) return [];
  return [...root.querySelectorAll("li")].map((li) => {
    const first = li.querySelector("button > span");
    const name = first?.firstElementChild?.tagName === "SPAN" ? first.firstElementChild : first;
    return name?.textContent ?? "";
  });
}

/** The top sheet on screen: the last modal dialog that is not a toast. */
export const topSheet = (): HTMLElement =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]:not([data-toast])')].at(-1)!;
