import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { deferred } from "@/__tests__/helpers/queryClient";
import { tap } from "@/__tests__/helpers/tap";
import { fineliFood } from "@/components/foods/__tests__/support";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { addEntry } from "@/lib/api/entries";
import { getSuggestions } from "@/lib/api/gap";
import { queryKeys } from "@/lib/queryKeys";
import type { FavouriteFood } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { armed, listWithNoFigures, meal, plusOf, rowNames, section, timeout, world } from "./gapHarness";
import { FakeDays, liveToast, renderDay, serve } from "./harness";
import { TODAY, foodEntry } from "./support";

// "From your library" across the answers to its own adds: the rows always
// take presses again once the day and the list are read, and a Try again that
// sends nothing changes nothing. Against `FakeDays`.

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
  getFood: jest.fn(() => new Promise(() => {})),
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
  for (const fn of [getDay, addEntry, getSuggestions]) jest.mocked(fn).mockReset();
});

afterEach(() => jest.restoreAllMocks());

const guard = (): string | null =>
  section().querySelector("[data-press-guard]")?.getAttribute("data-press-guard") ?? null;

describe("From your library, after its own adds", () => {
  it("takes presses again after adding an item that changes no figure, and the next + sends", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const water = fineliFood("Water", { per100g: { energyKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 } });
    server.foods.set(water.id, water);
    server.favourites = [
      { ...water, isFavourite: true, lastAmount: { grams: 330, portion: null } },
    ] satisfies FavouriteFood[];
    const salad = meal("Egg salad", 300, 20);
    server.meals.set(salad.id, salad);
    serve(server);
    listWithNoFigures(server, server.favourites[0]);
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Egg salad", "Water"]));
    await armed();
    const plan = server.day(TODAY).withPlan.figures;
    const reads = jest.mocked(getSuggestions).mock.calls.length;
    tap(plusOf("Water"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Added Water to the plan."));
    expect(server.day(TODAY).withPlan.figures).toEqual(plan);
    await waitFor(() => expect(jest.mocked(getSuggestions).mock.calls.length).toBeGreaterThan(reads));
    expect(rowNames()).toEqual(["Egg salad", "Water"]);
    await armed();
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(addEntry).toHaveBeenCalledTimes(2));
    expect(jest.mocked(addEntry).mock.calls[1][0]).toMatchObject({ savedMealId: salad.id });
  });

  it("says an add sent nothing while known offline, with no Try again", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    try {
      act(() => void window.dispatchEvent(new Event("offline")));
      tap(plusOf("Egg salad"));
      await waitFor(() => expect(liveToast()).toHaveTextContent("You are offline. Changes need a connection."));
      expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
      expect(addEntry).not.toHaveBeenCalled();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });

  it("changes nothing when Try again is pressed while another add is out, and that add still ends taking presses", async () => {
    const { server } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    jest.mocked(addEntry).mockRejectedValueOnce(timeout());
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Could not confirm."));
    const toast = liveToast();
    // Another add goes out and gets no answer yet.
    const gate = deferred<void>();
    const real = jest.mocked(addEntry).getMockImplementation()!;
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      await gate.promise;
      return real(body);
    });
    tap(plusOf("Salmon bowl"));
    await waitFor(() => expect(plusOf("Salmon bowl")).toHaveAttribute("aria-busy", "true"));
    // Meanwhile another device changes the plan, and the rows settle on the new list.
    server.entries.push(foodEntry("Rye bread", 60));
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.day(TODAY) }));
    await armed();
    const names = rowNames();
    fireEvent.click(within(toast).getByRole("button", { name: "Try again" }));
    await act(async () => {});
    expect(addEntry).toHaveBeenCalledTimes(2);
    expect(guard()).toBe("armed");
    expect(rowNames()).toEqual(names);
    await act(async () => gate.resolve());
    await waitFor(() => expect(liveToast()).toHaveTextContent("Added Salmon bowl to the plan."));
    await armed();
    expect(addEntry).toHaveBeenCalledTimes(2);
  });
});
