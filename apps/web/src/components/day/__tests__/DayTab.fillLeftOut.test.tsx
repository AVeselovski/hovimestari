import { fakeAuth, TEST_USER } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries } from "@/lib/api/days";
import { planEntries } from "@/lib/api/entries";
import { getFillAlternatives, proposeFill } from "@/lib/api/fills";
import { getSuggestions } from "@/lib/api/gap";
import { getTargets } from "@/lib/api/targets";
import type { ListLeftOut } from "@hovimestari/types";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { button, dayGroup, fillSheet, fillWorld, nameOf, openFill, openSheet, propose, rowsOf } from "./fillHarness";
import { renderDay } from "./harness";
import { TODAY } from "./support";

// ---------------------------------------------------------------------------
// Fill days with something left out of the list, on the Day tab against the
// fake routes (fakeFills.ts), which propose and rank only what the stored
// choice keeps. The days view says what is left out, the proposal and the
// swap offer nothing left out, their empty notes say "listed", and a
// proposal built under a choice made on another device makes it the one in
// force. The world is in fillHarness.ts: Salmon bowl is the one Calori meal.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/fills", () => ({ proposeFill: jest.fn(), getFillAlternatives: jest.fn() }));
jest.mock("@/lib/api/settings", () => ({ updateSettings: jest.fn(), setListLeftOut: jest.fn() }));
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
  planEntries: jest.fn(),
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

function signedIn(listLeftOut: ListLeftOut = { kinds: [], sources: [] }): void {
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated", { user: { ...TEST_USER, listLeftOut } }));
}

beforeEach(() => {
  clockFrom(`${TODAY}T10:00:00Z`);
  setTestLocale("en-GB");
  signedIn();
  for (const fn of [
    getDay,
    getDaySummaries,
    getTargets,
    getSuggestions,
    proposeFill,
    getFillAlternatives,
    planEntries,
  ]) {
    jest.mocked(fn).mockReset();
  }
});

afterEach(() => jest.restoreAllMocks());

const leftOutLine = (root: HTMLElement): string | null =>
  root.querySelector("[data-left-out-line]")?.textContent ?? null;
const allNames = (sheet: HTMLElement): string[] =>
  [...sheet.querySelectorAll<HTMLElement>("[data-fill-row]")].map((row) => nameOf(row));

describe("Fill days with something left out", () => {
  it("says what is left out in the days view, and proposes and swaps nothing from it", async () => {
    const leftOut: ListLeftOut = { kinds: [], sources: ["Calori"] };
    signedIn(leftOut);
    const server = fillWorld();
    server.leftOut = leftOut;
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    expect(leftOutLine(sheet)).toBe("Left out: Calori.");
    // No control of its own: Filter on the Day tab changes it.
    expect(sheet.querySelector("[data-list-filter]")).toBeNull();

    const dates = ["2026-11-17", "2026-11-18"];
    const answer = await propose(sheet, dates);
    expect(answer.leftOut).toEqual(leftOut);
    const names = allNames(sheet);
    expect(names.length).toBeGreaterThan(0);
    expect(names).not.toContain("Salmon bowl");

    const row = rowsOf(sheet, TODAY)[0];
    fireEvent.click(within(row).getByRole("button", { name: `Swap ${nameOf(row)}` }));
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s?.querySelector("[data-swap-body]")).not.toBeNull();
      return s!;
    });
    await waitFor(() => expect(swapSheet.querySelectorAll("[data-swap-row]").length).toBeGreaterThan(0));
    const offered = [...swapSheet.querySelectorAll<HTMLElement>("[data-swap-row]")].map((r) => r.textContent ?? "");
    expect(offered.some((text) => text.includes("Salmon bowl"))).toBe(false);
  });

  it("says nothing listed fits on a day the listed items cannot fill, and nothing else listed fits in the swap", async () => {
    // Only the recipe is listed: Chicken curry.
    const leftOut: ListLeftOut = { kinds: ["saved_meal", "food"], sources: [] };
    signedIn(leftOut);
    const server = fillWorld();
    server.leftOut = leftOut;
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, ["2026-11-19"]);
    expect(allNames(sheet)).toEqual(["Chicken curry"]);

    const row = rowsOf(sheet, TODAY)[0];
    fireEvent.click(within(row).getByRole("button", { name: "Swap Chicken curry" }));
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s?.querySelector("[data-swap-body]")).not.toBeNull();
      return s!;
    });
    await within(swapSheet).findByText("Nothing else listed fits here.");
  });

  it("says nothing listed fits within the bound for a day it proposed nothing for", async () => {
    const leftOut: ListLeftOut = { kinds: ["recipe", "saved_meal"], sources: [] };
    signedIn(leftOut);
    const server = fillWorld();
    server.leftOut = leftOut;
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet);
    expect(dayGroup(sheet, TODAY).querySelector("[data-fill-note]")).toHaveTextContent(
      "Nothing listed fits within 2200 kcal for this day.",
    );
  });

  it("makes the choice a proposal was built under the one in force, on the Day tab and in the days view", async () => {
    const server = fillWorld();
    // Left out on another device. The list here comes from a server that does not say what it left out.
    server.leftOut = { kinds: [], sources: ["Calori"] };
    jest.mocked(getSuggestions).mockImplementation(async (date, includeOver) => {
      const old: Record<string, unknown> = { ...server.suggestions(date, includeOver) };
      delete old.leftOut;
      delete old.leftOutCount;
      return old as never;
    });
    renderDay();
    await screen.findByText("Quark");
    const section = document.querySelector<HTMLElement>("[data-gap-section]")!;
    await waitFor(() => expect(section.querySelectorAll("[data-gap-row]").length).toBeGreaterThan(0));
    expect(leftOutLine(section)).toBeNull();

    const sheet = await openFill();
    expect(leftOutLine(sheet)).toBeNull();
    await propose(sheet);
    expect(leftOutLine(section)).toBe("Left out: Calori.");
    expect(within(section).getByRole("button", { name: "Filter, 1 on", hidden: true })).toBeInTheDocument();

    fireEvent.click(button(fillSheet(), "Days"));
    await waitFor(() => expect(fillSheet().querySelector('[data-fill-view="days"]')).not.toBeNull());
    expect(leftOutLine(fillSheet())).toBe("Left out: Calori.");
  });

  it("keeps the choice a proposal brings back when a list cached under that choice says another", async () => {
    const server = fillWorld();
    // Another device left Calori out. The list read here under "nothing left out" says Calori, and is adopted.
    server.leftOut = { kinds: [], sources: ["Calori"] };
    renderDay();
    await screen.findByText("Quark");
    const section = document.querySelector<HTMLElement>("[data-gap-section]")!;
    const rowNamesIn = (): string[] =>
      [...section.querySelectorAll<HTMLElement>("[data-gap-row]")].map((row) => nameOf(row));
    await waitFor(() => expect(leftOutLine(section)).toBe("Left out: Calori."));
    expect(rowNamesIn()).not.toContain("Salmon bowl");

    // Then that device put Calori back. The proposal says so, and the list under "nothing left out" must be read again.
    server.leftOut = { kinds: [], sources: [] };
    const sheet = await openFill();
    const answer = await propose(sheet);
    expect(answer.leftOut).toEqual({ kinds: [], sources: [] });
    await waitFor(() => expect(rowNamesIn()).toContain("Salmon bowl"));
    expect(leftOutLine(section)).toBeNull();
    expect(within(section).getByRole("button", { name: "Filter", hidden: true })).toBeInTheDocument();
  });
});
