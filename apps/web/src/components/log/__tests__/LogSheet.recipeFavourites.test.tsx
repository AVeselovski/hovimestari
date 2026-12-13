import { fakeAuth } from "@/__tests__/helpers/auth";
import { deferred } from "@/__tests__/helpers/queryClient";
import { viewHoldPassed } from "@/__tests__/sheet";
import { renderDay, seededClient } from "@/components/day/__tests__/harness";
import { refusedAt } from "@/components/recipes/__tests__/recipeServer";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { addEntry } from "@/lib/api/entries";
import { getFavouriteFoods, getFood, getOwnFoods, searchFoods } from "@/lib/api/foods";
import { getRecents } from "@/lib/api/log";
import { getRecipes, setRecipeFavourite } from "@/lib/api/recipes";
import { queryKeys } from "@/lib/queryKeys";
import type { RecipeList } from "@hovimestari/types";
import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import messages from "../../../../messages/en.json";
import { favouritesOf, openLogSheet, ownFoods, recipeLogWorld, statusLine, type RecipeWorld } from "./logHarness";

// ---------------------------------------------------------------------------
// The recipe view's star in the log sheet. It is the meal view's star on a
// recipe: the same control in the same place, with the same name, turning at
// once, going back with the row star's line when the write fails, sending
// nothing while the device is known offline, and leaving the view of a
// recipe found gone. The Recipes list shows the new mark once the view
// closes. The real Day tab against the fake server of
// components/day/__tests__/fakeDays.ts, with Shakshuka a favourite and
// Lentil soup not (`recipeLogWorld`).
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn(), setRecipeFavourite: jest.fn() }));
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
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

jest.setTimeout(15_000);

let world: RecipeWorld;
/** The server's mark, as `PUT` or `DELETE /recipes/:id/favourite` sets it: 404 for a recipe it does not hold. */
function setOnServer(id: string, favourite: boolean): void {
  const recipe = world.server.recipeSummaries.find((r) => r.id === id);
  if (!recipe) throw refusedAt(404, "recipe_not_found");
  world.server.recipeSummaries = world.server.recipeSummaries.map((r) => (r.id === id ? { ...r, favourite } : r));
}

beforeEach(() => {
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, addEntry, getRecents, getRecipes, getFavouriteFoods, getOwnFoods, getFood, searchFoods]) {
    jest.mocked(fn).mockReset();
  }
  jest
    .mocked(setRecipeFavourite)
    .mockReset()
    .mockImplementation(async (id, favourite) => setOnServer(id, favourite));
  world = recipeLogWorld();
  jest.mocked(getFavouriteFoods).mockResolvedValue(favouritesOf(world));
  jest.mocked(getOwnFoods).mockResolvedValue(ownFoods());
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
  jest.mocked(searchFoods).mockResolvedValue({ foods: [], near: [] });
});

const logSheet = (): HTMLElement =>
  screen.getAllByRole("dialog").find((d) => d.querySelector("[data-status-line]") !== null)!;
const recipesList = (): HTMLElement => within(logSheet()).getByRole("region", { name: "Recipes" });
/** Each row of the Recipes list: its name, and whether it shows a favourite's star. */
const recipes = (): string[] =>
  within(recipesList())
    .queryAllByRole("listitem")
    .map((li) => {
      const name = li.querySelector("[data-row-main] .font-medium")?.textContent ?? "";
      return li.querySelector("[data-recipe-star] svg") ? `${name} *` : name;
    });
/** The view's star, in the sheet's header. */
const viewStar = (): HTMLElement => within(logSheet()).getByRole("button", { name: "Favourite" });

async function openRecipe(name: string): Promise<void> {
  fireEvent.click(within(recipesList()).getByRole("button", { name: new RegExp(`^${name}`) }));
  await within(logSheet()).findByRole("button", { name: "Back" });
  await viewHoldPassed();
}

async function back(): Promise<void> {
  fireEvent.click(within(logSheet()).getByRole("button", { name: "Back" }));
  await within(logSheet()).findByRole("region", { name: "Recipes" });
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

/**
 * The header row a view shows: Back, the name, then the star or its kept room, as the elements' tags and classes.
 * The star's pressed state is in aria-pressed and its colour, never in its box, so its colour reads as one.
 */
function headerShape(): string[] {
  const back = within(logSheet()).getByRole("button", { name: "Back" });
  return [...back.parentElement!.children].map((el) =>
    el === back
      ? "back"
      : el.hasAttribute("data-view-name")
        ? "name"
        : `${el.tagName}:${el.className.replace(/\btext-(accent|ink)\b/, "text-*")}`,
  );
}

describe("The recipe view's star", () => {
  it("is the meal view's star: one Favourite toggle at the header's end, pressed for a favourite recipe", async () => {
    renderDay();
    await openLogSheet();
    await openRecipe("Shakshuka");
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    expect(within(logSheet()).getAllByRole("button", { name: "Favourite" })).toHaveLength(1);
    const recipeHeader = headerShape();
    expect(recipeHeader[0]).toBe("back");
    expect(recipeHeader[1]).toBe("name");
    // The same control as the meal view's: a 44 px button where the empty room was.
    expect(recipeHeader[2]).toMatch(/^BUTTON:.*\bsize-11\b/);
    await back();
    await openRecipe("Lentil soup");
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
    // Pressed or not, the header is the same row of the same elements.
    expect(headerShape()).toEqual(recipeHeader);
  });

  it("turns at once, sends the mark, and the Recipes list and the cache show it once the view closes", async () => {
    const client = seededClient();
    renderDay(client);
    await openLogSheet();
    await settle(client);
    expect(recipes()).toEqual(["Shakshuka *", "Lentil soup"]);
    await openRecipe("Lentil soup");
    const star = viewStar();
    const write = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(async (id, favourite) => {
      await write.promise;
      setOnServer(id, favourite);
    });
    fireEvent.click(star);
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    // The same element through the press: nothing in the header is replaced.
    expect(viewStar()).toBe(star);
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledWith(world.lentils.id, true));
    await act(async () => write.resolve());
    await settle(client);
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    await back();
    // Shown again, the list starts from the cache: the starred recipe among the favourites, by name.
    expect(recipes()).toEqual(["Lentil soup *", "Shakshuka *"]);
    // The Library reads the same cached list.
    const cached = client.getQueryData<RecipeList>(queryKeys.recipeList(false))!;
    expect(cached.recipes.find((r) => r.id === world.lentils.id)?.favourite).toBe(true);
  });

  it("goes back on a server fault, and the status line says the row star's line", async () => {
    renderDay();
    await openLogSheet();
    await openRecipe("Shakshuka");
    const write = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(viewStar());
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
    // The lists' reads after it stay out, so what shows is the rollback alone.
    jest.mocked(getRecipes).mockReturnValue(new Promise(() => {}));
    await act(async () => write.reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(statusLine().textContent).toBe("Could not save. Try again."));
    expect(viewStar()).toHaveAttribute("aria-pressed", "true");
    await back();
    expect(recipes()).toEqual(["Shakshuka *", "Lentil soup"]);
  });

  it("keeps Recipes in its order when a mark fails after Back: only the recipe's star turns back", async () => {
    const { client } = renderDay();
    await openLogSheet();
    await openRecipe("Lentil soup");
    const write = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(() => write.promise);
    // From here the lists' reads stay out, so the list shows what the cache holds.
    jest.mocked(getRecipes).mockReturnValue(new Promise(() => {}));
    fireEvent.click(viewStar());
    await waitFor(() => expect(setRecipeFavourite).toHaveBeenCalledTimes(1));
    await back();
    expect(recipes()).toEqual(["Lentil soup *", "Shakshuka *"]);
    await act(async () => write.reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(statusLine().textContent).toBe("Could not save. Try again."));
    await settleMarks(client);
    // The star turns back in place, as a mark that lands would: no row moves while the list is on screen.
    expect(recipes()).toEqual(["Lentil soup", "Shakshuka *"]);
  });

  it("leaves the view of a recipe found gone, says so, and its row is gone", async () => {
    renderDay();
    await openLogSheet();
    await openRecipe("Lentil soup");
    // Deleted on another device: the server refuses the mark.
    world.server.recipeSummaries = world.server.recipeSummaries.filter((r) => r.id !== world.lentils.id);
    fireEvent.click(viewStar());
    expect(await within(logSheet()).findByText(messages.log.recipeGone)).toBeInTheDocument();
    await within(logSheet()).findByRole("region", { name: "Recipes" });
    await waitFor(() => expect(recipes().join()).not.toContain("Lentil soup"));
  });

  it("sends nothing while the app knows the device is offline, and the status line says so", async () => {
    renderDay();
    await openLogSheet();
    await openRecipe("Lentil soup");
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      act(() => void window.dispatchEvent(new Event("offline")));
      fireEvent.click(viewStar());
      // The status line's own short line, whole: the form's longer one is cut on a phone.
      await waitFor(() => expect(statusLine().textContent).toBe(messages.log.status.offline));
      expect(viewStar()).toHaveAttribute("aria-pressed", "false");
      expect(setRecipeFavourite).not.toHaveBeenCalled();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });
});

describe("The header across the log sheet's views", () => {
  it("is the same row in a food's, a meal's and a recipe's view: Back, the name, and a 44 px star", async () => {
    renderDay();
    await openLogSheet();
    await openRecipe("Shakshuka");
    const recipe = headerShape();
    await back();
    fireEvent.click(
      within(within(logSheet()).getByRole("region", { name: "My meals" })).getByRole("button", { name: /^Shake/ }),
    );
    await within(logSheet()).findByRole("button", { name: "Back" });
    expect(headerShape()).toEqual(recipe);
    fireEvent.click(within(logSheet()).getByRole("button", { name: "Back" }));
    const favourites = await within(logSheet()).findByRole("region", { name: "Favourites" });
    fireEvent.click(within(favourites).getByRole("button", { name: new RegExp(`^${world.oats.name}`) }));
    await within(logSheet()).findByRole("button", { name: "Back" });
    expect(headerShape()).toEqual(recipe);
  });
  it("says a mark that got no answer in the status line's own short line", async () => {
    renderDay();
    await openLogSheet();
    await openRecipe("Lentil soup");
    const write = deferred<void>();
    jest.mocked(setRecipeFavourite).mockImplementationOnce(() => write.promise);
    fireEvent.click(viewStar());
    jest.mocked(getRecipes).mockReturnValue(new Promise(() => {}));
    await act(async () =>
      write.reject(Object.assign(new Error("timeout"), { isAxiosError: true, code: "ECONNABORTED" })),
    );
    await waitFor(() => expect(statusLine().textContent).toBe(messages.log.status.unconfirmed));
    expect(viewStar()).toHaveAttribute("aria-pressed", "false");
  });
});
