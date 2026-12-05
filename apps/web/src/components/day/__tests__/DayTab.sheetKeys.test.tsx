import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries } from "@/lib/api/days";
import { copyEntries, removeEntries } from "@/lib/api/entries";
import { getFood } from "@/lib/api/foods";
import { getTargets } from "@/lib/api/targets";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FakeDays, renderDay, rowOf, serve } from "./harness";
import { TODAY, foodEntry } from "./support";

// ---------------------------------------------------------------------------
// The Day tab's three sheets, Week, Copy and an entry's sheet, are siblings
// keyed by their open, and each stays mounted with its last open after it
// closes. Two opens that shared a key made React mix the sheets up: in a
// browser, the entry's sheet and then Copy left a Copy sheet that Escape and
// a press outside did not close. Every order of the three is tried here, and
// each sheet must be the only one open and close on Escape.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
// "From your library" reads the fake's own list (`serve()`).
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn().mockResolvedValue({ items: [] }) }));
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
  copyEntries: jest.fn(),
  removeEntries: jest.fn(),
}));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/foods", () => ({
  getFood: jest.fn(),
  searchFoods: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

beforeEach(() => {
  clockFrom(`${TODAY}T10:00:00Z`);
  setTestLocale("en-GB");
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, getDaySummaries, getTargets, getFood, copyEntries, removeEntries]) {
    jest.mocked(fn).mockReset();
  }
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});

afterEach(() => jest.restoreAllMocks());

type SheetName = "week" | "copy" | "entry";

const openDialogs = (): HTMLElement[] => [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-open]')];

const openers: Record<SheetName, () => HTMLElement> = {
  week: () => screen.getByRole("button", { name: "Week" }),
  copy: () => within(document.querySelector<HTMLElement>("[data-entries-head]")!).getByRole("button", { name: "Copy" }),
  entry: () => within(rowOf("Oats")).getByRole("button", { name: /^Oats/ }),
};

/** What each sheet is called, so the one open can be told apart from the others. */
const names: Record<SheetName, RegExp> = {
  week: /^16 to 22 Nov$/,
  copy: /^Copy entries$/,
  entry: /^Oats$/,
};

const orders: SheetName[][] = [
  ["week", "copy", "entry"],
  ["week", "entry", "copy"],
  ["copy", "week", "entry"],
  ["copy", "entry", "week"],
  ["entry", "week", "copy"],
  ["entry", "copy", "week"],
];

describe("DayTab, its three sheets one after another", () => {
  it.each(orders)("%s, %s, %s: each is the only sheet open, and Escape closes it", async (...order) => {
    serve(new FakeDays([foodEntry("Oats", 80), foodEntry("Quark", 250, { status: "planned" })]));
    renderDay();
    await screen.findByText("Quark");
    await waitFor(() => expect(openers.copy()).not.toHaveAttribute("aria-disabled"));

    for (const name of order) {
      fireEvent.click(openers[name]());
      await waitFor(() => expect(openDialogs()).toHaveLength(1));
      await act(async () => {});
      const open = openDialogs();
      expect(open).toHaveLength(1);
      expect(open[0]).toHaveAccessibleName(names[name]);

      fireEvent.keyDown(document.activeElement ?? open[0]!, { key: "Escape" });
      await waitFor(() => expect(openDialogs()).toHaveLength(0));
    }
  });
});
