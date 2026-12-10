import { deferred } from "@/__tests__/helpers/queryClient";
import { detailOf, fineliFood, listsInPlace, offFood } from "@/components/foods/__tests__/support";
import { getFavouriteFoods, searchFoodsSplit, setFavourite } from "@/lib/api/foods";
import type { FavouriteFoodList, FoodDetail, FoodSearchResult, FoodSummary } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { headings, panel, searchField, setUpFoodsPage, typeSearch } from "./libraryFoodsSetup";
import {
  catalogueStore,
  foodStore,
  pinClock,
  renderRecipes,
  rowNames,
  serveCatalogue,
  serveFoods,
} from "./recipesHarness";

// ---------------------------------------------------------------------------
// The Favourites chip on the Library's Foods segment. Foods has the chip row
// with Favourites alone and no Filter. At rest with the chip on, one list,
// Favourites, takes the place of My foods and Recently scanned: every
// favourite food of any source, newest first, from GET /foods/favourites. A
// search with the chip on asks for favourites only, and asks it only then.
// A star pressed off in the Favourites list keeps its row, star empty, after
// the favourites are read again without it. The server here keeps one set of
// favourites over the food stores of recipesHarness.tsx.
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

const FAVOURITES = "recipes-favourites";
const OWN_RESULTS = "results-own";
const OTHER_RESULTS = "results";

let clock: jest.SpyInstance;
/** The favourite foods' ids on the fake server, newest favourite first. */
let favouriteIds: string[];
const quark = detailOf(fineliFood("Rahka, maustamaton"));
const oat = detailOf(fineliFood("Kaurahiutale"));
const scannedBar = offFood("Protein bar", "6408430000265");

const stored = (id: string): FoodDetail | undefined => foodStore.get(id) ?? catalogueStore.get(id);
const summaryOf = ({ barcode: _b, fineli: _f, portions: _p, lastAmount: _l, ...s }: FoodDetail): FoodSummary => s;

/** Marks or clears a favourite on the server, as PUT and DELETE /foods/:id/favourite do. */
function mark(id: string, favourite: boolean): void {
  const food = stored(id)!;
  const next = { ...food, isFavourite: favourite };
  (foodStore.has(id) ? foodStore : catalogueStore).set(id, next);
  favouriteIds = favouriteIds.filter((x) => x !== id);
  if (favourite) favouriteIds.unshift(id);
}

beforeEach(() => {
  clock = pinClock();
  const own = serveFoods(["Rye bread", "Rahka pancake"]);
  serveCatalogue([quark, oat], [scannedBar]);
  setUpFoodsPage();
  favouriteIds = [];
  // Newest favourite first: the oat flakes, then the scanned bar, then the own pancake.
  for (const id of [own.find((f) => f.name === "Rahka pancake")!.id, scannedBar.id, oat.id]) mark(id, true);
  jest.mocked(getFavouriteFoods).mockImplementation(async (): Promise<FavouriteFoodList> => ({
    foods: favouriteIds.map((id) => ({ ...summaryOf(stored(id)!), lastAmount: null })),
  }));
  jest.mocked(setFavourite).mockImplementation(async (id, favourite) => mark(id, favourite));
  // The search keeps favourites only when asked, as GET /foods/search?favourites=true does.
  const split = jest.mocked(searchFoodsSplit).getMockImplementation()!;
  jest.mocked(searchFoodsSplit).mockImplementation(async (q, req) => {
    const answer = await split(q, req);
    if (req?.favourites !== true) return answer;
    const fav = (food: FoodSummary): boolean => stored(food.id)?.isFavourite === true;
    return { own: answer.own.filter(fav), foods: answer.foods.filter(fav), near: answer.near.filter(fav) };
  });
});
afterEach(() => clock.mockRestore());

const chipRow = (): HTMLElement => screen.getByRole("group", { name: "Show only" });
const favouritesChip = (): HTMLElement => within(chipRow()).getByRole("button", { name: "Favourites" });
const button = (name: string): HTMLElement | null => screen.queryByRole("button", { name });
const rows = (list: string): HTMLElement[] => [...document.querySelectorAll<HTMLElement>(`[data-list="${list}"] > li`)];
const starOf = (li: HTMLElement): string | null => li.querySelector("[data-row-star]")!.getAttribute("aria-pressed");
const nameOf = (li: HTMLElement): string =>
  (li.querySelector("[data-row-star]")!.getAttribute("aria-label") ?? "").replace(/^Favourite, /, "");
/** The second argument of every split search sent, in order. */
const searchesSent = () => jest.mocked(searchFoodsSplit).mock.calls.map(([q, req]) => ({ q, req }));

async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function favouritesAtRest(): Promise<void> {
  renderRecipes();
  await waitFor(() => expect(rowNames("My foods", "recipes-foods")).toHaveLength(2));
  fireEvent.click(favouritesChip());
  await waitFor(() => expect(rows(FAVOURITES)).toHaveLength(3));
  await listsInPlace();
}

describe("The Favourites chip on Foods", () => {
  it("draws the chip row with Favourites alone from the first frame, and no Filter", () => {
    jest.mocked(getFavouriteFoods).mockReturnValue(new Promise(() => {}));
    renderRecipes();
    expect(
      within(chipRow())
        .getAllByRole("button")
        .map((b) => b.textContent),
    ).toEqual(["Favourites"]);
    expect(favouritesChip()).toHaveAttribute("aria-pressed", "false");
    expect(document.querySelector("[data-list-filter]")).toBeNull();
    // The chip row sits before the lists, in the same place as on the other segments.
    expect(chipRow().compareDocumentPosition(searchField())).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("lists every favourite food of any source at rest, newest first, in place of My foods and Recently scanned", async () => {
    await favouritesAtRest();
    expect(headings()).toEqual(["Favourites"]);
    expect(rowNames("Favourites", FAVOURITES)).toEqual(["Kaurahiutale", "Protein bar", "Rahka pancake"]);
    expect(rows(FAVOURITES).map(starOf)).toEqual(["true", "true", "true"]);
    expect(favouritesChip()).toHaveAttribute("aria-pressed", "true");
    // Let go, the two rest lists come back.
    fireEvent.click(favouritesChip());
    await waitFor(() => expect(headings()).toEqual(["My foods", "Recently scanned"]));
  });

  it("says where favourites come from when there are none, with no way out to press", async () => {
    favouriteIds = [];
    renderRecipes();
    await waitFor(() => expect(rowNames("My foods", "recipes-foods")).toHaveLength(2));
    fireEvent.click(favouritesChip());
    expect(await screen.findByText("Foods you mark as favourites appear here.")).toBeInTheDocument();
    expect(button("Clear search")).toBeNull();
    expect(button("Clear search and filters")).toBeNull();
  });

  it("keeps a row whose star was pressed off in its place, star empty, after the favourites are read again without it", async () => {
    await favouritesAtRest();
    const before = rows(FAVOURITES);
    const reads = jest.mocked(getFavouriteFoods).mock.calls.length;
    fireEvent.click(within(before[1]).getByRole("button", { name: "Favourite, Protein bar" }));
    await waitFor(() => expect(setFavourite).toHaveBeenCalledWith(scannedBar.id, false));
    // The read after the mark lands, and the server no longer lists the bar.
    await waitFor(() => expect(jest.mocked(getFavouriteFoods).mock.calls.length).toBeGreaterThan(reads));
    await settle();
    expect(favouriteIds).not.toContain(scannedBar.id);
    const after = rows(FAVOURITES);
    expect(after).toEqual(before);
    expect(after.map(nameOf)).toEqual(["Kaurahiutale", "Protein bar", "Rahka pancake"]);
    expect(after.map(starOf)).toEqual(["true", "false", "true"]);
    // Letting go of the chip lets go of the row.
    fireEvent.click(favouritesChip());
    await waitFor(() => expect(headings()).toEqual(["My foods", "Recently scanned"]));
    fireEvent.click(favouritesChip());
    await waitFor(() => expect(rows(FAVOURITES).map(nameOf)).toEqual(["Kaurahiutale", "Rahka pancake"]));
  });

  it("asks the search for favourites only while the chip is on, and never sends favourites as false", async () => {
    renderRecipes();
    await waitFor(() => expect(rowNames("My foods", "recipes-foods")).toHaveLength(2));
    typeSearch("rahka");
    await waitFor(() => expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Rahka, maustamaton"]));
    expect(rowNames("My foods", OWN_RESULTS)).toEqual(["Rahka pancake"]);
    fireEvent.click(favouritesChip());
    // The own pancake is a favourite, the Fineli quark is not.
    await waitFor(() => expect(screen.getByText("No food matches.")).toBeInTheDocument());
    expect(rowNames("My foods", OWN_RESULTS)).toEqual(["Rahka pancake"]);
    fireEvent.click(favouritesChip());
    await waitFor(() => expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Rahka, maustamaton"]));
    const sent = searchesSent();
    expect(sent.map(({ q, req }) => [q, req?.favourites])).toEqual([
      ["rahka", undefined],
      ["rahka", true],
    ]);
    // The search without the chip is the cached one: it is not asked again, and nothing ever says false.
    for (const { req } of sent) expect(req?.favourites).not.toBe(false);
  });

  it("offers Clear search and filters, centred, when a search with Favourites finds none, and it lets go of both", async () => {
    await favouritesAtRest();
    typeSearch("kaura");
    // Kaurahiutale is a favourite, so first a match.
    await waitFor(() => expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Kaurahiutale"]));
    typeSearch("zzz");
    await waitFor(() => expect(screen.getAllByText("No food matches.")).toHaveLength(2));
    expect(button("Clear search")).toBeNull();
    const clear = button("Clear search and filters")!;
    const frame = clear.closest("[data-list-empty]")!;
    expect(frame.classList.contains("justify-center")).toBe(true);
    const sections = panel().querySelectorAll("section");
    expect(sections[sections.length - 1].compareDocumentPosition(frame)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(clear);
    expect(searchField().value).toBe("");
    expect(searchField()).toHaveFocus();
    expect(favouritesChip()).toHaveAttribute("aria-pressed", "false");
    await waitFor(() => expect(headings()).toEqual(["My foods", "Recently scanned"]));
  });

  it("keeps a search's rows in place when a star is pressed off with Favourites on, until the chip changes", async () => {
    await favouritesAtRest();
    typeSearch("rahka");
    await waitFor(() => expect(rowNames("My foods", OWN_RESULTS)).toEqual(["Rahka pancake"]));
    const before = rows(OWN_RESULTS);
    const read = deferred<void>();
    jest.mocked(setFavourite).mockImplementationOnce(async (id, favourite) => {
      await read.promise;
      mark(id, favourite);
    });
    fireEvent.click(within(before[0]).getByRole("button", { name: "Favourite, Rahka pancake" }));
    await act(async () => read.resolve());
    await settle();
    // Read again with the chip on, the server answers nothing, and the pressed row stays.
    expect(rows(OWN_RESULTS)).toEqual(before);
    expect(rows(OWN_RESULTS).map(starOf)).toEqual(["false"]);
    // The chip let go of: the rows of every food show again.
    fireEvent.click(favouritesChip());
    await waitFor(() => expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Rahka, maustamaton"]));
  });

  it("never draws a food unmarked meanwhile from the kept favourites search while it is read again", async () => {
    await favouritesAtRest();
    typeSearch("rahka");
    await waitFor(() => expect(rowNames("My foods", OWN_RESULTS)).toEqual(["Rahka pancake"]));
    // The chip let go of, the star pressed off on the search of every food.
    fireEvent.click(favouritesChip());
    await waitFor(() => expect(rowNames("Other matches", OTHER_RESULTS)).toEqual(["Rahka, maustamaton"]));
    const own = rows(OWN_RESULTS).find((li) => nameOf(li) === "Rahka pancake")!;
    fireEvent.click(within(own).getByRole("button", { name: "Favourite, Rahka pancake" }));
    await waitFor(() => expect(setFavourite).toHaveBeenLastCalledWith(expect.any(String), false));
    await settle();
    // The chip pressed again: its search is read again, held here, so only what the cache kept can show meanwhile.
    const held = deferred<FoodSearchResult>();
    jest.mocked(searchFoodsSplit).mockImplementationOnce(() => held.promise as never);
    fireEvent.click(favouritesChip());
    expect(rows(OWN_RESULTS).map(nameOf)).not.toContain("Rahka pancake");
    await act(async () => held.resolve({ own: [], foods: [], near: [] }));
    await settle();
    expect(rows(OWN_RESULTS).map(nameOf)).not.toContain("Rahka pancake");
  });
});
