import { fakeAuth } from "@/__tests__/helpers/auth";
import { deferred } from "@/__tests__/helpers/queryClient";
import { confirmArmed } from "@/__tests__/sheet";
import { useAuth } from "@/contexts/AuthContext";
import { getSavedMeals, setSavedMealFavourite } from "@/lib/api/savedMeals";
import { queryKeys } from "@/lib/queryKeys";
import { filterMeals, sortMeals, type SavedMeal } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FakeRecipes, serveRecipes } from "./recipeServer";
import { pinClock, renderRecipes, savedMeal, serveFoods, serveMeals } from "./recipesHarness";

// ---------------------------------------------------------------------------
// The chips and the filter on the Library's Meals segment. Favourites, then
// one chip per source the active meals name, one source at a time, and
// Filter with its sheet: the order and the bounds per meal. The list is
// filtered and sorted on the device by the shared `filterMeals` and
// `sortMeals`, spied on here so the filter they are given can be read: a
// chip that is off is never in it as false or null. A star pressed off with
// Favourites on keeps its row until the chips, the filter or the search
// change, and a meal deleted, archived or found gone lets its row go.
// ---------------------------------------------------------------------------

jest.mock("@hovimestari/types", () => {
  const actual = jest.requireActual<typeof import("@hovimestari/types")>("@hovimestari/types");
  return { ...actual, filterMeals: jest.fn(actual.filterMeals), sortMeals: jest.fn(actual.sortMeals) };
});
jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn(),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  setSavedMealFavourite: jest.fn(),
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
const mockSearch = { params: new URLSearchParams("show=meals") };
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => mockSearch.params,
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

const figures = (energyKcal: number, proteinG: number) => ({ energyKcal, proteinG, carbsG: 50, fatG: 20 });

let clock: jest.SpyInstance;
let server: ReturnType<typeof serveMeals>;

beforeEach(() => {
  mockSearch.params = new URLSearchParams("show=meals");
  serveRecipes(new FakeRecipes());
  clock = pinClock();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  serveFoods([]);
  server = serveMeals([
    savedMeal("Chicken bowl", "Wolt", { favourite: true, figures: figures(640, 42) }),
    savedMeal("Salmon soup", "Foodora", { figures: figures(420, 31.2) }),
    savedMeal("Burger", "Wolt", { figures: figures(980, 38) }),
    savedMeal("Shake", null, { favourite: true, figures: figures(700, 45.5) }),
    savedMeal("Old stew", "Kotipizza", { archived: true }),
  ]);
  jest.mocked(filterMeals).mockClear();
  jest.mocked(sortMeals).mockClear();
});
afterEach(() => clock.mockRestore());

const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-list="recipes-meals"] > li')];
const nameOf = (li: HTMLElement): string =>
  (li.querySelector("[data-row-star]")!.getAttribute("aria-label") ?? "").replace(/^Favourite, /, "");
const names = (): string[] => rows().map(nameOf);
const starOf = (li: HTMLElement): string | null => li.querySelector("[data-row-star]")!.getAttribute("aria-pressed");
const chipRow = (): HTMLElement => screen.getByRole("group", { name: "Show only" });
const chipNames = (): string[] =>
  within(chipRow())
    .getAllByRole("button")
    .map((b) => b.textContent ?? "");
const chip = (name: string): HTMLElement => within(chipRow()).getByRole("button", { name });
const filterButton = (): HTMLElement => document.querySelector<HTMLElement>("[data-list-filter]")!;
const searchField = (): HTMLInputElement => screen.getByLabelText("Search my meals") as HTMLInputElement;
const button = (name: string): HTMLElement | null => screen.queryByRole("button", { name });
/** What the shared filter and sort give for the server's active meals: the list the screen must show. */
const expected = (filter: Parameters<typeof filterMeals>[1], sort: Parameters<typeof sortMeals>[1]) => {
  const actual = jest.requireActual<typeof import("@hovimestari/types")>("@hovimestari/types");
  return actual.sortMeals(actual.filterMeals(server.mealList(false).meals, filter), sort).map((m) => m.name);
};
/** What a screen reader hears of the meals' count. */
const spoken = (): string =>
  screen.getByRole("heading", { name: "My meals" }).closest("section")!.querySelector('[aria-live="polite"]')!
    .textContent ?? "";
const idOf = (name: string): string => [...server.meals.values()].find((m) => m.name === name)!.id;

async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function renderLoaded(): Promise<ReturnType<typeof renderRecipes>> {
  const view = renderRecipes();
  await waitFor(() => expect(rows()).toHaveLength(4));
  return view;
}

async function openSheet(): Promise<HTMLElement> {
  fireEvent.click(filterButton());
  return screen.findByRole("dialog", { name: "Filter meals" });
}

async function openMeal(name: string): Promise<HTMLElement> {
  fireEvent.click(
    rows()
      .find((li) => nameOf(li) === name)!
      .querySelector("[data-row-main]")!,
  );
  return screen.findByRole("dialog", { name: "Edit meal" });
}

describe("The chip row on Meals", () => {
  it("is drawn with Favourites from the first frame, and the sources join it without moving the list", async () => {
    const read = deferred<{ meals: SavedMeal[] }>();
    jest.mocked(getSavedMeals).mockImplementationOnce(() => read.promise);
    renderRecipes();
    const row = chipRow();
    const heading = screen.getByRole("heading", { name: "My meals" });
    expect(chipNames()).toEqual(["Favourites"]);
    // The chip row comes before the list, under the search row.
    expect(row.compareDocumentPosition(heading)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    await act(async () => read.resolve(server.mealList(false)));
    await waitFor(() => expect(rows()).toHaveLength(4));
    expect(chipRow()).toBe(row);
    expect(screen.getByRole("heading", { name: "My meals" })).toBe(heading);
    // Each source the active meals name, once, in Finnish order. An archived meal's source is not one.
    expect(chipNames()).toEqual(["Favourites", "Foodora", "Wolt"]);
  });

  it("narrows to one source at a time: a second source lets go of the first, and the same chip again of both", async () => {
    await renderLoaded();
    fireEvent.click(chip("Wolt"));
    expect(names()).toEqual(["Burger", "Chicken bowl"]);
    expect(chip("Wolt")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(chip("Foodora"));
    expect(names()).toEqual(["Salmon soup"]);
    expect(chip("Wolt")).toHaveAttribute("aria-pressed", "false");
    expect(chip("Foodora")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(chip("Foodora"));
    expect(names()).toEqual(["Burger", "Chicken bowl", "Salmon soup", "Shake"]);
  });

  it("keeps a chosen source as a chip, in its place, once no meal names it, and says no meal matches", async () => {
    const { client } = await renderLoaded();
    fireEvent.click(chip("Foodora"));
    server.meals.delete(idOf("Salmon soup"));
    await act(async () => void (await client.invalidateQueries({ queryKey: queryKeys.savedMealList(false) })));
    await waitFor(() => expect(screen.getByText("No meal matches.")).toBeInTheDocument());
    expect(chipNames()).toEqual(["Favourites", "Foodora", "Wolt"]);
    expect(chip("Foodora")).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(chip("Foodora"));
    // Let go of, the source no meal names leaves the row.
    expect(chipNames()).toEqual(["Favourites", "Wolt"]);
  });

  it("narrows to the favourites with Favourites, together with a source", async () => {
    await renderLoaded();
    fireEvent.click(chip("Favourites"));
    expect(names()).toEqual(["Chicken bowl", "Shake"]);
    fireEvent.click(chip("Wolt"));
    expect(names()).toEqual(["Chicken bowl"]);
  });

  it("gives the shared filter a chip that is off as left out, never as false or null", async () => {
    await renderLoaded();
    const last = () => jest.mocked(filterMeals).mock.calls.at(-1)![1];
    expect(last().favourites).toBeUndefined();
    expect(last().source).toBeUndefined();
    expect(Object.values(last())).not.toContain(false);
    expect(Object.values(last())).not.toContain(null);
    fireEvent.click(chip("Favourites"));
    fireEvent.click(chip("Wolt"));
    expect(last()).toMatchObject({ favourites: true, source: "Wolt" });
    fireEvent.click(chip("Favourites"));
    fireEvent.click(chip("Wolt"));
    expect(last().favourites).toBeUndefined();
    expect(last().source).toBeUndefined();
    expect(Object.values(last())).not.toContain(false);
    expect(jest.mocked(sortMeals).mock.calls.at(-1)![1]).toBe("name");
  });
});

describe("Filter on Meals", () => {
  it("opens the meals' sheet: their sorts, bounds per meal and Show meals", async () => {
    await renderLoaded();
    expect(filterButton()).toHaveAccessibleName("Filter");
    const sheet = await openSheet();
    const select = within(sheet).getByLabelText("Sort by") as HTMLSelectElement;
    expect([...select.options].map((o) => o.textContent)).toEqual([
      "Name",
      "Most protein per meal",
      "Fewest calories per meal",
    ]);
    expect(within(sheet).getByRole("group", { name: "Per meal" })).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Show meals" })).toBeInTheDocument();
  });

  it("orders and bounds the meals per meal through the shared sort and filter, and counts what is in force", async () => {
    await renderLoaded();
    let sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Sort by"), { target: { value: "protein" } });
    fireEvent.change(within(sheet).getByLabelText("Protein at least", { selector: "input" }), {
      target: { value: "38" },
    });
    // Nothing moves until Show meals.
    expect(names()).toEqual(["Burger", "Chicken bowl", "Salmon soup", "Shake"]);
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(names()).toEqual(expected({ minProteinG: 38 }, "protein")));
    // Most protein per meal first: 45.5, 42, 38.
    expect(names()).toEqual(["Shake", "Chicken bowl", "Burger"]);
    expect(filterButton()).toHaveAccessibleName("Filter, 2 on");
    expect(jest.mocked(sortMeals).mock.calls.at(-1)![1]).toBe("protein");
    expect(jest.mocked(filterMeals).mock.calls.at(-1)![1]).toMatchObject({ minProteinG: 38 });
    sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Sort by"), { target: { value: "energy" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(names()).toEqual(expected({ minProteinG: 38 }, "energy")));
    // Fewest calories per meal first: 640, 700, 980, which differs from the protein order.
    expect(names()).toEqual(["Chicken bowl", "Shake", "Burger"]);
    expect(filterButton()).toHaveAccessibleName("Filter, 2 on");
  });

  it("says the count while a chip or a bound narrows the list, and not for an order alone, as on Recipes", async () => {
    await renderLoaded();
    expect(spoken()).toBe("");
    let sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Sort by"), { target: { value: "energy" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(names()).toEqual(expected({}, "energy")));
    // An order takes no meal out, so there is no count to say.
    expect(spoken()).toBe("");
    sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Protein at least", { selector: "input" }), {
      target: { value: "40" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(spoken()).toBe("2 meals"));
    fireEvent.click(chip("Wolt"));
    expect(spoken()).toBe("1 meal");
  });

  it("lets go of the meals' order and bounds when another segment is chosen", async () => {
    await renderLoaded();
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Protein at least", { selector: "input" }), {
      target: { value: "40" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    fireEvent.click(chip("Wolt"));
    await waitFor(() => expect(names()).toEqual(["Chicken bowl"]));
    fireEvent.click(screen.getByRole("tab", { name: "Foods" }));
    fireEvent.click(screen.getByRole("tab", { name: "Meals" }));
    await waitFor(() => expect(names()).toHaveLength(4));
    expect(filterButton()).toHaveAccessibleName("Filter");
    expect(chip("Wolt")).toHaveAttribute("aria-pressed", "false");
  });
});

describe("Nothing matches on Meals", () => {
  it("says so, with Clear search centred under the line while only text is in force", async () => {
    await renderLoaded();
    fireEvent.change(searchField(), { target: { value: "pizza" } });
    const line = screen.getByText("No meal matches.");
    const clear = button("Clear search")!;
    expect(button("Clear search and filters")).toBeNull();
    const frame = clear.closest("[data-list-empty]")!;
    expect(frame.classList.contains("justify-center")).toBe(true);
    // Right after the line, before Archived meals.
    expect(line.nextElementSibling).toBe(frame);
    expect(frame.compareDocumentPosition(button("Archived meals")!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    fireEvent.click(clear);
    expect(searchField().value).toBe("");
    expect(searchField()).toHaveFocus();
    expect(names()).toHaveLength(4);
  });

  it("says Clear search and filters while a source chip alone is in force with the search", async () => {
    await renderLoaded();
    fireEvent.click(chip("Foodora"));
    fireEvent.change(searchField(), { target: { value: "bowl" } });
    expect(screen.getByText("No meal matches.")).toBeInTheDocument();
    expect(button("Clear search")).toBeNull();
    fireEvent.click(button("Clear search and filters")!);
    expect(chip("Foodora")).toHaveAttribute("aria-pressed", "false");
    expect(names()).toHaveLength(4);
  });

  it("says Clear search and filters while a chip or the filter is in force, and lets go of all of it", async () => {
    await renderLoaded();
    fireEvent.click(chip("Favourites"));
    fireEvent.click(chip("Foodora"));
    expect(screen.getByText("No meal matches.")).toBeInTheDocument();
    expect(button("Clear search")).toBeNull();
    fireEvent.click(button("Clear search and filters")!);
    expect(names()).toHaveLength(4);
    expect(chip("Favourites")).toHaveAttribute("aria-pressed", "false");
    expect(chip("Foodora")).toHaveAttribute("aria-pressed", "false");
    expect(searchField()).toHaveFocus();
    // The filter alone counts too.
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Calories at most", { selector: "input" }), {
      target: { value: "100" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(screen.getByText("No meal matches.")).toBeInTheDocument());
    fireEvent.click(button("Clear search and filters")!);
    expect(filterButton()).toHaveAccessibleName("Filter");
    expect(names()).toHaveLength(4);
  });
});

describe("A star pressed with Favourites on", () => {
  async function unstarBowl(): Promise<HTMLElement[]> {
    await renderLoaded();
    fireEvent.click(chip("Favourites"));
    const before = rows();
    expect(before.map(nameOf)).toEqual(["Chicken bowl", "Shake"]);
    fireEvent.click(within(before[0]).getByRole("button", { name: "Favourite, Chicken bowl" }));
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledWith(idOf("Chicken bowl"), false));
    await settle();
    return before;
  }

  it("keeps the row in its place, star empty, after the list is read again, until a chip or the search changes", async () => {
    const before = await unstarBowl();
    expect(server.meals.get(idOf("Chicken bowl"))!.favourite).toBe(false);
    expect(rows()).toEqual(before);
    expect(rows().map(starOf)).toEqual(["false", "true"]);
    fireEvent.change(searchField(), { target: { value: "s" } });
    expect(names()).toEqual(["Shake"]);
  });

  it("lets the row go when the order changes", async () => {
    await unstarBowl();
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Sort by"), { target: { value: "protein" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(names()).toEqual(["Shake"]));
  });

  it("lets the row go when a bound changes", async () => {
    await unstarBowl();
    const sheet = await openSheet();
    fireEvent.change(within(sheet).getByLabelText("Calories at most", { selector: "input" }), {
      target: { value: "2000" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Show meals" }));
    await waitFor(() => expect(names()).toEqual(["Shake"]));
  });

  it("lets the row go when the meal is deleted from its sheet", async () => {
    await unstarBowl();
    const sheet = await openMeal("Chicken bowl");
    fireEvent.click(within(sheet).getByRole("button", { name: "Delete" }));
    const confirm = await screen.findByRole("dialog", { name: "Delete Chicken bowl?" });
    await confirmArmed();
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(names()).toEqual(["Shake"]));
  });

  it("lets the row go when the meal is archived from its sheet", async () => {
    await unstarBowl();
    const sheet = await openMeal("Chicken bowl");
    fireEvent.click(within(sheet).getByRole("button", { name: "Archive meal" }));
    await waitFor(() => expect(within(sheet).getByRole("button", { name: "Restore meal" })).toBeInTheDocument());
    await settle();
    expect(names()).toEqual(["Shake"]);
  });

  it("lets the row go when the meal is found gone", async () => {
    await unstarBowl();
    const sheet = await openMeal("Chicken bowl");
    // Deleted on another device: the archive is refused, the sheet closes and a toast says so.
    server.meals.delete(idOf("Chicken bowl"));
    fireEvent.click(within(sheet).getByRole("button", { name: "Archive meal" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit meal" })).toBeNull());
    await waitFor(() => expect(names()).toEqual(["Shake"]));
  });
});

describe("A meal's description in the Library", () => {
  it("shows in no row and is found by no search, and is read in the edit form the row opens", async () => {
    server.meals.get(idOf("Chicken bowl"))!.description = "Zucchini\nand rice";
    await renderLoaded();
    expect(document.querySelector('[data-list="recipes-meals"]')).not.toHaveTextContent("Zucchini");
    const sheet = await openMeal("Chicken bowl");
    expect(within(sheet).getByLabelText("Description (optional)")).toHaveValue("Zucchini\nand rice");
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    fireEvent.change(searchField(), { target: { value: "zucchini" } });
    await waitFor(() => expect(names()).toEqual([]));
  });
});
