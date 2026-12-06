import { fakeAuth } from "@/__tests__/helpers/auth";
import { deferred } from "@/__tests__/helpers/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { getRecipes, setRecipeFavourite } from "@/lib/api/recipes";
import { readListPlace, takeOpenedInApp } from "@/lib/recipeNav";
import type { Recipe, RecipeList } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { EGG, FETA, OIL, recipeOf, TOMATO } from "./recipeFixtures";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";
import { pinClock, renderRecipes, serveFoods, serveMeals } from "./recipesHarness";

// ---------------------------------------------------------------------------
// The star on each row of the Library's recipes: a press marks or clears the
// favourite without opening the recipe, and nothing moves. With Favourites
// on, a recipe whose star is pressed off stays in its place, its star empty,
// through the list's read that follows, until the chips or the search change.
// A failed write turns the star back and says why. Each row is checked to be
// the very same element across the states, so a row that is dropped and
// drawn again in the same place fails too.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn(),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  deleteSavedMeal: jest.fn(),
}));
jest.mock("@/lib/api/entries", () => ({
  addEntry: jest.fn(),
  setEntriesStatus: jest.fn(),
  patchEntry: jest.fn(),
  removeEntry: jest.fn(),
  restoreEntry: jest.fn(),
}));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/foods", () => ({
  getFood: jest.fn(),
  searchFoods: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
  setFavourite: jest.fn(),
  createFood: jest.fn(),
  updateFood: jest.fn(),
  deleteFood: jest.fn(),
}));
const mockRouter = { replace: jest.fn(), push: jest.fn() };
jest.mock("next/navigation", () => ({
  useRouter: () => mockRouter,
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/recipes",
}));
jest.mock("@/lib/api/recipes", () => ({
  getRecipes: jest.fn(),
  getRecipe: jest.fn(),
  createRecipe: jest.fn(),
  updateRecipe: jest.fn(),
  setRecipeArchived: jest.fn(),
  setRecipeFavourite: jest.fn(),
  deleteRecipe: jest.fn(),
}));

jest.setTimeout(15_000);

let clock: jest.SpyInstance;
let recipeServer: FakeRecipes;
const start = window.location.pathname + window.location.search;

/** Four favourites, one not, one archived favourite. */
const RECIPES = (): Recipe[] => [
  recipeOf("Eggs", 2, [{ food: EGG, grams: 240 }], { favourite: true, tags: ["Breakfast"] }),
  recipeOf("Tomato soup", 1, [{ food: TOMATO, grams: 400 }], {}),
  recipeOf("Feta bake", 1, [{ food: FETA, grams: 200 }], { favourite: true }),
  recipeOf(
    "Big omelette",
    1,
    [
      { food: EGG, grams: 300 },
      { food: OIL, grams: 20 },
    ],
    { favourite: true },
  ),
  recipeOf("Crumbs", 4, [{ food: FETA, grams: 60 }], { favourite: true }),
  recipeOf("Kesäkeitto", 4, [{ name: "Water" }], { archived: true, favourite: true }),
];

beforeEach(() => {
  mockRouter.replace.mockReset();
  mockRouter.push.mockReset();
  recipeServer = serveRecipes(new FakeRecipes(RECIPES()));
  clock = pinClock();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  serveFoods([]);
  serveMeals([]);
  window.history.pushState(null, "", "/recipes");
});
afterEach(() => {
  clock.mockRestore();
  window.history.replaceState(null, "", start);
  readListPlace();
  takeOpenedInApp();
});

const idOf = (name: string): string => [...recipeServer.recipes.values()].find((r) => r.name === name)!.id;
const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-list="recipes"] > li')];
const names = (): string[] => rows().map((li) => li.querySelector(".line-clamp-2")!.textContent ?? "");
const star = (name: string): HTMLElement => screen.getByRole("button", { name: `Favourite, ${name}` });
const chip = (name: string): HTMLElement =>
  within(screen.getByRole("group", { name: "Show only" })).getByRole("button", { name });

/** The rows on screen, as elements, with each star's state: the same elements in the same order across states. */
function snapshot(): { els: HTMLElement[]; names: string[]; stars: (string | null)[] } {
  return {
    els: rows(),
    names: names(),
    stars: rows().map((li) => li.querySelector("[data-row-star]")!.getAttribute("aria-pressed")),
  };
}

async function shown(): Promise<void> {
  await waitFor(() => expect(names()).toHaveLength(5));
}

describe("the star on a recipe row", () => {
  it("names each row's recipe and says whether it is a favourite, on active rows only", async () => {
    renderRecipes();
    await shown();
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "true");
    expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(star("Tomato soup"));
    await waitFor(() => expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "true"));
    expect(star("Tomato soup")).toHaveAccessibleName("Favourite, Tomato soup");
    // Archived recipes keep the static mark and no control.
    fireEvent.click(screen.getByRole("button", { name: "Archived recipes" }));
    await waitFor(() => expect(document.querySelector('[data-list="archived-recipes"] li')).not.toBeNull());
    const archived = document.querySelector<HTMLElement>('[data-list="archived-recipes"]')!;
    expect(within(archived).queryByRole("button")).toBeNull();
    expect(screen.queryByRole("button", { name: "Favourite, Kesäkeitto" })).toBeNull();
  });

  it("sends the mark without opening the recipe, and a press on the row opens it without the star", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledWith(idOf("Eggs"), false));
    // The row's link heard nothing: no place kept for a way back, no page opened.
    expect(takeOpenedInApp()).toBe(false);
    expect(readListPlace()).toBeNull();
    expect(mockRouter.push).not.toHaveBeenCalled();
    const link = document.querySelector<HTMLElement>(`[data-recipe-row="${idOf("Eggs")}"]`)!;
    expect(link.contains(star("Eggs"))).toBe(false);
    // The same row's link does open it, and leaves the favourite alone.
    link.addEventListener("click", (e) => e.preventDefault());
    fireEvent.click(link);
    expect(takeOpenedInApp()).toBe(true);
    expect(readListPlace()).toMatchObject({ rowId: idOf("Eggs") });
    expect(setRecipeFavourite).toHaveBeenCalledTimes(1);
  });

  it("with Favourites on, keeps an unstarred recipe in its place, its star empty, through the read, until the chips change", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(chip("Favourites"));
    expect(names()).toEqual(["Big omelette", "Crumbs", "Eggs", "Feta bake"]);
    const before = snapshot();
    // The list's read after the write is held open, to see the screen while it is out and after it lands.
    const read = deferred<RecipeList>();
    const reads = jest.mocked(getRecipes).mock.calls.length;
    jest.mocked(getRecipes).mockImplementationOnce(() => read.promise);
    star("Eggs").focus();
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "false"));
    await waitFor(() => expect(jest.mocked(getRecipes).mock.calls.length).toBeGreaterThan(reads));
    const pressed = snapshot();
    expect(pressed.els).toEqual(before.els);
    expect(pressed.names).toEqual(before.names);
    expect(pressed.stars).toEqual(["true", "true", "false", "true"]);
    // The read lands without Eggs among the favourites: the row stays where it was, the same element.
    await act(async () => read.resolve(recipeServer.list(false)));
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(false);
    const landed = snapshot();
    expect(landed.els).toEqual(before.els);
    expect(landed.names).toEqual(before.names);
    expect(landed.stars).toEqual(["true", "true", "false", "true"]);
    expect(document.activeElement).toBe(star("Eggs"));
    // The chips change: the list is what the filter holds now, without Eggs, and stays so when turned back.
    fireEvent.click(chip("Favourites"));
    expect(names()).toEqual(["Big omelette", "Crumbs", "Eggs", "Feta bake", "Tomato soup"]);
    fireEvent.click(chip("Favourites"));
    expect(names()).toEqual(["Big omelette", "Crumbs", "Feta bake"]);
  });

  it("lets the held row go when the search changes", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(chip("Favourites"));
    fireEvent.click(star("Crumbs"));
    await waitFor(() => expect(recipeServer.recipes.get(idOf("Crumbs"))!.favourite).toBe(false));
    await waitFor(() => expect(names()).toEqual(["Big omelette", "Crumbs", "Eggs", "Feta bake"]));
    fireEvent.change(screen.getByLabelText("Search my recipes"), { target: { value: "m" } });
    // Crumbs holds the "m" too, but is no favourite now.
    expect(names()).toEqual(["Big omelette"]);
  });

  it("turns the star back on a failed write, says why, and moves nothing", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(chip("Favourites"));
    const before = snapshot();
    jest.mocked(setRecipeFavourite).mockRejectedValueOnce(refusedAt(404, "recipe_not_found"));
    fireEvent.click(star("Eggs"));
    expect(await screen.findByText("This recipe is no longer available.")).toBeInTheDocument();
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "true"));
    const after = snapshot();
    expect(after.els).toEqual(before.els);
    expect(after.names).toEqual(before.names);
    expect(after.stars).toEqual(before.stars);
  });

  it("sends what the person last saw on a second press while the first is out", async () => {
    renderRecipes();
    await shown();
    const first = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(() => first.promise);
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "false"));
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "true"));
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledTimes(2));
    expect(jest.mocked(setRecipeFavourite).mock.calls).toEqual([
      [idOf("Eggs"), false],
      [idOf("Eggs"), true],
    ]);
    await act(async () => first.resolve());
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "true"));
  });
});
