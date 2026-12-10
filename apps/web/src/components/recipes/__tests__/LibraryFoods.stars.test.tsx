import { deferred } from "@/__tests__/helpers/queryClient";
import { confirmArmed, viewHoldPassed } from "@/__tests__/sheet";
import { toasts } from "@/components/day/__tests__/harness";
import { detailOf, fineliFood, listsInPlace, offFood, refusal } from "@/components/foods/__tests__/support";
import { searchFoodsSplit, setFavourite } from "@/lib/api/foods";
import { splitFoodSearchQuery } from "@/lib/queryOptions";
import type { FoodSearchResult } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { headings, openDialogs, panel, rowIn, setUpFoodsPage, typeSearch, view } from "./libraryFoodsSetup";
import {
  foodStore,
  pinClock,
  renderRecipes,
  renderRecipesHolding,
  rowNames,
  serveCatalogue,
  serveFoods,
} from "./recipesHarness";

// The star on every row of the Library's Foods segment: at rest in My foods
// and Recently scanned, and in both sections of a search. A press marks or
// clears the favourite without opening the food, the row's star turns and
// no row moves. Run against the real page and the food store of
// recipesHarness.tsx.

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
  searchFoodsSplit: jest.fn(),
  getScannedFoods: jest.fn(),
  lookupBarcode: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
  setFavourite: jest.fn(),
  createFood: jest.fn(),
  updateFood: jest.fn(),
  deleteFood: jest.fn(),
  addPortion: jest.fn(),
  updatePortion: jest.fn(),
  deletePortion: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams("show=foods"),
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
const quark = detailOf(fineliFood("Rahka, maustamaton"));
const oat = detailOf(fineliFood("Kaurahiutale"));
const scannedQuark = offFood("Valio rahka", "6408430000258");
const scannedBar = offFood("Protein bar", "6408430000265");

beforeEach(() => {
  clock = pinClock();
  serveFoods(["Rye bread", "Rahka pancake"]);
  serveCatalogue([quark, oat], [scannedBar, scannedQuark]);
  setUpFoodsPage();
  jest.mocked(setFavourite).mockResolvedValue(undefined);
});
afterEach(() => clock.mockRestore());

const OWN = "recipes-foods";
const SCANNED = "recipes-scanned";
const OWN_RESULTS = "results-own";
const OTHER_RESULTS = "results";

/** The star control of the row named `name` inside the list `list`. */
const starIn = (list: string, name: string): HTMLElement =>
  within(document.querySelector<HTMLElement>(`[data-list="${list}"]`)!).getByRole("button", {
    name: `Favourite, ${name}`,
  });

/** Every star control in the list, by name, with whether it is on. */
const starsIn = (list: string): Array<[string, string | null]> =>
  [...document.querySelectorAll<HTMLElement>(`[data-list="${list}"] [data-row-star]`)].map((star) => [
    star.getAttribute("aria-label") ?? "",
    star.getAttribute("aria-pressed"),
  ]);

async function atRest(): Promise<void> {
  await waitFor(() => expect(rowNames("My foods", OWN)).toHaveLength(2));
  await listsInPlace();
}

async function search(text: string): Promise<void> {
  typeSearch(text);
  await waitFor(() => expect(searchFoodsSplit).toHaveBeenCalledWith(text, expect.anything()));
  await waitFor(() => expect(headings()).toEqual(["My foods", "Other matches"]));
}

describe("A star on every Library food row", () => {
  it("puts a star control on every row of My foods and Recently scanned, beside the row's button", async () => {
    renderRecipes();
    await atRest();
    expect(starsIn(OWN)).toEqual([
      ["Favourite, Rahka pancake", "false"],
      ["Favourite, Rye bread", "false"],
    ]);
    expect(starsIn(SCANNED)).toEqual([
      ["Favourite, Protein bar", "false"],
      ["Favourite, Valio rahka", "false"],
    ]);
    const row = document.querySelector<HTMLElement>(`[data-list="${OWN}"] li:first-child [data-food-row]`)!;
    const star = starIn(OWN, "Rahka pancake");
    expect(row.contains(star)).toBe(false);
    expect(star.parentElement).toBe(row.parentElement);
  });

  it("puts a star control on every row of both search sections", async () => {
    renderRecipes();
    await atRest();
    await search("rahka");
    expect(starsIn(OWN_RESULTS)).toEqual([["Favourite, Rahka pancake", "false"]]);
    expect(starsIn(OTHER_RESULTS)).toEqual([
      ["Favourite, Rahka, maustamaton", "false"],
      ["Favourite, Valio rahka", "false"],
    ]);
  });

  it("marks a food from its row without opening it, and nothing else turns or moves", async () => {
    const answer = deferred<void>();
    jest.mocked(setFavourite).mockImplementation(() => answer.promise);
    renderRecipes();
    await atRest();
    const ownBefore = rowNames("My foods", OWN);
    const scannedBefore = rowNames("Recently scanned", SCANNED);
    const rowsBefore = [...panel().querySelectorAll("li")];
    fireEvent.click(starIn(OWN, "Rye bread"));
    await waitFor(() => expect(starIn(OWN, "Rye bread")).toHaveAttribute("aria-pressed", "true"));
    expect(setFavourite).toHaveBeenCalledWith(expect.any(String), true);
    expect(openDialogs()).toEqual([]);
    // The same rows, the same elements, in the same order, and only the pressed star turned.
    expect(rowNames("My foods", OWN)).toEqual(ownBefore);
    expect(rowNames("Recently scanned", SCANNED)).toEqual(scannedBefore);
    expect([...panel().querySelectorAll("li")]).toEqual(rowsBefore);
    expect(starsIn(OWN)).toEqual([
      ["Favourite, Rahka pancake", "false"],
      ["Favourite, Rye bread", "true"],
    ]);
    expect(starsIn(SCANNED).every(([, on]) => on === "false")).toBe(true);
    await act(async () => answer.resolve());
    expect(starIn(OWN, "Rye bread")).toHaveAttribute("aria-pressed", "true");
    expect([...panel().querySelectorAll("li")]).toEqual(rowsBefore);
  });

  it("opens the food from the row's button, and the row's press never turns the star", async () => {
    renderRecipes();
    await atRest();
    const row = document.querySelector<HTMLElement>(`[data-list="${OWN}"] li:first-child [data-food-row]`)!;
    fireEvent.click(row);
    await waitFor(() => expect(openDialogs()).toHaveLength(1));
    expect(setFavourite).not.toHaveBeenCalled();
    // Under the open sheet the page is out of reach, so the star is read from the page itself.
    expect(starsIn(OWN)).toEqual([
      ["Favourite, Rahka pancake", "false"],
      ["Favourite, Rye bread", "false"],
    ]);
  });

  it("a scanned row's own star turns its row in Recently scanned and in a cached search", async () => {
    const { client } = renderRecipes();
    await atRest();
    await search("rahka");
    expect(starIn(OTHER_RESULTS, "Valio rahka")).toHaveAttribute("aria-pressed", "false");
    typeSearch("");
    await waitFor(() => expect(headings()).toEqual(["My foods", "Recently scanned"]));
    await listsInPlace();
    fireEvent.click(starIn(SCANNED, "Valio rahka"));
    await waitFor(() => expect(starIn(SCANNED, "Valio rahka")).toHaveAttribute("aria-pressed", "true"));
    const cached = client.getQueryData<FoodSearchResult>(splitFoodSearchQuery("rahka").queryKey);
    expect(cached?.foods.find((f) => f.id === scannedQuark.id)?.isFavourite).toBe(true);
    // The search shows it at once from the cache, before any read answers again.
    jest.mocked(searchFoodsSplit).mockImplementation(() => new Promise(() => {}));
    typeSearch("rahka");
    await waitFor(() => expect(headings()).toEqual(["My foods", "Other matches"]));
    expect(starIn(OTHER_RESULTS, "Valio rahka")).toHaveAttribute("aria-pressed", "true");
  });

  it("puts a refused mark back on its row, says why in a toast and moves no row", async () => {
    jest.mocked(setFavourite).mockRejectedValue(refusal(422, "validation_error"));
    renderRecipes();
    await atRest();
    const rowsBefore = [...panel().querySelectorAll("li")];
    fireEvent.click(starIn(SCANNED, "Protein bar"));
    await waitFor(() => expect(toasts()).toHaveLength(1));
    await waitFor(() => expect(starIn(SCANNED, "Protein bar")).toHaveAttribute("aria-pressed", "false"));
    expect([...panel().querySelectorAll("li")]).toEqual(rowsBefore);
  });

  it("holds a search's rows in place while its answer shows: a read that ranks the marked food first moves nothing", async () => {
    const { client } = renderRecipes();
    await atRest();
    await search("rahka");
    const before = rowNames("Other matches", OTHER_RESULTS);
    expect(before).toEqual(["Rahka, maustamaton", "Valio rahka"]);
    fireEvent.click(starIn(OTHER_RESULTS, "Valio rahka"));
    await waitFor(() => expect(starIn(OTHER_RESULTS, "Valio rahka")).toHaveAttribute("aria-pressed", "true"));
    // A later read ranks the favourite first, as the server does.
    const ranked = jest.mocked(searchFoodsSplit).getMockImplementation()!;
    jest.mocked(searchFoodsSplit).mockImplementation(async (...args) => {
      const answer = await ranked(...args);
      const foods = [...answer.foods]
        .reverse()
        .map((f) => (f.id === scannedQuark.id ? { ...f, isFavourite: true } : f));
      return { ...answer, foods };
    });
    await act(() => client.refetchQueries({ queryKey: splitFoodSearchQuery("rahka").queryKey }));
    await waitFor(() =>
      expect(
        client.getQueryData<FoodSearchResult>(splitFoodSearchQuery("rahka").queryKey)?.foods.map((f) => f.name),
      ).toEqual(["Valio rahka", "Rahka, maustamaton"]),
    );
    expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(before);
    expect(starIn(OTHER_RESULTS, "Valio rahka")).toHaveAttribute("aria-pressed", "true");
    // A new search starts from its own answer.
    typeSearch("rahk");
    await waitFor(() =>
      expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Valio rahka", "Rahka, maustamaton"]),
    );
  });

  it("dims every star while writes wait for today, sends nothing on a press, and takes presses once today answers", async () => {
    const { setHolding } = renderRecipesHolding(true);
    await atRest();
    for (const list of [OWN, SCANNED])
      for (const star of document.querySelectorAll(`[data-list="${list}"] [data-row-star]`))
        expect(star).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(starIn(OWN, "Rye bread"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(setFavourite).not.toHaveBeenCalled();
    expect(starIn(OWN, "Rye bread")).toHaveAttribute("aria-pressed", "false");
    setHolding(false);
    expect(starIn(OWN, "Rye bread")).not.toHaveAttribute("aria-disabled");
    fireEvent.click(starIn(OWN, "Rye bread"));
    await waitFor(() => expect(starIn(OWN, "Rye bread")).toHaveAttribute("aria-pressed", "true"));
    expect(setFavourite).toHaveBeenCalledTimes(1);
  });
});

describe("A food let go of while a search holds its rows", () => {
  /** Searches "rahka" and stars the own food's row in the search, so the section holds a record of it. */
  async function starInSearch(): Promise<ReturnType<typeof renderRecipes>> {
    const page = renderRecipes();
    await atRest();
    await search("rahka");
    fireEvent.click(starIn(OWN_RESULTS, "Rahka pancake"));
    await waitFor(() => expect(starIn(OWN_RESULTS, "Rahka pancake")).toHaveAttribute("aria-pressed", "true"));
    await waitFor(() => expect(setFavourite).toHaveBeenCalledTimes(1));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    return page;
  }

  const pancakeId = (): string => [...foodStore.values()].find((f) => f.name === "Rahka pancake")!.id;

  it("a starred own food deleted from its view leaves the search's My foods, also after the search is read again", async () => {
    const { client } = await starInSearch();
    const id = pancakeId();
    fireEvent.click(rowIn(OWN_RESULTS, { id })!);
    await waitFor(() => expect(view("Rahka pancake")).not.toBeNull());
    await viewHoldPassed(() => view("Rahka pancake")!);
    fireEvent.click(within(view("Rahka pancake")!).getByRole("button", { name: "Delete food" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete Rahka pancake?" });
    await confirmArmed();
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(rowNames("My foods", OWN_RESULTS)).toEqual([]));
    await act(() => client.refetchQueries({ queryKey: splitFoodSearchQuery("rahka").queryKey }));
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(rowNames("My foods", OWN_RESULTS)).toEqual([]);
    expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Rahka, maustamaton", "Valio rahka"]);
  });

  it("a starred food the view finds gone leaves its held section, with the toast", async () => {
    await starInSearch();
    const id = pancakeId();
    foodStore.delete(id);
    fireEvent.click(rowIn(OWN_RESULTS, { id })!);
    await waitFor(() => expect(toasts().map((t) => t.textContent)).toContain("This food is no longer available."));
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(rowNames("My foods", OWN_RESULTS)).toEqual([]));
    expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Rahka, maustamaton", "Valio rahka"]);
  });
});
