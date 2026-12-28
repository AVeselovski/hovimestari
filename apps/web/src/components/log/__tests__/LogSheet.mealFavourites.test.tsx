import { fakeAuth } from "@/__tests__/helpers/auth";
import { deferred } from "@/__tests__/helpers/queryClient";
import { viewHoldPassed } from "@/__tests__/sheet";
import { renderDay, seededClient } from "@/components/day/__tests__/harness";
import { uuid } from "@/components/foods/__tests__/support";
import { refusedAt } from "@/components/recipes/__tests__/recipeServer";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { addEntry } from "@/lib/api/entries";
import { getFavouriteFoods, getFood, getOwnFoods, searchFoods } from "@/lib/api/foods";
import { getRecents } from "@/lib/api/log";
import { getSavedMeals, setSavedMealFavourite } from "@/lib/api/savedMeals";
import { queryKeys } from "@/lib/queryKeys";
import type { SavedMeal } from "@hovimestari/types";
import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import messages from "../../../../messages/en.json";
import { favouritesOf, logWorld, openLogSheet, ownFoods, statusLine } from "./logHarness";

// ---------------------------------------------------------------------------
// Favourite meals in the log sheet. My meals lists the favourites first, then
// the rest, each by name, and a favourite's row has a star. The order holds
// while the list can be pressed: a mark that lands meanwhile turns a row's
// star where it is, and the next open puts the favourites first. The meal
// view's star turns at once and agrees with the meal's row, goes back with a
// line that says why when the write fails, sends nothing while the device is
// known offline, and a meal it finds gone leaves the view. The real Day tab
// against the fake server of components/day/__tests__/fakeDays.ts.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn().mockResolvedValue({ recipes: [] }) }));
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
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

jest.setTimeout(15_000);

function savedMeal(name: string, overrides: Partial<SavedMeal> = {}): SavedMeal {
  return {
    id: uuid(),
    name,
    source: null,
    description: null,
    figures: { energyKcal: 600, proteinG: 40, carbsG: 60, fatG: 20 },
    archived: false,
    favourite: false,
    lastCount: null,
    ...overrides,
  };
}

let world: ReturnType<typeof logWorld>;
let bowl: SavedMeal;
let pie: SavedMeal;
let soup: SavedMeal;
beforeEach(() => {
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, addEntry, getRecents, getFavouriteFoods, getOwnFoods, getFood, searchFoods]) {
    jest.mocked(fn).mockReset();
  }
  jest.mocked(getSavedMeals).mockReset();
  jest.mocked(setSavedMealFavourite).mockReset();
  world = logWorld();
  // With the Shake: two favourites, two others, and one from a server that does not send the mark yet.
  bowl = savedMeal("Chicken bowl");
  pie = savedMeal("Apple pie", { favourite: true });
  soup = savedMeal("Salmon soup", { favourite: true });
  const zucchini: Partial<SavedMeal> = savedMeal("Zucchini bake");
  delete zucchini.favourite;
  for (const meal of [bowl, pie, soup, zucchini as SavedMeal]) world.server.meals.set(meal.id, meal);
  jest.mocked(getFavouriteFoods).mockResolvedValue(favouritesOf(world));
  jest.mocked(getOwnFoods).mockResolvedValue(ownFoods());
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
  jest.mocked(searchFoods).mockResolvedValue({ foods: [], near: [] });
});

const myMeals = (): HTMLElement => within(logSheet()).getByRole("region", { name: "My meals" });
const logSheet = (): HTMLElement =>
  screen.getAllByRole("dialog").find((d) => d.querySelector("[data-status-line]") !== null)!;
const mealRows = (): HTMLElement[] => within(myMeals()).queryAllByRole("listitem");
/** Each row of My meals: its name, and whether it shows a favourite's star. */
const meals = (): string[] =>
  mealRows().map((li) => {
    const name = li.querySelector("[data-row-main] .font-medium")?.textContent ?? "";
    const slot = li.querySelector("[data-star-slot]")!;
    return slot.querySelector("svg") ? `${name} *` : name;
  });
/** The meal view's star, in the sheet's header. */
const viewStar = (): HTMLElement => within(logSheet()).getByRole("button", { name: "Favourite" });

async function openMeal(name: string): Promise<void> {
  fireEvent.click(within(myMeals()).getByRole("button", { name: new RegExp(`^${name}`) }));
  await within(logSheet()).findByRole("button", { name: "Back" });
  await viewHoldPassed();
}

async function back(): Promise<void> {
  fireEvent.click(within(logSheet()).getByRole("button", { name: "Back" }));
  await within(logSheet()).findByRole("region", { name: "My meals" });
}

/** Waits until every read in flight has landed, and a moment more for TanStack's notify timer. */
async function settle(client: QueryClient): Promise<void> {
  await waitFor(() => expect(client.isFetching()).toBe(0));
  await act(() => new Promise((r) => setTimeout(r, 50)));
}

/** Waits until no favourite mark is out and its callbacks have run, and a moment more for TanStack's notify timer. */
async function settleMarks(client: QueryClient): Promise<void> {
  await waitFor(() => expect(client.isMutating()).toBe(0));
  await act(() => new Promise((r) => setTimeout(r, 50)));
}

async function closeAndReopen(client: QueryClient): Promise<void> {
  fireEvent.keyDown(logSheet(), { key: "Escape" });
  await waitFor(() => expect(screen.queryByRole("dialog", { name: "Log food" })).toBeNull());
  await settle(client);
  await openLogSheet();
  await settle(client);
}

describe("My meals in the log sheet", () => {
  it("lists the favourites first, then the rest, each by name, a favourite's row with a star", async () => {
    renderDay();
    await openLogSheet();
    await waitFor(() => expect(mealRows()).toHaveLength(5));
    expect(meals()).toEqual(["Apple pie *", "Salmon soup *", "Chicken bowl", "Shake", "Zucchini bake"]);
    // A favourite's star is said once, after its name.
    expect(within(mealRows()[0]).getByText("Favourite")).toHaveClass("sr-only");
  });

  it("keeps every row in its place when a mark lands while the sheet is open, and opens with the favourites first next time", async () => {
    const client = seededClient();
    renderDay(client);
    await openLogSheet();
    await settle(client);
    const els = mealRows();
    expect(meals()).toEqual(["Apple pie *", "Salmon soup *", "Chicken bowl", "Shake", "Zucchini bake"]);
    // The assistant marks the Shake and takes the pie off, and the lists are read while the sheet is open.
    world.server.setMealFavourite(world.shake.id, true);
    world.server.setMealFavourite(pie.id, false);
    const reads = jest.mocked(getSavedMeals).mock.calls.length;
    await act(() => client.invalidateQueries({ queryKey: queryKeys.savedMeals() }));
    await waitFor(() => expect(jest.mocked(getSavedMeals).mock.calls.length).toBeGreaterThan(reads));
    await settle(client);
    // Each row's star turned in place, and no row moved: the same elements, in the same order.
    expect(meals()).toEqual(["Apple pie", "Salmon soup *", "Chicken bowl", "Shake *", "Zucchini bake"]);
    expect(mealRows()).toEqual(els);
    await closeAndReopen(client);
    expect(meals()).toEqual(["Salmon soup *", "Shake *", "Apple pie", "Chicken bowl", "Zucchini bake"]);
  });
});

describe("The meal view's star", () => {
  it("turns at once, sends the mark, and the meal's row agrees once back", async () => {
    const client = seededClient();
    renderDay(client);
    await openLogSheet();
    await openMeal("Chicken bowl");
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(async (id, favourite) => {
      await write.promise;
      world.server.setMealFavourite(id, favourite);
    });
    fireEvent.click(viewStar());
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledWith(bowl.id, true));
    // Still out: the star shows the press.
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    await act(async () => write.resolve());
    await settle(client);
    // The answer landed: the star reads the meal's mark as the lists hold it, the same as the press left it.
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    await back();
    expect(meals()).toContain("Chicken bowl *");
    await openMeal("Chicken bowl");
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    // Off again: the row agrees once more.
    fireEvent.click(viewStar());
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
    await settle(client);
    await back();
    expect(meals()).toContain("Chicken bowl");
    expect(world.server.meals.get(bowl.id)!.favourite).toBe(false);
  });

  it("goes back on a refused write, and the status line says why", async () => {
    renderDay();
    await openLogSheet();
    await openMeal("Apple pie");
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(viewStar());
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
    // The lists' reads after it stay out, so what shows is the rollback alone.
    jest.mocked(getSavedMeals).mockReturnValue(new Promise(() => {}));
    await act(async () => write.reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(statusLine().textContent).toBe("Could not save. Try again."));
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    await back();
    expect(meals()[0]).toBe("Apple pie *");
  });

  it("keeps My meals in its order when a mark fails after Back: only the meal's star turns back", async () => {
    const { client } = renderDay();
    await openLogSheet();
    await openMeal("Chicken bowl");
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(() => write.promise);
    // From here the lists' reads stay out, so the list shows what the cache holds.
    jest.mocked(getSavedMeals).mockReturnValue(new Promise(() => {}));
    fireEvent.click(viewStar());
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledTimes(1));
    await back();
    // Shown again, the list starts from the cache, the press in it.
    expect(meals()).toEqual(["Apple pie *", "Chicken bowl *", "Salmon soup *", "Shake", "Zucchini bake"]);
    await act(async () => write.reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(statusLine().textContent).toBe("Could not save. Try again."));
    await settleMarks(client);
    // The star turns back in place, as a mark that lands would: no row moves while the list is on screen.
    expect(meals()).toEqual(["Apple pie *", "Chicken bowl", "Salmon soup *", "Shake", "Zucchini bake"]);
  });

  it("leaves the view of a meal found gone, says so, and its row is gone", async () => {
    renderDay();
    await openLogSheet();
    await openMeal("Chicken bowl");
    // Deleted on another device: the server refuses the mark.
    world.server.meals.delete(bowl.id);
    fireEvent.click(viewStar());
    expect(await within(logSheet()).findByText(messages.log.mealGone)).toBeInTheDocument();
    await within(logSheet()).findByRole("region", { name: "My meals" });
    await waitFor(() => expect(meals().join()).not.toContain("Chicken bowl"));
  });

  it("leaves the person where they are when a gone answer lands after they left that meal's view", async () => {
    renderDay();
    await openLogSheet();
    await openMeal("Chicken bowl");
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(viewStar());
    await waitFor(() => expect(setSavedMealFavourite).toHaveBeenCalledTimes(1));
    // Back, and another meal opened, while the mark is out.
    await back();
    await openMeal("Apple pie");
    // Deleted on another device meanwhile: the answer says so.
    world.server.meals.delete(bowl.id);
    await act(async () => write.reject(refusedAt(404, "saved_meal_not_found")));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    // Still on Apple pie's view, with no line about the other meal.
    expect(within(logSheet()).getByRole("button", { name: "Back" })).toBeInTheDocument();
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    expect(logSheet().querySelector("[data-view-name]")).toHaveTextContent("Apple pie");
    expect(within(logSheet()).queryByText(messages.log.mealGone)).toBeNull();
    // Its row has left the lists all the same.
    await back();
    await waitFor(() => expect(meals().join()).not.toContain("Chicken bowl"));
  });

  it("sends nothing while the app knows the device is offline, and the status line says so", async () => {
    renderDay();
    await openLogSheet();
    await openMeal("Chicken bowl");
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      act(() => void window.dispatchEvent(new Event("offline")));
      fireEvent.click(viewStar());
      // The status line's own short line, whole: the form's longer one is cut on a phone.
      await waitFor(() => expect(statusLine().textContent).toBe(messages.log.status.offline));
      expect(viewStar()).toHaveAttribute("aria-pressed", "false");
      expect(setSavedMealFavourite).not.toHaveBeenCalled();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });
  it("says a mark that got no answer in the status line's own short line", async () => {
    renderDay();
    await openLogSheet();
    await openMeal("Chicken bowl");
    const write = deferred<void>();
    jest.mocked(setSavedMealFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(viewStar());
    jest.mocked(getSavedMeals).mockReturnValue(new Promise(() => {}));
    await act(async () =>
      write.reject(Object.assign(new Error("timeout"), { isAxiosError: true, code: "ECONNABORTED" })),
    );
    await waitFor(() => expect(statusLine().textContent).toBe(messages.log.status.unconfirmed));
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
  });
});
