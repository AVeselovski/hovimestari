import { fakeAuth } from "@/__tests__/helpers/auth";
import { useAuth } from "@/contexts/AuthContext";
import { getRecipes, setRecipeFavourite } from "@/lib/api/recipes";
import { readListPlace, takeOpenedInApp } from "@/lib/recipeNav";
import type { Recipe } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { EGG, FETA, recipeOf, TOMATO } from "./recipeFixtures";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";
import { pinClock, renderRecipes, serveFoods, serveMeals } from "./recipesHarness";

// ---------------------------------------------------------------------------
// Several stars pressed while their writes are out. The lists are read again
// only once the last write out has its answer, so no star turns back by
// itself while another write is on its way, and a failure puts back only its
// own recipe's mark, and only when no later press of it is out. Each write's
// answer is held and released in a chosen order, and every value a star
// takes is recorded, so a star that turns back for a moment fails.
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

/** Two favourites, two not. */
const RECIPES = (): Recipe[] => [
  recipeOf("Eggs", 2, [{ food: EGG, grams: 240 }], { favourite: true }),
  recipeOf("Tomato soup", 1, [{ food: TOMATO, grams: 400 }], {}),
  recipeOf("Feta bake", 1, [{ food: FETA, grams: 200 }], { favourite: true }),
  recipeOf("Crumbs", 4, [{ food: FETA, grams: 60 }], {}),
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

interface HeldWrite {
  id: string;
  favourite: boolean;
  /** The server keeps the mark, then answers. */
  resolve: () => void;
  reject: (err: unknown) => void;
}

/** Every favourite write waits for the test to answer it. */
function holdWrites(): HeldWrite[] {
  const writes: HeldWrite[] = [];
  jest.mocked(setRecipeFavourite).mockImplementation(
    (id, favourite) =>
      new Promise<void>((resolve, reject) =>
        writes.push({
          id,
          favourite,
          resolve: () => {
            recipeServer.setFavourite(id, favourite);
            resolve();
          },
          reject,
        }),
      ),
  );
  return writes;
}

/** List reads wait until released, then answer what the server holds then, as a slow network would. */
function holdReads(): () => void {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  jest.mocked(getRecipes).mockImplementation(async (archived) => {
    await gate;
    return recipeServer.list(archived);
  });
  return release;
}

/** Every value the star takes from now on, its current one last. The star must stay the same element. */
function watch(name: string): () => (string | null)[] {
  const el = star(name);
  const olds: (string | null)[] = [];
  const observer = new MutationObserver((records) => {
    for (const record of records) olds.push(record.oldValue);
  });
  observer.observe(el, { attributes: true, attributeFilter: ["aria-pressed"], attributeOldValue: true });
  return () => {
    for (const record of observer.takeRecords()) olds.push(record.oldValue);
    expect(star(name)).toBe(el);
    return [...olds, el.getAttribute("aria-pressed")];
  };
}

/** Lets every answer out land and the screen draw it. */
async function settle(): Promise<void> {
  await act(async () => {
    for (let i = 0; i < 5; i++) await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

async function shown(): Promise<void> {
  await waitFor(() => expect(names()).toHaveLength(4));
}

/** Drops repeats in a row: the values a star showed, in order. */
const steps = (values: (string | null)[]): (string | null)[] => values.filter((v, i) => i === 0 || v !== values[i - 1]);

describe("stars pressed while other writes are out", () => {
  it("A then B, A answers first: B's star never turns back, and the lists are read once both have answered", async () => {
    renderRecipes();
    await shown();
    const writes = holdWrites();
    const tomato = watch("Tomato soup");
    const feta = watch("Feta bake");
    fireEvent.click(star("Tomato soup"));
    fireEvent.click(star("Feta bake"));
    await waitFor(() => expect(writes).toHaveLength(2));
    const reads = jest.mocked(getRecipes).mock.calls.length;
    await act(async () => writes[0].resolve());
    await settle();
    // B is still out: nothing has read the lists, and B's star is still as pressed.
    expect(jest.mocked(getRecipes).mock.calls.length).toBe(reads);
    expect(star("Feta bake")).toHaveAttribute("aria-pressed", "false");
    await act(async () => writes[1].resolve());
    await waitFor(() => expect(jest.mocked(getRecipes).mock.calls.length).toBeGreaterThan(reads));
    await settle();
    expect(steps(tomato())).toEqual(["false", "true"]);
    expect(steps(feta())).toEqual(["true", "false"]);
    expect(recipeServer.recipes.get(idOf("Feta bake"))!.favourite).toBe(false);
  });

  it("the same row pressed twice: the star shows the last press at every moment", async () => {
    renderRecipes();
    await shown();
    const writes = holdWrites();
    const eggs = watch("Eggs");
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(writes).toHaveLength(1));
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(star("Eggs")).toHaveAttribute("aria-pressed", "true"));
    await act(async () => writes[0].resolve());
    await waitFor(() => expect(writes).toHaveLength(2));
    await settle();
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "true");
    await act(async () => writes[1].resolve());
    await settle();
    expect(steps(eggs())).toEqual(["true", "false", "true"]);
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(true);
  });

  it("an earlier write of another row that fails while a later one is out turns back its own star only", async () => {
    renderRecipes();
    await shown();
    const writes = holdWrites();
    const tomato = watch("Tomato soup");
    const feta = watch("Feta bake");
    fireEvent.click(star("Tomato soup"));
    fireEvent.click(star("Feta bake"));
    await waitFor(() => expect(writes).toHaveLength(2));
    await act(async () => writes[0].reject(refusedAt(500, "internal_error")));
    expect(await screen.findByText("Could not confirm. Check your connection and try again.")).toBeInTheDocument();
    await settle();
    expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "false");
    expect(star("Feta bake")).toHaveAttribute("aria-pressed", "false");
    await act(async () => writes[1].resolve());
    await settle();
    expect(steps(tomato())).toEqual(["false", "true", "false"]);
    expect(steps(feta())).toEqual(["true", "false"]);
  });

  it("an earlier write of the same row that fails while later ones are out puts nothing back", async () => {
    renderRecipes();
    await shown();
    const writes = holdWrites();
    // Off, on, off: the person leaves it off.
    fireEvent.click(star("Eggs"));
    fireEvent.click(star("Eggs"));
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(writes).toHaveLength(1));
    await settle();
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "false");
    const eggs = watch("Eggs");
    await act(async () => writes[0].reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(writes).toHaveLength(2));
    await settle();
    // Overtaken by the later presses: no line, nothing put back.
    expect(screen.queryByText("Could not confirm. Check your connection and try again.")).toBeNull();
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "false");
    await act(async () => writes[1].resolve());
    await waitFor(() => expect(writes).toHaveLength(3));
    await act(async () => writes[2].resolve());
    await settle();
    // From the last press on, the star never showed on.
    expect(steps(eggs())).toEqual(["false"]);
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(false);
  });

  it("two presses of a favourite both refused: the star ends on, what the server last confirmed", async () => {
    renderRecipes();
    await shown();
    const writes = holdWrites();
    const eggs = watch("Eggs");
    // Off, then on: the second waits for the first.
    fireEvent.click(star("Eggs"));
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(writes).toHaveLength(1));
    await act(async () => writes[0].reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(writes).toHaveLength(2));
    const release = holdReads();
    await act(async () => writes[1].reject(refusedAt(500, "internal_error")));
    expect(await screen.findByText("Could not confirm. Check your connection and try again.")).toBeInTheDocument();
    await settle();
    // Before the lists answer, the star is back where the server left it.
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "true");
    await act(async () => release());
    await settle();
    // The two presses drew as one, and the star was never off: not while the failure is drawn, nor after the read.
    expect(steps(eggs())).toEqual(["true"]);
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(true);
  });

  it("off kept, then on and off both refused: the star ends off, the mark the server confirmed last", async () => {
    renderRecipes();
    await shown();
    const writes = holdWrites();
    const eggs = watch("Eggs");
    fireEvent.click(star("Eggs"));
    fireEvent.click(star("Eggs"));
    fireEvent.click(star("Eggs"));
    await waitFor(() => expect(writes).toHaveLength(1));
    await act(async () => writes[0].resolve());
    await waitFor(() => expect(writes).toHaveLength(2));
    await act(async () => writes[1].reject(refusedAt(500, "internal_error")));
    await waitFor(() => expect(writes).toHaveLength(3));
    const release = holdReads();
    await act(async () => writes[2].reject(refusedAt(500, "internal_error")));
    expect(await screen.findByText("Could not confirm. Check your connection and try again.")).toBeInTheDocument();
    await settle();
    expect(star("Eggs")).toHaveAttribute("aria-pressed", "false");
    await act(async () => release());
    await settle();
    // The three presses drew as one, and the star never turned back on.
    expect(steps(eggs())).toEqual(["true", "false"]);
    expect(recipeServer.recipes.get(idOf("Eggs"))!.favourite).toBe(false);
  });

  it("a write that answers after the list has gone still settles, and the next press starts from the server's mark", async () => {
    const { client, unmount } = renderRecipes();
    await shown();
    const writes = holdWrites();
    fireEvent.click(star("Tomato soup"));
    await waitFor(() => expect(writes).toHaveLength(1));
    unmount();
    await act(async () => writes[0].resolve());
    await settle();
    // Cleared on another device since: the list reads it so, and a press marks it again.
    recipeServer.setFavourite(idOf("Tomato soup"), false);
    await act(async () => client.invalidateQueries());
    renderRecipes(client);
    await shown();
    await waitFor(() => expect(star("Tomato soup")).toHaveAttribute("aria-pressed", "false"));
    fireEvent.click(star("Tomato soup"));
    await waitFor(() => expect(writes).toHaveLength(2));
    expect([writes[1].id, writes[1].favourite]).toEqual([idOf("Tomato soup"), true]);
  });
});
