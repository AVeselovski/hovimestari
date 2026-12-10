import { deferred } from "@/__tests__/helpers/queryClient";
import { detailOf, fineliFood, offFood, refusal } from "@/components/foods/__tests__/support";
import { getOwnFoods, getScannedFoods, searchFoodsSplit } from "@/lib/api/foods";
import type { FoodList, FoodSummary } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { fillOwnFood, headings, ownForm, panel, searchField, setUpFoodsPage, typeSearch } from "./libraryFoodsSetup";
import { pinClock, renderRecipes, rowNames, serveCatalogue, serveFoods } from "./recipesHarness";

// The Library's Foods segment: My foods and Recently scanned at rest, which
// wait for each other, and the search's two sections, My foods and Other
// matches, in every state of the design's table, with Clear search only
// when nothing matches. Run against the real page and the food store of
// recipesHarness.tsx. The food view is FoodViewSheet.test.tsx's.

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
});
afterEach(() => clock.mockRestore());

const OWN = "recipes-foods";
const SCANNED = "recipes-scanned";
const button = (name: string) => screen.queryByRole("button", { name });
const summary = (food: { id: string }): FoodSummary => ({ ...food }) as FoodSummary;

describe("The Foods segment at rest", () => {
  it("lists My foods by name, then Recently scanned newest first, at most five, after their glyphs", async () => {
    renderRecipes();
    await waitFor(() => expect(rowNames("My foods", OWN)).toEqual(["Rahka pancake", "Rye bread"]));
    expect(rowNames("Recently scanned", SCANNED)).toEqual(["Protein bar", "Valio rahka"]);
    expect(headings()).toEqual(["My foods", "Recently scanned"]);
    expect(getScannedFoods).toHaveBeenCalledWith(5, expect.anything());
    expect(panel().querySelector('h2 [data-kind-label="ownFood"]')).not.toBeNull();
    expect(panel().querySelector('h2 [data-kind-label="offFood"]')).not.toBeNull();
  });

  it.each([
    ["Recently scanned", () => jest.mocked(getScannedFoods)],
    ["My foods", () => jest.mocked(getOwnFoods)],
  ])("paints no row of either list until both have answered, with %s answering last", async (_late, read) => {
    const answer = read().getMockImplementation()!;
    const gate = deferred<void>();
    read().mockImplementationOnce(async (...args: Parameters<typeof answer>) => {
      await gate.promise;
      return (answer as (...a: typeof args) => Promise<FoodList>)(...args);
    });
    renderRecipes();
    // The list that answers first has answered, and still shows no row.
    await waitFor(() => expect(getScannedFoods).toHaveBeenCalled());
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(panel().querySelectorAll("[data-food-row]")).toHaveLength(0);
    expect(headings()).toEqual(["My foods", "Recently scanned"]);
    await act(async () => gate.resolve());
    await waitFor(() => expect(rowNames("My foods", OWN)).toHaveLength(2));
    expect(rowNames("Recently scanned", SCANNED)).toHaveLength(2);
  });

  it("says Recently scanned cannot be read in its own line, and still lists My foods", async () => {
    jest.mocked(getScannedFoods).mockRejectedValue(refusal(500, "internal"));
    renderRecipes();
    expect(
      await screen.findByText("Your scanned products show here once Hovimestari can reach the server."),
    ).toBeInTheDocument();
    expect(rowNames("My foods", OWN)).toEqual(["Rahka pancake", "Rye bread"]);
  });

  it("says what goes in Recently scanned when nothing was scanned", async () => {
    serveCatalogue([]);
    renderRecipes();
    expect(await screen.findByText("Products you scan appear here.")).toBeInTheDocument();
  });
});

/** Types `text` and waits for the search's answer to show. */
async function search(text: string): Promise<void> {
  typeSearch(text);
  await waitFor(() => expect(searchFoodsSplit).toHaveBeenCalledWith(text, expect.anything()));
  await waitFor(() => expect(headings()).toEqual(["My foods", "Other matches"]));
}

/** What every searching state holds to: two sections at most, none of the log sheet's lines, no Add. */
function expectNoExtras(): void {
  expect(headings().length).toBeLessThanOrEqual(2);
  expect(headings()).not.toContain("Recently scanned");
  expect(panel()).not.toHaveTextContent(/No exact match/);
  expect(panel()).not.toHaveTextContent(/as your own food/);
}

describe("The Foods segment's search", () => {
  it("lists your foods first, then the full matches and the near matches as one list, with no Clear search", async () => {
    const near = detailOf(fineliFood("Raejuusto"));
    jest.mocked(searchFoodsSplit).mockResolvedValue({
      own: [summary(serveFoods(["Rahka pancake"])[0])],
      foods: [summary(scannedQuark), summary(quark)],
      near: [summary(near)],
    });
    renderRecipes();
    await search("rahka");
    expect(rowNames("My foods", "results-own")).toEqual(["Rahka pancake"]);
    // The near food after the full ones, in the server's order, with nothing between them.
    expect(rowNames("Other matches", "results")).toEqual(["Valio rahka", "Rahka, maustamaton", "Raejuusto"]);
    expect(within(panel()).getAllByRole("list")).toHaveLength(2);
    expect(button("Clear search")).toBeNull();
    expectNoExtras();
    expect(screen.getByText("1 of your foods matches. 3 other matches.")).toBeInTheDocument();
  });

  it.each([
    ["only the rest matches", { own: false, rest: true }, ["No food matches.", null]],
    ["only your foods match", { own: true, rest: false }, [null, "No food matches."]],
  ] as const)("says No food matches. in the empty section when %s, with no Clear search", async (_n, match, lines) => {
    jest.mocked(searchFoodsSplit).mockResolvedValue({
      own: match.own ? [summary(serveFoods(["Rahka pancake"])[0])] : [],
      foods: match.rest ? [summary(quark)] : [],
      near: [],
    });
    renderRecipes();
    await search("rahka");
    const [ownLine, restLine] = lines;
    const sections = panel().querySelectorAll("section");
    expect(sections).toHaveLength(2);
    if (ownLine) expect(sections[0]).toHaveTextContent(`My foods${ownLine}`);
    else expect(rowNames("My foods", "results-own")).toEqual(["Rahka pancake"]);
    if (restLine) expect(sections[1]).toHaveTextContent(`Other matches${restLine}`);
    else expect(rowNames("Other matches", "results")).toEqual(["Rahka, maustamaton"]);
    expect(button("Clear search")).toBeNull();
    expectNoExtras();
  });

  it("lists near matches alone under Other matches when no food holds every word", async () => {
    jest.mocked(searchFoodsSplit).mockResolvedValue({ own: [], foods: [], near: [summary(oat)] });
    renderRecipes();
    await search("kaura muro");
    expect(rowNames("Other matches", "results")).toEqual(["Kaurahiutale"]);
    expect(button("Clear search")).toBeNull();
    expect(screen.getByText("None of your foods matches. 1 other match.")).toBeInTheDocument();
  });

  it("says No food matches. in both sections when nothing matches, and Clear search brings the rest lists back", async () => {
    jest.mocked(searchFoodsSplit).mockResolvedValue({ own: [], foods: [], near: [] });
    renderRecipes();
    await waitFor(() => expect(rowNames("My foods", OWN)).toHaveLength(2));
    await search("xyzzy");
    expect(screen.getAllByText("No food matches.")).toHaveLength(2);
    expectNoExtras();
    const clear = button("Clear search")!;
    // Centred under both sections, after them.
    const frame = clear.closest("[data-list-empty]")!;
    expect(frame.classList.contains("justify-center")).toBe(true);
    expect(panel().querySelectorAll("section")[1].compareDocumentPosition(frame)).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING,
    );
    fireEvent.click(clear);
    expect(searchField().value).toBe("");
    expect(searchField()).toHaveFocus();
    await waitFor(() => expect(headings()).toEqual(["My foods", "Recently scanned"]));
    expect(rowNames("My foods", OWN)).toHaveLength(2);
  });

  it("says once that search needs a connection, in place of both sections, while offline", async () => {
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      renderRecipes();
      act(() => void window.dispatchEvent(new Event("offline")));
      typeSearch("rahka");
      expect(await screen.findByText("Search needs a connection.")).toBeInTheDocument();
      expect(headings()).toEqual([]);
      expect(button("Clear search")).toBeNull();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });

  it("says a failed search did not work, with Try again, in place of both sections", async () => {
    jest.mocked(searchFoodsSplit).mockRejectedValueOnce(refusal(500, "internal"));
    renderRecipes();
    typeSearch("rahka");
    expect(await screen.findByText("Search did not work.")).toBeInTheDocument();
    expect(headings()).toEqual([]);
    fireEvent.click(button("Try again")!);
    await waitFor(() => expect(headings()).toEqual(["My foods", "Other matches"]));
  });

  it("keeps the search's sections and rows while the next answer loads", async () => {
    renderRecipes();
    await search("rahka");
    const first = panel().querySelector("section")!;
    const gate = deferred<void>();
    const answer = jest.mocked(searchFoodsSplit).getMockImplementation()!;
    jest.mocked(searchFoodsSplit).mockImplementationOnce(async (q, req) => {
      await gate.promise;
      return answer(q, req);
    });
    typeSearch("rahka m");
    await waitFor(() => expect(searchFoodsSplit).toHaveBeenCalledWith("rahka m", expect.anything()));
    expect(panel().querySelector("section")).toBe(first);
    expect(rowNames("My foods", "results-own")).toEqual(["Rahka pancake"]);
    await act(async () => gate.resolve());
    await waitFor(() => expect(rowNames("Other matches", "results")).toEqual(["Rahka, maustamaton"]));
    expect(panel().querySelector("section")).toBe(first);
  });
});

describe("New food from the Foods segment", () => {
  it("closes the form on save and puts focus on the new food's row in My foods, with no view", async () => {
    renderRecipes();
    await waitFor(() => expect(rowNames("My foods", OWN)).toHaveLength(2));
    fireEvent.click(document.querySelector<HTMLElement>("[data-recipes-action]")!);
    await screen.findByRole("dialog", { name: "New food" });
    fillOwnFood("Barley porridge");
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(rowNames("My foods", OWN)).toEqual(["Barley porridge", "Rahka pancake", "Rye bread"]));
    const row = document.querySelector<HTMLElement>(`[data-list="${OWN}"] li:first-child [data-food-row]`)!;
    await waitFor(() => expect(row).toHaveFocus());
    expect(document.querySelectorAll('[role="dialog"][data-open]')).toHaveLength(0);
  });

  /** Holds every read of Recently scanned until the gate opens, so the rest lists draw no row before it. */
  function holdScanned(): { resolve: (value: void) => void } {
    const answer = jest.mocked(getScannedFoods).getMockImplementation()!;
    const gate = deferred<void>();
    jest.mocked(getScannedFoods).mockImplementation(async (...args: Parameters<typeof answer>) => {
      await gate.promise;
      return answer(...args);
    });
    return gate;
  }

  /** Saves a new food from New food while the rest lists wait, so its row is not drawn yet. */
  async function saveWhileListsWait(name: string): Promise<void> {
    renderRecipes();
    await waitFor(() => expect(getOwnFoods).toHaveBeenCalled());
    fireEvent.click(document.querySelector<HTMLElement>("[data-recipes-action]")!);
    await screen.findByRole("dialog", { name: "New food" });
    fillOwnFood(name);
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "New food" })).toBeNull());
    expect(panel().querySelectorAll("[data-food-row]")).toHaveLength(0);
  }

  it("puts focus on the new food's row when the lists it waits for draw it", async () => {
    const gate = holdScanned();
    await saveWhileListsWait("Barley porridge");
    await act(async () => gate.resolve());
    await waitFor(() => expect(rowNames("My foods", OWN)).toContain("Barley porridge"));
    const row = document.querySelector<HTMLElement>(`[data-list="${OWN}"] li:first-child [data-food-row]`)!;
    await waitFor(() => expect(row).toHaveFocus());
  });

  it("leaves focus in the search field when the person typed there before the new food's row was drawn", async () => {
    const gate = holdScanned();
    const user = userEvent.setup();
    await saveWhileListsWait("Barley porridge");
    // Within the wait: the person searches, the lists answer, and the person clears the search.
    await user.type(searchField(), "rye");
    await waitFor(() => expect(searchFoodsSplit).toHaveBeenCalledWith("rye", expect.anything()));
    await waitFor(() => expect(headings()).toEqual(["My foods", "Other matches"]));
    await act(async () => gate.resolve());
    await user.clear(searchField());
    await waitFor(() => expect(rowNames("My foods", OWN)).toContain("Barley porridge"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(searchField()).toHaveFocus();
  });

  it("leaves focus where it was moved without a press or a key before the new food's row was drawn", async () => {
    const gate = holdScanned();
    await saveWhileListsWait("Barley porridge");
    // Assistive technology or code moves focus: no pointerdown and no keydown reach the page.
    act(() => searchField().focus());
    await act(async () => gate.resolve());
    await waitFor(() => expect(rowNames("My foods", OWN)).toContain("Barley porridge"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(searchField()).toHaveFocus();
  });

  it("leaves focus alone after a click that came with no press, before the new food's row was drawn", async () => {
    const gate = holdScanned();
    await saveWhileListsWait("Barley porridge");
    const before = document.activeElement;
    // A click alone, as some assistive technology sends it.
    fireEvent.click(panel());
    await act(async () => gate.resolve());
    await waitFor(() => expect(rowNames("My foods", OWN)).toContain("Barley porridge"));
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(document.activeElement).toBe(before);
    expect(document.activeElement?.hasAttribute("data-food-row")).toBe(false);
  });

  it("puts focus on the search field when a search shows", async () => {
    renderRecipes();
    await search("pancake");
    fireEvent.click(document.querySelector<HTMLElement>("[data-recipes-action]")!);
    await screen.findByRole("dialog", { name: "New food" });
    fillOwnFood("Pancake mix");
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(searchField()).toHaveFocus());
  });
});
