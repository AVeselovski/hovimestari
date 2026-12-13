import { fakeAuth } from "@/__tests__/helpers/auth";
import { renderDay, rowNames, seededClient } from "@/components/day/__tests__/harness";
import { refusedAt } from "@/components/recipes/__tests__/recipeServer";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { addEntry, removeEntry } from "@/lib/api/entries";
import { getFavouriteFoods, getFood, getOwnFoods } from "@/lib/api/foods";
import { getRecents } from "@/lib/api/log";
import { addDays } from "@/lib/localDate";
import { STALE } from "@/lib/queryClient";
import type { AddEntryBody } from "@hovimestari/types";
import type { QueryClient } from "@tanstack/react-query";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { TODAY, favouritesOf, logWorld, openLogSheet, ownFoods, plus, statusLine, timeout } from "./logHarness";

// The log sheet's "+" when its add was already there: a press after a lost
// answer replays the add, the toast says so plainly and offers Log another
// (or Plan another), from the real Day tab, against a fake that answers an
// add as the server does (components/day/__tests__/harness.tsx).

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
// "From your library" reads the fake's own list (`serve()`).
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn().mockResolvedValue({ recipes: [] }) }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn().mockResolvedValue({ meals: [] }),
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
let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => "/",
}));

let world: ReturnType<typeof logWorld>;
beforeEach(() => {
  searchParams = new URLSearchParams();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, addEntry, removeEntry, getRecents, getFavouriteFoods, getOwnFoods, getFood]) {
    jest.mocked(fn).mockReset();
  }
  world = logWorld();
  jest.mocked(getFavouriteFoods).mockResolvedValue(favouritesOf(world));
  jest.mocked(getOwnFoods).mockResolvedValue(ownFoods());
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});

/** A client with the app's freshness (`makeQueryClient`): a read is fresh for 30 seconds. */
function appClient(): QueryClient {
  const client = seededClient();
  client.setDefaultOptions({ queries: { ...client.getDefaultOptions().queries, staleTime: STALE.live } });
  return client;
}

const sent = (): AddEntryBody[] => jest.mocked(addEntry).mock.calls.map(([body]) => body);
const QUARK_AGAIN = "Log Quark again, 250 g";

describe("The log sheet's '+' replayed", () => {
  it("says a replay plainly, and Log another adds again with a fresh id", async () => {
    // The first press landed and its answer was lost: the second press replays it.
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      world.server.add(body);
      throw timeout();
    });
    renderDay(appClient());
    await openLogSheet();
    fireEvent.click(plus(QUARK_AGAIN));
    await waitFor(() => expect(statusLine()).toHaveTextContent("Could not confirm."));
    fireEvent.click(plus(QUARK_AGAIN));
    await screen.findByText("Already logged Quark.");
    expect(sent()[1].id).toBe(sent()[0].id);
    fireEvent.click(screen.getByRole("button", { name: "Log another" }));
    await screen.findByText("Logged Quark, 250 g.");
    expect(sent()[2].id).not.toBe(sent()[0].id);
    expect(rowNames()).toEqual(["Oats", "Quark", "Quark"]);
  });

  it("says Log another could not save on a server fault, and Try again resends its id", async () => {
    // The first press landed and its answer was lost: the second press replays it.
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      world.server.add(body);
      throw timeout();
    });
    renderDay(appClient());
    await openLogSheet();
    fireEvent.click(plus(QUARK_AGAIN));
    await waitFor(() => expect(statusLine()).toHaveTextContent("Could not confirm."));
    fireEvent.click(plus(QUARK_AGAIN));
    await screen.findByText("Already logged Quark.");
    // Log another meets a server fault.
    jest.mocked(addEntry).mockRejectedValueOnce(refusedAt(500, "internal_error"));
    fireEvent.click(screen.getByRole("button", { name: "Log another" }));
    await screen.findByText("Could not save. Try again.");
    expect(sent()).toHaveLength(3);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Logged Quark, 250 g.");
    expect(sent()).toHaveLength(4);
    expect(sent()[3].id).toBe(sent()[2].id);
    expect(sent()[2].id).not.toBe(sent()[0].id);
  });

  it("says when the replayed add was removed since, and offers to log another", async () => {
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      world.server.add(body);
      world.server.remove(body.id);
      throw timeout();
    });
    renderDay(appClient());
    await openLogSheet();
    fireEvent.click(plus(QUARK_AGAIN));
    await waitFor(() => expect(statusLine()).toHaveTextContent("Could not confirm."));
    fireEvent.click(plus(QUARK_AGAIN));
    await screen.findByText("This was removed. Log another?");
    fireEvent.click(screen.getByRole("button", { name: "Log another" }));
    await screen.findByText("Logged Quark, 250 g.");
  });

  it("plans on a future day, and a replay there says the item is already in the plan", async () => {
    const tomorrow = addDays(TODAY, 1);
    searchParams = new URLSearchParams(`date=${tomorrow}`);
    jest.mocked(addEntry).mockImplementationOnce(async (body) => {
      world.server.add(body);
      throw timeout();
    });
    renderDay(appClient());
    await openLogSheet(/^Add to plan$/);
    expect(statusLine()).toHaveTextContent("Planning for tomorrow");
    fireEvent.click(plus("Plan Quark, 250 g"));
    await waitFor(() => expect(statusLine()).toHaveTextContent("Could not confirm."));
    fireEvent.click(plus("Plan Quark, 250 g"));
    await screen.findByText("Quark is already in the plan.");
    expect(sent()[0]).toMatchObject({ date: tomorrow, status: "planned" });
    fireEvent.click(screen.getByRole("button", { name: "Plan another" }));
    await screen.findByText("Added Quark to the plan.");
    expect(sent()[2]).toMatchObject({ date: tomorrow, status: "planned" });
  });
});
