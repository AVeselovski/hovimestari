import { fakeAuth } from "@/__tests__/helpers/auth";
import { deferred } from "@/__tests__/helpers/queryClient";
import { TODAY } from "@/components/day/__tests__/support";
import { useAuth } from "@/contexts/AuthContext";
import { getRecipe, getRecipes, setRecipeFavourite } from "@/lib/api/recipes";
import { queryKeys } from "@/lib/queryKeys";
import { recipeQuery } from "@/lib/queryOptions";
import { readListPlace, takeOpenedInApp } from "@/lib/recipeNav";
import type { Recipe, RecipeList } from "@hovimestari/types";
import { QueryObserver } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { EGG, FETA, OIL, recipeOf, TOMATO } from "./recipeFixtures";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";
import { pinClock, renderRecipes, renderRecipesHolding, serveFoods, serveMeals } from "./recipesHarness";

// ---------------------------------------------------------------------------
// The star on each row of the Library's recipes: a press marks or clears the
// favourite without opening the recipe, and nothing moves. With Favourites
// on, a recipe whose star is pressed off stays in its place, its star empty,
// through the list's read that follows, until the chips or the search change.
// A failed write turns the star back and says why, and a recipe found gone
// leaves the list. Each row is checked to be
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
/** Each row's recipe, as its star names it to a screen reader. */
const names = (): string[] =>
  rows().map((li) =>
    (
      within(li)
        .getByRole("button", { name: /^Favourite, / })
        .getAttribute("aria-label") ?? ""
    ).replace(/^Favourite, /, ""),
  );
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

/** Lets every answer out land and the screen draw it. */
async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

/** Opens Filter, makes a change in its sheet, and shows the recipes. */
async function filterWith(change: (sheet: HTMLElement) => void): Promise<void> {
  fireEvent.click(document.querySelector<HTMLElement>("[data-list-filter]")!);
  const sheet = await screen.findByRole("dialog", { name: "Filter recipes" });
  change(sheet);
  fireEvent.click(within(sheet).getByRole("button", { name: "Show recipes" }));
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Filter recipes" })).toBeNull());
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

  it("dims every star while writes wait and sends nothing on a press, then sends once today is known", async () => {
    const { setHolding } = renderRecipesHolding(true);
    await shown();
    expect(rows().map((li) => li.querySelector("[data-row-star]")!.getAttribute("aria-disabled"))).toEqual([
      "true",
      "true",
      "true",
      "true",
      "true",
    ]);
    fireEvent.click(star("Tomato soup"));
    await settle();
    expect(setRecipeFavourite).not.toHaveBeenCalled();
    expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "false");
    setHolding(false);
    expect(star("Tomato soup")).not.toHaveAttribute("aria-disabled");
    fireEvent.click(star("Tomato soup"));
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledWith(idOf("Tomato soup"), true));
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

  it("with Favourites off, keeps every row the same element in the same order before, during and after a press", async () => {
    renderRecipes();
    await shown();
    const before = snapshot();
    const write = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(async (id, favourite) => {
      await write.promise;
      recipeServer.setFavourite(id, favourite);
    });
    fireEvent.click(star("Tomato soup"));
    await waitFor(() => expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "true"));
    const during = snapshot();
    expect(during.els).toEqual(before.els);
    expect(during.names).toEqual(before.names);
    expect(during.stars).toEqual(["true", "true", "true", "true", "true"]);
    const reads = jest.mocked(getRecipes).mock.calls.length;
    await act(async () => write.resolve());
    await waitFor(() => expect(jest.mocked(getRecipes).mock.calls.length).toBeGreaterThan(reads));
    await settle();
    const after = snapshot();
    expect(after.els).toEqual(before.els);
    expect(after.names).toEqual(before.names);
    expect(after.stars).toEqual(during.stars);
  });

  it("puts the star back on a refused write for a recipe that exists, with the row in its place throughout", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(chip("Favourites"));
    // Eggs cleared, which the server keeps: the row is held, its star empty.
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(false));
    await settle();
    const before = snapshot();
    expect(before.stars).toEqual(["true", "true", "false", "true"]);
    // Pressed on again, and the write fails with no answer the server confirmed.
    const write = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "true"));
    const during = snapshot();
    expect(during.els).toEqual(before.els);
    expect(during.stars).toEqual(["true", "true", "true", "true"]);
    await act(async () => write.reject(refusedAt(500, "internal_error")));
    expect(await screen.findByText("Could not confirm. Check your connection and try again.")).toBeInTheDocument();
    await settle();
    // The star is what the server holds, off, and the row has not left from under the finger.
    const after = snapshot();
    expect(after.els).toEqual(before.els);
    expect(after.names).toEqual(before.names);
    expect(after.stars).toEqual(before.stars);
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(false);
  });

  it("takes the row of a recipe found gone off the list, says why, and moves no other row", async () => {
    renderRecipes();
    await shown();
    const before = snapshot();
    // Deleted elsewhere: the server no longer has it, and the write is refused.
    const gone = idOf("Tomato soup");
    recipeServer.recipes.delete(gone);
    fireEvent.click(star("Tomato soup"));
    expect(await screen.findByText("This recipe is no longer available.")).toBeInTheDocument();
    await waitFor(() => expect(names()).not.toContain("Tomato soup"));
    await settle();
    const after = snapshot();
    const kept = before.els.filter((_el, i) => before.names[i] !== "Tomato soup");
    expect(after.els).toEqual(kept);
    expect(after.names).toEqual(["Big omelette", "Crumbs", "Eggs", "Feta bake"]);
    expect(after.stars).toEqual(["true", "true", "true", "true"]);
    expect(setRecipeFavourite).toHaveBeenCalledWith(gone, true);
  });

  it("never reads again the page of a recipe found gone, and marks the recent items and the suggestions stale", async () => {
    const { client } = renderRecipes();
    await shown();
    const gone = idOf("Tomato soup");
    // Its page is open in the app: its read is cached and watched.
    const page = new QueryObserver(client, recipeQuery(gone));
    const stop = page.subscribe(() => {});
    await waitFor(() => expect(page.getCurrentResult().isSuccess).toBe(true));
    client.setQueryData(queryKeys.recents(), { items: [] });
    client.setQueryData(queryKeys.suggestionList(TODAY, false, "|"), { items: [] });
    jest.mocked(getRecipe).mockClear();
    recipeServer.recipes.delete(gone);
    fireEvent.click(star("Tomato soup"));
    expect(await screen.findByText("This recipe is no longer available.")).toBeInTheDocument();
    await waitFor(() => expect(names()).not.toContain("Tomato soup"));
    await settle();
    expect(getRecipe).not.toHaveBeenCalled();
    expect(client.getQueryState(queryKeys.recipeDetail(gone))!.isInvalidated).toBe(true);
    expect(client.getQueryState(queryKeys.recents())!.isInvalidated).toBe(true);
    expect(client.getQueryState(queryKeys.suggestionList(TODAY, false, "|"))!.isInvalidated).toBe(true);
    stop();
  });

  it("lets the held row go when the order changes", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(chip("Favourites"));
    fireEvent.click(star("Crumbs"));
    await waitFor(() => expect(recipeServer.recipes.get(idOf("Crumbs"))!.favourite).toBe(false));
    await settle();
    expect(names()).toEqual(["Big omelette", "Crumbs", "Eggs", "Feta bake"]);
    await filterWith((sheet) =>
      fireEvent.change(within(sheet).getByLabelText("Sort by"), { target: { value: "protein" } }),
    );
    expect(names()).not.toContain("Crumbs");
    expect(names()).toHaveLength(3);
  });

  it("lets the held row go when the bounds change", async () => {
    renderRecipes();
    await shown();
    fireEvent.click(chip("Favourites"));
    fireEvent.click(star("Crumbs"));
    await waitFor(() => expect(recipeServer.recipes.get(idOf("Crumbs"))!.favourite).toBe(false));
    await settle();
    expect(names()).toEqual(["Big omelette", "Crumbs", "Eggs", "Feta bake"]);
    // A bound every recipe meets, so only the held row can leave.
    await filterWith((sheet) =>
      fireEvent.change(within(sheet).getByLabelText("Calories at most", { selector: "input" }), {
        target: { value: "100000" },
      }),
    );
    expect(names()).toEqual(["Big omelette", "Eggs", "Feta bake"]);
  });

  it("sends on, then off, for two presses before the list draws again", async () => {
    renderRecipes();
    await shown();
    // Both presses in one task: the row still shows the star as it was before either.
    act(() => {
      star("Tomato soup").click();
      star("Tomato soup").click();
    });
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledTimes(2));
    expect(jest.mocked(setRecipeFavourite).mock.calls).toEqual([
      [idOf("Tomato soup"), true],
      [idOf("Tomato soup"), false],
    ]);
    await settle();
    expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "false");
    expect(recipeServer.recipes.get(idOf("Tomato soup"))!.favourite).toBe(false);
  });

  it("sends a second press of a row once the first has its answer, and keeps what the person last saw", async () => {
    renderRecipes();
    await shown();
    const first = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(async (id, favourite) => {
      await first.promise;
      recipeServer.setFavourite(id, favourite);
    });
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "false"));
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "true"));
    await settle();
    // The server hears the presses in the order they were made.
    expect(jest.mocked(setRecipeFavourite).mock.calls).toEqual([[idOf("Eggs"), false]]);
    await act(async () => first.resolve());
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledTimes(2));
    expect(jest.mocked(setRecipeFavourite).mock.calls[1]).toEqual([idOf("Eggs"), true]);
    await settle();
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "true");
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(true);
  });
});
