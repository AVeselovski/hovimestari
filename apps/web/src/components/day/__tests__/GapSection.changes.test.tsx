import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { deferred } from "@/__tests__/helpers/queryClient";
import { expectRowList } from "@/__tests__/helpers/rowForm";
import { tap } from "@/__tests__/helpers/tap";
import { detailOf, fineliFood, uuid } from "@/components/foods/__tests__/support";
import { holdRecipe } from "@/components/log/__tests__/logHarness";
import { recipeOf } from "@/components/recipes/__tests__/recipeFixtures";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { addEntry } from "@/lib/api/entries";
import { getFood } from "@/lib/api/foods";
import { getSuggestions } from "@/lib/api/gap";
import { getTargets } from "@/lib/api/targets";
import { queryKeys } from "@/lib/queryKeys";
import { dayQuery } from "@/lib/queryOptions";
import { recipeSummaryOf } from "@/lib/recipeCache";
import type { FavouriteFood } from "@hovimestari/types";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { armed, meal, plusOf, rowBody, rowNames, section, timeout, world } from "./gapHarness";
import { FakeDays, liveToast, renderDay, seededClient, serve } from "./harness";
import { TODAY, foodEntry } from "./support";

// "From your library" across changes the server makes while the plan stays,
// its focus, its busy "+", its offline line, and the amounts the log sheet
// opens on, against `FakeDays`.

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn(), getRecipe: jest.fn(() => new Promise(() => {})) }));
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
}));
let mockSearch = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: (url: string) => (mockSearch = new URLSearchParams(url.split("?")[1] ?? "")),
    push: jest.fn(),
  }),
  useSearchParams: () => mockSearch,
  usePathname: () => "/",
}));

beforeEach(() => {
  clockFrom(`${TODAY}T09:00:00`);
  mockSearch = new URLSearchParams();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, addEntry, getSuggestions, getFood]) jest.mocked(fn).mockReset();
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});

afterEach(() => {
  act(() => onlineManager.setOnline(true));
  jest.restoreAllMocks();
});

const guard = (): string | null =>
  section().querySelector("[data-press-guard]")?.getAttribute("data-press-guard") ?? null;

describe("From your library, when the library changes and the plan does not", () => {
  it("shows a saved meal made after the list said the library was empty", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    serve(server);
    const view = renderDay();
    await within(section() ?? (await screen.findByRole("region", { name: "From your library" }))).findByText(
      "Your recipes, saved meals and the favourite foods you have eaten show here.",
    );
    const m = meal("Egg salad", 300, 20);
    server.meals.set(m.id, m);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(rowNames()).toEqual(["Egg salad"]));
  });

  it("shows a new item after the rows it holds, moving none, and takes presses on them all the while", async () => {
    const { server } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    const before = rowNames();
    // Tuna covers the most of the protein: the server ranks it first.
    const tuna = meal("Tuna", 400, 60);
    server.meals.set(tuna.id, tuna);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(rowNames()).toEqual([...before, "Tuna"]));
    expect((await jest.mocked(getSuggestions).mock.results.at(-1)!.value).suggestions[0].meal?.name).toBe("Tuna");
    // Nothing above the new row moved, so the rows still take a press at once.
    expect(guard()).toBe("armed");
    expect(tap(rowBody("Egg salad")).defaultPrevented).toBe(false);
    expect(await screen.findByRole("dialog", { name: "Egg salad" })).toBeInTheDocument();
  });

  it("takes presses at once after a read that moves no row, such as the one when the page is shown again", async () => {
    world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    const reads = jest.mocked(getSuggestions).mock.calls.length;
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(jest.mocked(getSuggestions).mock.calls.length).toBeGreaterThan(reads));
    await act(async () => {});
    expect(guard()).toBe("armed");
    expect(tap(rowBody("Salmon bowl")).defaultPrevented).toBe(false);
    expect(await screen.findByRole("dialog", { name: "Salmon bowl" })).toBeInTheDocument();
  });

  it("takes no press for a moment after a read that takes a row away, since the rows under it moved up", async () => {
    const { server, bowl } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    server.meals.delete(bowl.id);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Egg salad"]));
    expect(guard()).toBe("waiting");
    expect(tap(rowBody("Egg salad")).defaultPrevented).toBe(true);
    await armed();
  });

  it("takes no press for a moment when a fitting row is added while the rows past the bound show under it", async () => {
    const { server } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    fireEvent.click(within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" }));
    await within(section()).findByRole("heading", { name: "Past 2200 kcal" });
    await armed();
    const tuna = meal("Tuna", 400, 60);
    server.meals.set(tuna.id, tuna);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    // Tuna goes after the fitting rows, so the heading and Pizza under it move down.
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad", "Tuna", "Pizza"]));
    expect(guard()).toBe("waiting");
    expect(tap(rowBody("Pizza")).defaultPrevented).toBe(true);
  });

  it("takes no press for a moment when a row past the bound goes and the one under it moves up", async () => {
    const { server, pizza } = world();
    const feast = meal("Feast", 2600, 95);
    server.meals.set(feast.id, feast);
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    fireEvent.click(within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" }));
    await waitFor(() => expect(rowNames()).toHaveLength(5));
    await armed();
    const [firstOver, secondOver] = rowNames().slice(3);
    server.meals.delete(firstOver === "Pizza" ? pizza.id : feast.id);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(rowNames().slice(3)).toEqual([secondOver]));
    expect(guard()).toBe("waiting");
    expect(tap(rowBody(secondOver)).defaultPrevented).toBe(true);
  });
});

describe("From your library, focus", () => {
  it("moves focus to the row now in the place of a focused row a new list took away", async () => {
    const { server, bowl } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    rowBody("Salmon bowl").focus();
    server.meals.delete(bowl.id);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Egg salad"]));
    expect(document.activeElement).toBe(rowBody("Egg salad"));
  });

  it("moves focus to the heading when the last row goes", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const only = meal("Egg salad", 300, 20);
    server.meals.set(only.id, only);
    serve(server);
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Egg salad"]));
    rowBody("Egg salad").focus();
    server.meals.delete(only.id);
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await within(section()).findByText("Your recipes, saved meals and the favourite foods you have eaten show here.");
    expect(document.activeElement).toBe(within(section()).getByRole("heading", { name: "From your library" }));
  });
});

describe("From your library, its + and its line", () => {
  it("shows the pressed + as busy, and no other, while its add is out", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    expectRowList(section().querySelector<HTMLElement>("[data-gap-rows]")!);
    await armed();
    const add = deferred<never>();
    jest.mocked(addEntry).mockReturnValueOnce(add.promise);
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(plusOf("Egg salad")).toHaveAttribute("aria-busy", "true"));
    expect(plusOf("Salmon bowl")).not.toHaveAttribute("aria-busy");
    expect(plusOf("Salmon bowl")).toHaveAttribute("aria-disabled", "true");
    // The send shows on the "+" alone: its row's main control is not busy, so the row does not wash.
    const main = plusOf("Egg salad").closest("li")!.querySelector("[data-row-main]")!;
    expect(main).not.toHaveAttribute("aria-busy");
    await act(async () => add.reject(timeout()));
    await waitFor(() => expect(plusOf("Egg salad")).not.toHaveAttribute("aria-busy"));
  });

  it("takes no press while the add that the toast's Try again sends is out", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    jest.mocked(addEntry).mockRejectedValueOnce(timeout());
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Could not confirm."));
    expect(guard()).toBe("armed");
    const retried = deferred<never>();
    jest.mocked(addEntry).mockReturnValueOnce(retried.promise);
    fireEvent.click(within(liveToast()).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(addEntry).toHaveBeenCalledTimes(2));
    expect(guard()).toBe("waiting");
    expect(tap(rowBody("Salmon bowl")).defaultPrevented).toBe(true);
    await act(async () => retried.reject(timeout()));
  });

  it("still takes presses after Try again is pressed while writes wait for today, since it sent nothing", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    jest.mocked(addEntry).mockRejectedValueOnce(timeout());
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Could not confirm."));
    // The device's date runs a day ahead and the ask for today gets no answer: writes wait.
    clockFrom("2026-11-17T09:00:00");
    jest.mocked(getTargets).mockReturnValue(new Promise(() => {}));
    act(() => void window.dispatchEvent(new Event("pageshow")));
    await waitFor(() => expect(plusOf("Salmon bowl")).toHaveAttribute("aria-disabled", "true"));
    fireEvent.click(within(liveToast()).getByRole("button", { name: "Try again" }));
    await act(async () => {});
    expect(addEntry).toHaveBeenCalledTimes(1);
    expect(guard()).toBe("armed");
    expect(tap(rowBody("Salmon bowl")).defaultPrevented).toBe(false);
  });

  it("says the list needs a connection when it was never read and the device is offline", async () => {
    const { server } = world();
    const client = seededClient();
    client.setQueryData(dayQuery(TODAY).queryKey, server.day(TODAY));
    act(() => onlineManager.setOnline(false));
    renderDay(client);
    const region = await screen.findByRole("region", { name: "From your library" });
    await within(region).findByText("The list needs a connection.");
    expect(getSuggestions).not.toHaveBeenCalled();
  });
});

describe("From your library, what a row says", () => {
  it("names a row's body as one spoken sentence, and writes protein as the summary does", async () => {
    const server = new FakeDays([foodEntry("Quark", 100)]);
    const bowl = meal("Salmon bowl", 700, 45, "Calori");
    server.meals.set(bowl.id, bowl);
    serve(server);
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Salmon bowl"]));
    const planned = server.day(TODAY).withPlan.figures;
    const kcal = Math.round(planned.energyKcal + 700);
    const protein = Number((planned.proteinG + 45).toFixed(1));
    await waitFor(() =>
      expect(rowBody("Salmon bowl")).toHaveAccessibleName(
        `Salmon bowl, Saved meal, 1 meal · Calori, 700 kcal, 45 g protein. Planned becomes ${kcal} kcal, ${protein} g protein.`,
      ),
    );
    // A whole number of grams has no decimal, as in the summary: 12.4 + 45 is not, 45 alone is.
    expect(rowBody("Salmon bowl").querySelector("[data-gap-after]")).toHaveTextContent(
      `Planned becomes ${kcal} kcal · ${protein} g`,
    );
  });

  it("writes a whole number of grams in the Planned becomes line without a decimal", async () => {
    const server = new FakeDays([]);
    const shake = meal("Shake", 200, 30);
    server.meals.set(shake.id, shake);
    serve(server);
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Shake"]));
    await waitFor(() =>
      expect(rowBody("Shake").querySelector("[data-gap-after]")).toHaveTextContent("Planned becomes 200 kcal · 30 g"),
    );
  });

  it("shows empty rows under the box while the rows past the bound load, and the fitting rows stay", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    const over = deferred<void>();
    const impl = jest.mocked(getSuggestions).getMockImplementation()!;
    jest.mocked(getSuggestions).mockImplementationOnce(async (date, includeOver) => {
      await over.promise;
      return impl(date, includeOver);
    });
    fireEvent.click(within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" }));
    const frames = section().querySelector("[data-gap-over] [data-gap-loading-rows]");
    expect(frames).not.toBeNull();
    expect(frames!.children).toHaveLength(3);
    expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]);
    await act(async () => over.resolve());
    await within(section()).findByRole("heading", { name: "Past 2200 kcal" });
    expect(section().querySelector("[data-gap-over] [data-gap-loading-rows]")).toBeNull();
  });
});

describe("From your library, offline and spoken", () => {
  it("says the rows past the bound need a connection when the box is ticked offline, and loads them once online", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    act(() => onlineManager.setOnline(false));
    const box = within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" });
    fireEvent.click(box);
    await within(section()).findByText("The list needs a connection.");
    expect(section().querySelector("[data-gap-loading-rows]")).toBeNull();
    expect(box).toBeChecked();
    expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]);
    act(() => onlineManager.setOnline(true));
    await within(section()).findByRole("heading", { name: "Past 2200 kcal" });
    expect(within(section()).queryByText("The list needs a connection.")).toBeNull();
  });

  it("leaves Planned becomes out of a row's spoken name while that line is empty", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    jest.mocked(getSuggestions).mockReturnValueOnce(new Promise(() => {}));
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(document.querySelectorAll("li[data-entry-id]")).toHaveLength(2));
    expect(rowBody("Salmon bowl")).toHaveAccessibleName(
      "Salmon bowl, Saved meal, 1 meal · Calori, 700 kcal, 45 g protein.",
    );
  });
});

describe("From your library, the amount the log sheet opens on", () => {
  it("opens a saved meal last eaten as 2 at 2 meals", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const twice = { ...meal("Egg salad", 300, 20), lastCount: 2 };
    server.meals.set(twice.id, twice);
    serve(server);
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Egg salad"]));
    expect(rowBody("Egg salad")).toHaveTextContent("2 meals");
    await armed();
    tap(rowBody("Egg salad"));
    const dialog = await screen.findByRole("dialog", { name: "Egg salad" });
    expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Meals" }).value).toBe("2");
  });

  it("opens a recipe last eaten as 2 servings at 2 servings", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const chicken = { id: uuid(), name: "Chicken", per100g: { energyKcal: 124, proteinG: 9.6, carbsG: 4, fatG: 6 } };
    holdRecipe(
      server,
      recipeSummaryOf(recipeOf("Chicken curry", 4, [{ food: chicken, grams: 800 }], { lastServings: 2 })),
    );
    serve(server);
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry"]));
    expect(rowBody("Chicken curry")).toHaveTextContent("2 servings");
    await armed();
    tap(rowBody("Chicken curry"));
    const dialog = await screen.findByRole("dialog", { name: "Chicken curry" });
    expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Servings" }).value).toBe("2");
  });

  /** Today with two eaten favourites: Banana, last 2 pieces of 55 g, and Rahka, last 200 g. */
  function favourites(): void {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const pieceId = uuid();
    const banana = fineliFood("Banana", { per100g: { energyKcal: 89, proteinG: 1.1, carbsG: 20, fatG: 0.3 } });
    const rahka = fineliFood("Rahka", { per100g: { energyKcal: 59, proteinG: 12.4, carbsG: 3.6, fatG: 0.2 } });
    server.portionGrams.set(pieceId, 55);
    const portion = { id: pieceId, unit: null, name: "Piece", count: 2 };
    server.favourites = [
      { ...banana, isFavourite: true, lastAmount: { grams: 110, portion } },
      { ...rahka, isFavourite: true, lastAmount: { grams: 200, portion: null } },
    ] satisfies FavouriteFood[];
    for (const f of [banana, rahka]) server.foods.set(f.id, f);
    serve(server);
    jest
      .mocked(getFood)
      .mockImplementation(async (id) =>
        id === banana.id
          ? detailOf(banana, { portions: [{ id: pieceId, unit: null, name: "Piece", grams: 55, isOwn: true }] })
          : detailOf(rahka),
      );
  }

  it("opens a favourite last eaten as 2 pieces on its portion, at 2", async () => {
    favourites();
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(expect.arrayContaining(["Banana", "Rahka"])));
    expect(rowBody("Banana")).toHaveTextContent("2 × Piece · 110 g");
    await armed();
    tap(rowBody("Banana"));
    const dialog = await screen.findByRole("dialog", { name: "Banana" });
    await waitFor(() =>
      expect(within(dialog).getByRole("radio", { name: /^Piece/ })).toHaveAttribute("aria-checked", "true"),
    );
    expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Amount" }).value).toBe("2");
  });

  it("opens a favourite last eaten by weight on grams, at its grams", async () => {
    favourites();
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(expect.arrayContaining(["Banana", "Rahka"])));
    await armed();
    tap(rowBody("Rahka"));
    const dialog = await screen.findByRole("dialog", { name: "Rahka" });
    await waitFor(() =>
      expect(within(dialog).getByRole("radio", { name: "g" })).toHaveAttribute("aria-checked", "true"),
    );
    expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: "Amount" }).value).toBe("200");
  });
});

describe("From your library and the log sheet, one item at two statuses", () => {
  it("sends its own add when the log sheet's + for the same item could not confirm", async () => {
    const { server, bowl } = world();
    server.recents = [{ kind: "saved_meal", meal: bowl, last: { count: 1 } }];
    serve(server);
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    fireEvent.click(screen.getByRole("button", { name: "Log food" }));
    const dialog = await screen.findByRole("dialog", { name: "Log food" });
    jest.mocked(addEntry).mockRejectedValueOnce(timeout());
    const again = await within(dialog).findByRole("button", { name: /^Log Salmon bowl again/ });
    await waitFor(() => expect(dialog.querySelector('[data-press-guard="waiting"]')).toBeNull());
    tap(again);
    await waitFor(() => expect(addEntry).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(dialog, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Log food" })).toBeNull());
    await armed();
    tap(plusOf("Salmon bowl"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Added Salmon bowl to the plan."));
    const [eaten, planned] = jest.mocked(addEntry).mock.calls.map(([body]) => body);
    expect(eaten).toMatchObject({ savedMealId: bowl.id, status: "eaten" });
    expect(planned).toMatchObject({ savedMealId: bowl.id, status: "planned" });
    expect(planned.id).not.toBe(eaten.id);
  });
});
