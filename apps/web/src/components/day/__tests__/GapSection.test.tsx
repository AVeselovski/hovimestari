import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { deferred } from "@/__tests__/helpers/queryClient";
import { tap } from "@/__tests__/helpers/tap";
import { change } from "@/components/targets/__tests__/support";
import { useAuth } from "@/contexts/AuthContext";
import { ARM_DELAY_MS } from "@/hooks/usePressGuard";
import { getDay } from "@/lib/api/days";
import { addEntry } from "@/lib/api/entries";
import { getSuggestions } from "@/lib/api/gap";
import { addDays } from "@/lib/localDate";
import { queryKeys } from "@/lib/queryKeys";
import type { SuggestionList } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterLines, armed, meal, plusOf, rowBody, rowNames, section, timeout, world } from "./gapHarness";
import { FakeDays, liveToast, refused, renderDay, serve } from "./harness";
import { TODAY, estimateEntry, foodEntry } from "./support";

// "From your library" on the Day tab, against `FakeDays`, whose suggestions
// route runs the rule the server answers through.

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

describe("From your library, its states", () => {
  it("lists the fitting items by the rule, with the Planned line, the rule line and the box for what goes past the bound", async () => {
    const { server } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    // Protein is the open need: 48 g covers the most of it, then 45 g, then 20 g.
    expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]);
    const gap = server.day(TODAY).gap!;
    expect(within(section()).getByText(`Planned: ${gap.energyToUpperKcal} kcal to the upper bound.`)).toBeVisible();
    expect(within(section()).getByText(/^Your recipes, saved meals and favourite foods, in order/)).toBeVisible();
    expect(within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" })).not.toBeChecked();
    expect(rowBody("Chicken curry")).toHaveTextContent("1 serving");
    expect(rowBody("Salmon bowl")).toHaveTextContent("1 meal · Calori");
    const planned = server.day(TODAY).withPlan.figures;
    expect(rowBody("Chicken curry").querySelector("[data-gap-after]")).toHaveTextContent(
      `Planned becomes ${Math.round(planned.energyKcal + 620)} kcal · ${(planned.proteinG + 48).toFixed(1)} g`,
    );
  });

  it("starts the Planned line with ≈ when the plan holds an estimate, and renders no Planned line within the range", async () => {
    const server = new FakeDays([estimateEntry("Lunch out", { energyKcal: 900, proteinG: 40, carbsG: 80, fatG: 30 })]);
    serve(server);
    const view = renderDay();
    await screen.findByText(/^Planned: ≈1300 kcal to the upper bound\.$/);
    // Within the range the summary already says it all: the line is not there, and keeps no room.
    server.entries.push(foodEntry("Dinner", 1700, { basis: { energyKcal: 70, proteinG: 2, carbsG: 5, fatG: 3 } }));
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.day(TODAY) }));
    await waitFor(() => expect(section().querySelector("[data-gap-planned]")).toBeNull());
  });

  it("gives the Planned line's calories to a tenth, as the summary gives its distance", async () => {
    // Equal bounds of 2000.3 kcal and 2000 planned: 0.3 kcal below the range. In whole calories the
    // line would say 0 kcal to the upper bound while the summary says 0.3 kcal below the range.
    const server = new FakeDays([
      foodEntry("Dinner", 100, { basis: { energyKcal: 2000, proteinG: 100, carbsG: 5, fatG: 3 } }),
    ]);
    server.changes = [change("2026-01-01", [2000.3, 2000.3], [140, 180])];
    serve(server);
    renderDay();
    await waitFor(() => expect(section().querySelector("[data-gap-planned]")).not.toBeNull());
    expect(section().querySelector("[data-gap-planned]")).toHaveTextContent(
      /^Planned: 0\.3 kcal to the upper bound\.$/,
    );
    expect(screen.getAllByText("0.3 kcal below the range").length).toBeGreaterThan(0);
  });

  it("says a day at or past the floor and the lower bound is, with no rule line and no rows", async () => {
    const server = new FakeDays([
      foodEntry("Big day", 2000, { basis: { energyKcal: 100, proteinG: 8, carbsG: 5, fatG: 3 } }),
    ]);
    serve(server);
    renderDay();
    await within(await screen.findByRole("region", { name: "From your library" })).findByText(
      "Planned is at or past the protein floor and the lower calorie bound.",
    );
    expect(section().querySelector("[data-gap-planned]")).toBeNull();
    expect(section().querySelector("[data-gap-row]")).toBeNull();
    expect(within(section()).queryByText(/^Your recipes, saved meals and favourite foods, in order/)).toBeNull();
    // It shows no list, so it reads none.
    expect(jest.mocked(getSuggestions).mock.calls.some(([date]) => date === TODAY)).toBe(false);
  });

  it("says where the library shows when it holds nothing", async () => {
    serve(new FakeDays([foodEntry("Quark", 250)]));
    renderDay();
    await within(await screen.findByRole("region", { name: "From your library" })).findByText(
      "Your recipes, saved meals and the favourite foods you have eaten show here.",
    );
    expect(within(section()).queryByRole("checkbox")).toBeNull();
  });

  it("says when everything goes past the bound, and the box lists it under its own heading", async () => {
    const { server, pizza } = world();
    server.recipeSummaries = [];
    for (const id of [...server.meals.keys()]) if (id !== pizza.id) server.meals.delete(id);
    renderDay();
    await within(await screen.findByRole("region", { name: "From your library" })).findByText(
      "Everything in your library would take the plan past 2200 kcal.",
    );
    fireEvent.click(within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" }));
    await within(section()).findByRole("heading", { name: "Past 2200 kcal" });
    expect(rowNames()).toEqual(["Pizza"]);
  });

  it("shows the rule line and three empty rows while the list loads, then the rows, with nothing above it moving", async () => {
    world();
    const list = deferred<SuggestionList>();
    jest.mocked(getSuggestions).mockReturnValueOnce(list.promise);
    renderDay();
    const region = await screen.findByRole("region", { name: "From your library" });
    expect(region.querySelector("[data-gap-loading]")).not.toBeNull();
    expect(within(region).getByText(/^Your recipes, saved meals and favourite foods, in order/)).toBeVisible();
    // What sits above the section is the same element before and after the list lands.
    const entries = document.querySelector("li[data-entry-id]");
    await act(async () => list.resolve(await currentList(TODAY, false)));
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    expect(document.querySelector("li[data-entry-id]")).toBe(entries);
  });

  it("says the list did not load, and Try again reads it again", async () => {
    world();
    jest.mocked(getSuggestions).mockRejectedValueOnce(refused(500, "internal"));
    renderDay();
    const region = await screen.findByRole("region", { name: "From your library" });
    await within(region).findByText("The list did not load.");
    fireEvent.click(within(region).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(rowNames()).toHaveLength(3));
  });

  it("is not on a past day", async () => {
    world();
    mockSearch = new URLSearchParams(`date=${addDays(TODAY, -1)}`);
    renderDay();
    await screen.findByText("Nothing logged.");
    expect(screen.queryByRole("region", { name: "From your library" })).toBeNull();
  });

  it("shows five rows, and Show 15 more shows the rest in place, with focus on the first it revealed", async () => {
    const { server } = world();
    for (let i = 0; i < 17; i += 1) {
      const m = meal(`Snack ${String(i).padStart(2, "0")}`, 100, 10);
      server.meals.set(m.id, m);
    }
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(5));
    const firstFive = rowNames();
    fireEvent.click(within(section()).getByRole("button", { name: "Show 15 more" }));
    expect(rowNames()).toHaveLength(20);
    expect(rowNames().slice(0, 5)).toEqual(firstFive);
    expect(document.activeElement).toBe(section().querySelectorAll("[data-gap-row]")[5]);
  });
});

/** The fake's answer for `date` as the server would give it now. */
async function currentList(date: string, includeOver: boolean): Promise<SuggestionList> {
  const impl = jest.mocked(getSuggestions).getMockImplementation()!;
  return impl(date, includeOver);
}

describe("From your library, its +", () => {
  it("adds the item as planned on today, says so with Undo, and the new entry shows above the section", async () => {
    const { bowl } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    tap(plusOf("Salmon bowl"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Added Salmon bowl to the plan."));
    expect(jest.mocked(addEntry).mock.calls[0][0]).toMatchObject({
      kind: "saved_meal",
      savedMealId: bowl.id,
      count: 1,
      date: TODAY,
      status: "planned",
    });
    expect(within(liveToast()).getByRole("button", { name: "Undo" })).toBeInTheDocument();
    await waitFor(() =>
      expect([...document.querySelectorAll("li[data-entry-id]")].map((li) => li.textContent)).toEqual([
        expect.stringContaining("Quark"),
        expect.stringContaining("Salmon bowl"),
      ]),
    );
  });

  it("takes no press from the press of + until the new list has rendered and settled, then takes them again", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    const add = deferred<Awaited<ReturnType<typeof addEntry>>>();
    const real = jest.mocked(addEntry).getMockImplementation()!;
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      const answer = await real(body);
      await add.promise;
      return answer;
    });
    const list = deferred<SuggestionList>();
    const listImpl = jest.mocked(getSuggestions).getMockImplementation()!;
    jest.mocked(getSuggestions).mockImplementationOnce(async (date, over) => {
      await list.promise;
      return listImpl(date, over);
    });

    tap(plusOf("Egg salad"));
    // The add is out: a second tap aimed at a row lands on nothing.
    expect(tap(rowBody("Chicken curry")).defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Chicken curry" })).toBeNull();

    // The day answers with the new entry, the list has not: still nothing, and no figure from the old plan shows.
    await act(async () => add.resolve(undefined as never));
    await waitFor(() => expect(document.querySelectorAll("li[data-entry-id]")).toHaveLength(2));
    expect(afterLines().every((line) => line === "")).toBe(true);
    expect(tap(rowBody("Chicken curry")).defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Chicken curry" })).toBeNull();
    // Well past the delay, the list is still on its way: the old rows still take nothing.
    await act(() => new Promise((r) => setTimeout(r, ARM_DELAY_MS + 300)));
    expect(afterLines().every((line) => line === "")).toBe(true);
    expect(section().querySelector('[data-press-guard="waiting"]')).not.toBeNull();
    expect(tap(rowBody("Chicken curry")).defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Chicken curry" })).toBeNull();

    // The list for the new plan lands and settles: presses count again.
    await act(async () => list.resolve(undefined as never));
    await waitFor(() => expect(afterLines().every((line) => line.startsWith("Planned becomes"))).toBe(true));
    await armed();
    expect(tap(rowBody("Chicken curry")).defaultPrevented).toBe(false);
    expect(await screen.findByRole("dialog", { name: "Chicken curry" })).toBeInTheDocument();
  });

  it("takes presses again at once when the add fails, and says why in the toast", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    jest.mocked(addEntry).mockRejectedValueOnce(refused(400, "entry_count_invalid"));
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(liveToast()).not.toHaveTextContent(""));
    expect(section().querySelector('[data-press-guard="armed"]')).not.toBeNull();
    expect(tap(rowBody("Chicken curry")).defaultPrevented).toBe(false);
    expect(await screen.findByRole("dialog", { name: "Chicken curry" })).toBeInTheDocument();
  });

  it("says an add that could not confirm in the toast, and Try again sends the same id", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    jest.mocked(addEntry).mockRejectedValueOnce(timeout());
    tap(plusOf("Egg salad"));
    await waitFor(() =>
      expect(liveToast()).toHaveTextContent("Could not confirm. Check your connection and try again."),
    );
    fireEvent.click(within(liveToast()).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Added Egg salad to the plan."));
    const sent = jest.mocked(addEntry).mock.calls.map((c) => c[0].id);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toBe(sent[0]);
  });

  it("says an add the server faulted on could not save, and Try again sends the same id, which applies once", async () => {
    const { server } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    // The add lands, then the server faults before it answers.
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      server.add(body);
      throw refused(500, "internal_error");
    });
    tap(plusOf("Egg salad"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Could not save. Try again."));
    expect(liveToast()).not.toHaveTextContent("Could not confirm");
    fireEvent.click(within(liveToast()).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Egg salad is already in the plan."));
    const sent = jest.mocked(addEntry).mock.calls.map((c) => c[0].id);
    expect(sent).toHaveLength(2);
    expect(sent[1]).toBe(sent[0]);
    expect(server.day(TODAY).entries.filter((e) => e.name === "Egg salad")).toHaveLength(1);
  });

  it("drops a row whose item is gone and reads the list again", async () => {
    const { server, bowl } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    server.meals.delete(bowl.id);
    const reads = jest.mocked(getSuggestions).mock.calls.length;
    tap(plusOf("Salmon bowl"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("This saved meal is no longer available."));
    expect(rowNames()).not.toContain("Salmon bowl");
    await waitFor(() => expect(jest.mocked(getSuggestions).mock.calls.length).toBeGreaterThan(reads));
  });
});

describe("From your library, between states", () => {
  it("holds the rows' order for the same plan, changing a row in place, and replaces them for a new plan", async () => {
    const { server } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    const before = rowNames();
    const impl = jest.mocked(getSuggestions).getMockImplementation()!;
    // The same plan answered in another order, with a recipe renamed meanwhile.
    jest.mocked(getSuggestions).mockImplementation(async (date, over) => {
      const list = await impl(date, over);
      const suggestions = [...list.suggestions]
        .reverse()
        .map((s) => (s.kind === "recipe" ? { ...s, recipe: { ...s.recipe, name: "Curry" } } : s));
      return { ...list, suggestions };
    });
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(rowNames()[0]).toBe("Curry"));
    expect(rowNames()).toEqual(["Curry", ...before.slice(1)]);

    // A new plan: the list's own order, in one render.
    server.entries.push(foodEntry("Snack", 100));
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.day(TODAY) }));
    await waitFor(() => expect(rowNames()).toEqual(["Egg salad", "Salmon bowl", "Curry"]));
  });

  it("takes a tap at once when it opens with its list already read, as on coming back from another tab", async () => {
    world();
    const first = renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    first.unmount();
    renderDay(first.client);
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    expect(tap(rowBody("Salmon bowl")).defaultPrevented).toBe(false);
    expect(await screen.findByRole("dialog", { name: "Salmon bowl" })).toBeInTheDocument();
  });

  it("holds presses for a moment when its rows arrive after it opens", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    expect(tap(rowBody("Salmon bowl")).defaultPrevented).toBe(true);
    expect(screen.queryByRole("dialog", { name: "Salmon bowl" })).toBeNull();
    await armed();
    expect(tap(rowBody("Salmon bowl")).defaultPrevented).toBe(false);
  });

  it("keeps the fitting rows on screen while the rows past the bound load, and the box stays ticked", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    const before = rowNames();
    const over = deferred<SuggestionList>();
    const impl = jest.mocked(getSuggestions).getMockImplementation()!;
    jest.mocked(getSuggestions).mockImplementationOnce(async (date, includeOver) => {
      const list = await impl(date, includeOver);
      await over.promise;
      return list;
    });
    const box = within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" });
    fireEvent.click(box);
    expect(rowNames()).toEqual(before);
    expect(box).toBeChecked();
    await act(async () => over.resolve(undefined as never));
    await within(section()).findByRole("heading", { name: "Past 2200 kcal" });
    expect(rowNames()).toEqual([...before, "Pizza"]);
    expect(within(section()).getByRole("checkbox", { name: "Include what goes past 2200 kcal" })).toBeChecked();
  });
});

describe("From your library, a row's body", () => {
  it("opens the log sheet on the item, with its amount and Planned chosen, and Log adds it as planned", async () => {
    const { bowl } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    tap(rowBody("Salmon bowl"));
    const dialog = await screen.findByRole("dialog", { name: "Salmon bowl" });
    expect(within(dialog).getByRole<HTMLInputElement>("textbox", { name: /meals|Amount/i }).value).toBe("1");
    expect(within(dialog).getByRole("radio", { name: "Planned" })).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Add to plan" })).toBeInTheDocument());
    // Wait out the view's hold on a press that came from a row, as the log sheet's views do.
    await new Promise((r) => setTimeout(r, 600));
    fireEvent.click(within(dialog).getByRole("button", { name: "Add to plan" }));
    await waitFor(() => expect(jest.mocked(addEntry)).toHaveBeenCalled());
    expect(jest.mocked(addEntry).mock.calls[0][0]).toMatchObject({
      savedMealId: bowl.id,
      date: TODAY,
      status: "planned",
    });
  });

  it("goes Back to the search from the item's view", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await armed();
    tap(rowBody("Salmon bowl"));
    const dialog = await screen.findByRole("dialog", { name: "Salmon bowl" });
    fireEvent.click(within(dialog).getByRole("button", { name: "Back" }));
    await waitFor(() => expect(screen.getByRole("dialog", { name: "Log food" })).toBeInTheDocument());
  });
});

describe("From your library, reading ahead", () => {
  it("reads the list for tomorrow once the day is on screen, and none for a past day", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await waitFor(() =>
      expect(jest.mocked(getSuggestions).mock.calls.map((c) => [c[0], c[1]])).toContainEqual([
        addDays(TODAY, 1),
        false,
      ]),
    );
    expect(jest.mocked(getSuggestions).mock.calls.some((c) => c[0] === addDays(TODAY, -1))).toBe(false);
  });
  it("reads none ahead for a tomorrow whose plan already closes its gap", async () => {
    const { server } = world();
    const tomorrow = addDays(TODAY, 1);
    server.entries.push(
      foodEntry("Big day", 2000, {
        date: tomorrow,
        status: "planned",
        basis: { energyKcal: 100, proteinG: 8, carbsG: 5, fatG: 3 },
      }),
    );
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    await waitFor(() => expect(getDay).toHaveBeenCalledWith(tomorrow, expect.anything()));
    await act(async () => {});
    expect(jest.mocked(getSuggestions).mock.calls.some((c) => c[0] === tomorrow)).toBe(false);
  });
});
