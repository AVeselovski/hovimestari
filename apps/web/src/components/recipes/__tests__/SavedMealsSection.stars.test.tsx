import { fakeAuth } from "@/__tests__/helpers/auth";
import { deferred } from "@/__tests__/helpers/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { getSavedMeals, setSavedMealFavourite } from "@/lib/api/savedMeals";
import { queryKeys } from "@/lib/queryKeys";
import type { SavedMeal } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import messages from "../../../../messages/en.json";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";
import { pinClock, renderRecipes, renderRecipesHolding, savedMeal, serveFoods, serveMeals } from "./recipesHarness";

// ---------------------------------------------------------------------------
// The star on each row of the Library's meals: a press marks or clears the
// favourite without opening the meal, and nothing moves. The list stays by
// name. A failed write turns the star back and a toast says why, a meal
// found gone leaves the list, a press known offline sends nothing and says
// so, and while writes wait the stars dim and send nothing. Each row is
// checked to be the very same element across the states, so a row dropped
// and drawn again in the same place fails too.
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
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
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
let server: ReturnType<typeof serveMeals>;
let meals: SavedMeal[];

beforeEach(() => {
  serveRecipes(new FakeRecipes());
  clock = pinClock();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  jest.mocked(setSavedMealFavourite).mockReset();
  serveFoods([]);
  meals = [
    savedMeal("Chicken bowl", "Wolt", { favourite: true }),
    savedMeal("Salmon soup", "Foodora"),
    savedMeal("Shake", null),
    savedMeal("Old stew", null, { archived: true, favourite: true }),
  ];
  // A meal from a server that does not send the mark yet: not a favourite.
  const older: Partial<SavedMeal> = savedMeal("Porridge", null);
  delete older.favourite;
  server = serveMeals([...meals, older as SavedMeal]);
});
afterEach(() => clock.mockRestore());

const idOf = (name: string): string => [...server.meals.values()].find((m) => m.name === name)!.id;
const rows = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[data-list="recipes-meals"] > li')];
const star = (name: string): HTMLElement => screen.getByRole("button", { name: `Favourite, ${name}` });
const names = (): string[] =>
  rows().map((li) =>
    (li.querySelector("[data-row-star]")!.getAttribute("aria-label") ?? "").replace(/^Favourite, /, ""),
  );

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

async function showMeals(): Promise<void> {
  fireEvent.click([...document.querySelectorAll<HTMLElement>('[role="tab"]')].find((t) => t.textContent === "Meals")!);
  await waitFor(() => expect(rows()).toHaveLength(4));
}

describe("the star on a Library meal row", () => {
  it("names each active row's meal and says whether it is a favourite, by name, and archived rows have none", async () => {
    renderRecipes();
    await showMeals();
    expect(names()).toEqual(["Chicken bowl", "Porridge", "Salmon soup", "Shake"]);
    expect(snapshot().stars).toEqual(["true", "false", "false", "false"]);
    expect(star("Chicken bowl")).toHaveAccessibleName("Favourite, Chicken bowl");
    // The row's button keeps the star's place, empty: the control says the favourite.
    const button = rows()[0].querySelector("[data-row-main]")!;
    expect(button.contains(star("Chicken bowl"))).toBe(false);
    expect(button.querySelector("[data-star-slot]")!.childElementCount).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Archived meals" }));
    await waitFor(() => expect(document.querySelector('[data-list="archived"] li')).not.toBeNull());
    expect(screen.queryByRole("button", { name: "Favourite, Old stew" })).toBeNull();
  });

  it("sends the mark without opening the meal, and a press on the row opens it without the star", async () => {
    renderRecipes();
    await showMeals();
    fireEvent.click(star("Salmon soup"));
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledWith(idOf("Salmon soup"), true));
    expect(screen.queryByRole("dialog", { name: "Edit meal" })).toBeNull();
    fireEvent.click(rows()[2].querySelector("[data-row-main]")!);
    await screen.findByRole("dialog", { name: "Edit meal" });
    expect(setSavedMealFavourite).toHaveBeenCalledTimes(1);
  });

  it("keeps every row the same element in the same order before, during and after a press, and the list by name", async () => {
    renderRecipes();
    await showMeals();
    const before = snapshot();
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(async (id, favourite) => {
      await write.promise;
      server.setMealFavourite(id, favourite);
    });
    fireEvent.click(star("Shake"));
    await waitFor(() => expect(star("Shake")).toHaveAttribute("aria-pressed", "true"));
    const during = snapshot();
    expect(during.els).toEqual(before.els);
    expect(during.names).toEqual(before.names);
    expect(during.stars).toEqual(["true", "false", "false", "true"]);
    const reads = jest.mocked(getSavedMeals).mock.calls.length;
    await act(async () => write.resolve());
    // The lists are read again once the mark has settled, and the read moves nothing.
    await waitFor(() => expect(jest.mocked(getSavedMeals).mock.calls.length).toBeGreaterThan(reads));
    await settle();
    const after = snapshot();
    expect(after.els).toEqual(before.els);
    expect(after.names).toEqual(before.names);
    expect(after.stars).toEqual(during.stars);
    expect(server.meals.get(idOf("Shake"))!.favourite).toBe(true);
  });

  it("keeps the star a press turned when a read already out lands with the old mark", async () => {
    const { client } = renderRecipes();
    await showMeals();
    // A read of the list leaves before the press, and answers what the server held then.
    const stale = deferred<{ meals: SavedMeal[] }>();
    jest.mocked(getSavedMeals).mockImplementationOnce(() => stale.promise);
    void client.invalidateQueries({ queryKey: queryKeys.savedMealList(false) });
    await waitFor(() => expect(client.isFetching({ queryKey: queryKeys.savedMealList(false) })).toBe(1));
    const before = server.mealList(false);
    // The write stays out, so no read after it lands while the old one does.
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(star("Shake"));
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledWith(idOf("Shake"), true));
    await act(async () => stale.resolve(before));
    await settle();
    expect(star("Shake")).toHaveAttribute("aria-pressed", "true");
  });

  it("sends on, then off, for two presses before the list draws again", async () => {
    renderRecipes();
    await showMeals();
    act(() => {
      star("Shake").click();
      star("Shake").click();
    });
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledTimes(2));
    expect(jest.mocked(setSavedMealFavourite).mock.calls).toEqual([
      [idOf("Shake"), true],
      [idOf("Shake"), false],
    ]);
    await settle();
    expect(star("Shake")).toHaveAttribute("aria-pressed", "false");
    expect(server.meals.get(idOf("Shake"))!.favourite).toBe(false);
  });

  it("puts the star back on a refused write, says why in a toast, and moves no row", async () => {
    renderRecipes();
    await showMeals();
    const before = snapshot();
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(star("Chicken bowl"));
    await waitFor(() => expect(star("Chicken bowl")).toHaveAttribute("aria-pressed", "false"));
    // The lists' reads after it stay out, so what shows is the rollback alone.
    jest.mocked(getSavedMeals).mockReturnValue(new Promise(() => {}));
    await act(async () => write.reject(refusedAt(500, "internal_error")));
    expect(await screen.findByText("Could not confirm. Check your connection and try again.")).toBeInTheDocument();
    await settle();
    const after = snapshot();
    expect(after.els).toEqual(before.els);
    expect(after.stars).toEqual(before.stars);
    expect(server.meals.get(idOf("Chicken bowl"))!.favourite).toBe(true);
  });

  it("takes the row of a meal found gone off the list, says why, and moves no other row", async () => {
    renderRecipes();
    await showMeals();
    const before = snapshot();
    const gone = idOf("Salmon soup");
    // Deleted elsewhere: the server no longer has it, and the write is refused.
    server.meals.delete(gone);
    fireEvent.click(star("Salmon soup"));
    expect(await screen.findByText(messages.errors.saved_meal_not_found)).toBeInTheDocument();
    await waitFor(() => expect(names()).not.toContain("Salmon soup"));
    await settle();
    const after = snapshot();
    expect(after.els).toEqual(before.els.filter((_el, i) => before.names[i] !== "Salmon soup"));
    expect(after.names).toEqual(["Chicken bowl", "Porridge", "Shake"]);
    expect(setSavedMealFavourite).toHaveBeenCalledWith(gone, true);
  });

  it("sends nothing while the app knows the device is offline, and says so", async () => {
    renderRecipes();
    await showMeals();
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      act(() => void window.dispatchEvent(new Event("offline")));
      fireEvent.click(star("Shake"));
      expect(await screen.findByText(messages.common.offline)).toBeInTheDocument();
      expect(star("Shake")).toHaveAttribute("aria-pressed", "false");
      expect(setSavedMealFavourite).not.toHaveBeenCalled();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });

  it("dims every star while writes wait and sends nothing on a press, then sends once today is known", async () => {
    const { setHolding } = renderRecipesHolding(true);
    await showMeals();
    expect(rows().map((li) => li.querySelector("[data-row-star]")!.getAttribute("aria-disabled"))).toEqual([
      "true",
      "true",
      "true",
      "true",
    ]);
    fireEvent.click(star("Shake"));
    await settle();
    expect(setSavedMealFavourite).not.toHaveBeenCalled();
    expect(star("Shake")).toHaveAttribute("aria-pressed", "false");
    setHolding(false);
    expect(star("Shake")).not.toHaveAttribute("aria-disabled");
    fireEvent.click(star("Shake"));
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledWith(idOf("Shake"), true));
  });

  it("keeps its star at the end of the name's line, outside the lines under it", async () => {
    renderRecipes();
    await showMeals();
    const button = rows()[0].querySelector("[data-row-main]")!;
    const slot = button.querySelector("[data-star-slot]")!;
    // The name and the slot share the first line, so the source and the figures keep the row's whole width.
    expect(slot.closest("[data-row-main] > span")).toBe(button.firstElementChild);
    expect(within(button.firstElementChild as HTMLElement).getByText("Chicken bowl")).toBeInTheDocument();
  });
});
