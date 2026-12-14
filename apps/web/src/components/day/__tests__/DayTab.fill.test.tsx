import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { fineliFood } from "@/components/foods/__tests__/support";
import { refusal } from "@/components/targets/__tests__/support";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries } from "@/lib/api/days";
import { planEntries, removeEntries } from "@/lib/api/entries";
import { getFillAlternatives, proposeFill } from "@/lib/api/fills";
import { getTargets } from "@/lib/api/targets";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import {
  becomes,
  box,
  button,
  dayGroup,
  fillButton,
  fillSheet,
  fillWorld,
  footerLine,
  nameOf,
  openFill,
  openSheet,
  propose,
  repeatOf,
  resultOf,
  rowsOf,
  SUNDAY,
  sundayWithoutTargets,
  THURSDAY,
  TOMORROW,
  WEDNESDAY,
} from "./fillHarness";
import { meal } from "./gapHarness";
import { renderDay } from "./harness";
import { TODAY } from "./support";

// ---------------------------------------------------------------------------
// Fill days on the Day tab: the days, the proposal and the swap sheet stacked on it, against the fake fill routes, which
// propose, rank and plan through the functions the server answers with
// (fakeFills.ts). The app's today is Monday 16 November 2026, the clock runs
// from noon that day, and dates format as a British phone. The world is in
// fillHarness.ts.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/fills", () => ({ proposeFill: jest.fn(), getFillAlternatives: jest.fn() }));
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

beforeEach(() => {
  clockFrom(`${TODAY}T10:00:00Z`);
  setTestLocale("en-GB");
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [
    getDay,
    getDaySummaries,
    getTargets,
    proposeFill,
    getFillAlternatives,
    planEntries,
    removeEntries,
  ]) {
    jest.mocked(fn).mockReset();
  }
});

afterEach(() => jest.restoreAllMocks());

describe("Fill days, the days", () => {
  it("sits in the section's heading row and opens on the shown day and the six after it", async () => {
    const server = fillWorld();
    sundayWithoutTargets(server);
    renderDay();
    await screen.findByText("Quark");
    expect(fillButton()).toHaveAttribute("aria-haspopup", "dialog");
    const sheet = await openFill();

    const days = [...sheet.querySelectorAll<HTMLElement>("[data-fill-day]")];
    expect(days.map((d) => d.dataset.fillDay)).toEqual([
      TODAY,
      TOMORROW,
      WEDNESDAY,
      THURSDAY,
      "2026-11-20",
      "2026-11-21",
      SUNDAY,
    ]);
    expect(within(days[0]).getByRole("checkbox")).toHaveAccessibleName("Today");
    expect(within(days[1]).getByRole("checkbox")).toHaveAccessibleName("Tomorrow");
    expect(within(days[2]).getByRole("checkbox")).toHaveAccessibleName("Wed 18 Nov");

    // The shown day is ticked. The others wait for a tick.
    expect(box(sheet, TODAY)).toBeChecked();
    expect(box(sheet, TOMORROW)).not.toBeChecked();
    expect(box(sheet, TOMORROW)).toBeEnabled();
    // Each fillable day's line: its planned distances, in the summary's words.
    expect(days[0]).toHaveTextContent("TodayPlanned: 1752 kcal below the range · 108.9 g below the floor");
    expect(within(days[0]).getByRole("checkbox")).toHaveAttribute("aria-describedby");
    // A day at the floor and range, and a day without targets: no box to tick, and a phrase.
    expect(box(sheet, THURSDAY)).toBeDisabled();
    expect(days[3]).toHaveTextContent("Planned: at the floor and range");
    expect(box(sheet, SUNDAY)).toBeDisabled();
    expect(days[6]).toHaveTextContent("No targets");
  });

  it("puts focus back on Fill days when it closes", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    fireEvent.click(button(sheet, "Cancel"));
    await waitFor(() => expect(openSheet()).toBeNull());
    expect(fillButton()).toHaveFocus();
  });

  it("is unavailable while the app asks for today, and a press then opens nothing", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    await waitFor(() => expect(fillButton()).not.toHaveAttribute("aria-disabled"));
    // The device's date runs a day ahead, and the ask it starts gets no answer: writes hold.
    clockFrom(`${TOMORROW}T12:00:00Z`);
    jest.mocked(getTargets).mockReturnValue(new Promise(() => {}));
    act(() => void window.dispatchEvent(new Event("pageshow")));
    await waitFor(() => expect(fillButton()).toHaveAttribute("aria-disabled", "true"));
    // Still a button in the heading row, still reachable, still named for its sheet.
    expect(fillButton()).toBeEnabled();
    fireEvent.click(fillButton());
    await act(async () => {});
    expect(openSheet()).toBeNull();
    expect(proposeFill).not.toHaveBeenCalled();
  });

  it("asks for a day when none is ticked, and sends nothing", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    fireEvent.click(box(sheet, TODAY));
    fireEvent.click(button(sheet, "Propose"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("Choose at least one day."));
    expect(proposeFill).not.toHaveBeenCalled();
    expect(box(sheet, TODAY)).toHaveAttribute("aria-invalid", "true");
    expect(box(sheet, TODAY)).toHaveFocus();
  });

  it("says the proposal did not load when the server has no fill routes, and stays on the days", async () => {
    fillWorld();
    jest.mocked(proposeFill).mockRejectedValue(refusal(404, "not_found"));
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    fireEvent.click(button(sheet, "Propose"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("The proposal did not load."));
    expect(sheet.querySelector('[data-fill-view="days"]')).not.toBeNull();
    expect(box(sheet, TODAY)).toBeChecked();
    // The tab is as it was.
    expect(screen.getByText("Quark")).toBeInTheDocument();
  });
});

describe("Fill days, the proposal", () => {
  it("shows each day's items and the planned reading they make, from the server's answer", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const answer = await propose(sheet, [TOMORROW]);
    expect(proposeFill).toHaveBeenCalledWith({ dates: [TODAY, TOMORROW], shownBefore: [] });

    for (const day of answer.days) {
      expect(rowsOf(sheet, day.date).map(nameOf)).toEqual(
        day.items.map((i) =>
          i.kind === "recipe" ? i.recipe.name : i.kind === "saved_meal" ? i.meal.name : i.food.name,
        ),
      );
      expect(resultOf(sheet, day.date)).toContain(becomes(day.after.figures.energyKcal, day.after.figures.proteinG));
    }
    const entries = answer.days.reduce((n, d) => n + d.items.length, 0);
    expect(sheet.querySelector("[data-fill-count]")).toHaveTextContent(`${entries} planned entries for 2 days.`);
  });

  it("recomputes a day when an item is removed, and moves focus to the next row's remove button", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const answer = await propose(sheet);
    const today = answer.days[0];
    expect(today.items.length).toBeGreaterThan(1);

    const [first, second] = rowsOf(sheet, TODAY);
    const removed = today.items[0];
    fireEvent.click(within(first).getByRole("button", { name: `Remove ${nameOf(first)} from the proposal` }));
    await waitFor(() => expect(rowsOf(sheet, TODAY)).toHaveLength(today.items.length - 1));
    // The planned reading: what the server started from, with the items left, added by hand.
    const kcal = today.after.figures.energyKcal - removed.figures.energyKcal;
    const protein = Math.round((today.after.figures.proteinG - removed.figures.proteinG) * 10) / 10;
    expect(resultOf(sheet, TODAY)).toContain(becomes(kcal, protein));
    // The row under it is the same row, and its remove button holds focus.
    expect(rowsOf(sheet, TODAY)[0]).toBe(second);
    await waitFor(() => expect(within(second).getByRole("button", { name: /^Remove / })).toHaveFocus());
  });

  it("swaps an item in place for an alternative, recomputes the day, and puts focus back on Swap", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const answer = await propose(sheet);
    const today = answer.days[0];
    const row = rowsOf(sheet, TODAY)[0];
    const name = nameOf(row);
    const swap = within(row).getByRole("button", { name: `Swap ${name}` });
    fireEvent.click(swap);

    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s).toHaveAccessibleName(`Instead of ${name}`);
      return s!;
    });
    await waitFor(() => expect(swapSheet.querySelectorAll("[data-swap-row]").length).toBeGreaterThan(0));
    expect(getFillAlternatives).toHaveBeenCalledWith(
      expect.objectContaining({ date: TODAY, replace: { kind: today.items[0].kind, id: expect.any(String) } }),
    );
    const { alternatives } = await jest.mocked(getFillAlternatives).mock.results[0].value;
    const pick = alternatives[0];
    fireEvent.click(swapSheet.querySelector<HTMLElement>("[data-swap-row]")!);

    await waitFor(() => expect(openSheet()).toBe(sheet));
    // The same row, its slot kept, now the alternative.
    expect(rowsOf(sheet, TODAY)[0]).toBe(row);
    const kcal = today.after.figures.energyKcal - today.items[0].figures.energyKcal + pick.figures.energyKcal;
    const protein =
      Math.round((today.after.figures.proteinG - today.items[0].figures.proteinG + pick.figures.proteinG) * 10) / 10;
    expect(resultOf(sheet, TODAY)).toContain(becomes(kcal, protein));
    await waitFor(() => expect(within(row).getByRole("button", { name: /^Swap / })).toHaveFocus());
  });

  it("says when a recipe is also proposed on another day, and stops once it is not", async () => {
    const server = fillWorld();
    // A library of one recipe and one small meal, so the recipe is on every day.
    server.meals.clear();
    const egg = meal("Egg salad", 300, 20);
    server.meals.set(egg.id, egg);
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);

    const curry = (date: string) => rowsOf(sheet, date).find((r) => nameOf(r) === "Chicken curry")!;
    expect(repeatOf(curry(TODAY))).toBe("Also proposed for tomorrow.");
    expect(repeatOf(curry(TOMORROW))).toBe("Also proposed for today.");

    for (const row of rowsOf(sheet, TOMORROW).filter((r) => nameOf(r) === "Chicken curry")) {
      fireEvent.click(within(row).getByRole("button", { name: "Remove Chicken curry from the proposal" }));
    }
    await waitFor(() => expect(repeatOf(curry(TODAY))).toBe(""));
  });

  it("says when a saved meal or a food is also proposed on another day, as for a recipe, and stops once it is not", async () => {
    const server = fillWorld();
    // A library of one small meal and one favourite food, so both are on every day.
    server.recipeSummaries = [];
    server.meals.clear();
    const egg = meal("Egg salad", 300, 20);
    server.meals.set(egg.id, egg);
    const rahka = { ...fineliFood("Rahka"), isFavourite: true, lastAmount: { grams: 250, portion: null } };
    server.favourites = [rahka];
    server.foods.set(rahka.id, rahka);
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);

    const row = (date: string, name: string) => rowsOf(sheet, date).find((r) => nameOf(r) === name)!;
    for (const name of ["Egg salad", "Rahka"]) {
      expect(repeatOf(row(TODAY, name))).toBe("Also proposed for tomorrow.");
      expect(repeatOf(row(TOMORROW, name))).toBe("Also proposed for today.");
    }

    fireEvent.click(
      within(row(TOMORROW, "Egg salad")).getByRole("button", { name: "Remove Egg salad from the proposal" }),
    );
    await waitFor(() => expect(repeatOf(row(TODAY, "Egg salad"))).toBe(""));
    expect(repeatOf(row(TODAY, "Rahka"))).toBe("Also proposed for tomorrow.");
  });

  it("sends every item shown so far as shownBefore for a different proposal", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const first = await propose(sheet, [TOMORROW]);
    fireEvent.click(button(sheet, "Different proposal"));
    await waitFor(() => expect(proposeFill).toHaveBeenCalledTimes(2));
    const shown = first.days.flatMap((d) =>
      d.items.map((i) => ({
        kind: i.kind,
        id: i.kind === "recipe" ? i.recipe.id : i.kind === "saved_meal" ? i.meal.id : i.food.id,
        date: d.date,
      })),
    );
    const sent = jest.mocked(proposeFill).mock.calls[1][0];
    expect(sent.dates).toEqual([TODAY, TOMORROW]);
    expect(sent.shownBefore).toEqual(expect.arrayContaining(shown));
    expect(sent.shownBefore).toHaveLength(shown.length);
  });
});

describe("Fill days, the swap sheet over it", () => {
  it("keeps the fill sheet open while the swap sheet is on top", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet);
    const row = rowsOf(sheet, TODAY)[0];
    fireEvent.click(within(row).getByRole("button", { name: /^Swap / }));
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s).not.toBe(sheet);
      return s!;
    });
    // The fill sheet's own Cancel, which the swap sheet covers on screen.
    fireEvent.click(within(sheet).getAllByRole("button", { name: "Cancel", hidden: true })[0]);
    fireEvent.keyDown(sheet, { key: "Escape" });
    expect(sheet).toHaveAttribute("data-open");
    // Cancel on the swap sheet closes it alone.
    fireEvent.click(within(swapSheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(openSheet()).toBe(sheet));
    expect(fillSheet()).toBe(sheet);
  });
});

describe("Fill days, between states", () => {
  /**
   * What could move `target`: every element of the body before it, with its
   * classes, and the forms each held line keeps the room of (its invisible
   * copies). jsdom lays nothing out, so an element that keeps its offset is
   * one with nothing above it that changed, except a held line, which may
   * only gain forms: it keeps the room of every form it held. The words a
   * held line shows are left out, since it keeps that room whatever it says.
   * The browser measurement checks the offsets themselves.
   */
  function above(sheet: HTMLElement, target: Element): { structure: string[]; held: string[][] } {
    const body = sheet.querySelector<HTMLElement>("[data-sheet-body]")!;
    const before = [...body.querySelectorAll("*")].filter(
      (el) => el.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING && !el.contains(target),
    );
    const isForm = (el: Element) =>
      el.getAttribute("aria-hidden") === "true" && el.parentElement?.hasAttribute("data-reserved") === true;
    return {
      // A leaf with words or without: an empty line keeps no room unless it is held.
      structure: before
        .filter((el) => !isForm(el))
        .map(
          (el) =>
            `${el.tagName} ${el.getAttribute("class") ?? ""}${el.children.length === 0 && !el.closest("[data-reserved]") ? (el.textContent ? " (words)" : " (empty)") : ""}`,
        ),
      held: before
        .filter((el) => el.hasAttribute("data-reserved"))
        .map((el) => [...el.children].filter(isForm).map((f) => f.textContent ?? "")),
    };
  }

  /** Nothing above changed, and each held line keeps every form it held. */
  function expectHeld(before: ReturnType<typeof above>, after: ReturnType<typeof above>): void {
    expect(after.structure).toEqual(before.structure);
    expect(after.held).toHaveLength(before.held.length);
    before.held.forEach((forms, i) => expect(after.held[i]).toEqual(expect.arrayContaining(forms)));
  }

  const heading = (sheet: HTMLElement, date: string) => sheet.querySelector(`[data-fill-heading="${date}"]`)!;

  it("moves nothing above a removed row, and nothing above a swapped row or its day's rows when the day's note comes", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW, WEDNESDAY]);

    // A removal on Wednesday: nothing above the row, Wednesday's heading included, changes.
    const last = rowsOf(sheet, WEDNESDAY).at(-1)!;
    const headings = () => [TOMORROW, WEDNESDAY].map((date) => above(sheet, heading(sheet, date)));
    const start = headings();
    const aboveLast = above(sheet, last);
    fireEvent.click(within(last).getByRole("button", { name: /^Remove / }));
    await waitFor(() => expect(last.isConnected).toBe(false));
    headings().forEach((now, i) => expectHeld(start[i], now));
    const next = rowsOf(sheet, WEDNESDAY).at(-1);
    if (next) expect(above(sheet, next).structure.length).toBeLessThan(aboveLast.structure.length);

    // A swap on today that leaves today short of its floor: the row changes
    // in place, and today's note comes after its result, so nothing above
    // today's rows or the swapped row moves.
    expect(dayGroup(sheet, TODAY).querySelector("[data-fill-note]")).toBeNull();
    const row = rowsOf(sheet, TODAY)[0];
    const aboveRow = above(sheet, row);
    const aboveRows = above(sheet, dayGroup(sheet, TODAY).querySelector("[data-fill-rows]")!);
    fireEvent.click(within(row).getByRole("button", { name: /^Swap / }));
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s).not.toBe(sheet);
      expect(s!.querySelector("[data-swap-row]")).not.toBeNull();
      return s!;
    });
    fireEvent.click(swapSheet.querySelector<HTMLElement>("[data-swap-row]")!);
    await waitFor(() => expect(openSheet()).toBe(sheet));
    expect(row.isConnected).toBe(true);
    expect(dayGroup(sheet, TODAY).querySelector("[data-fill-note]")).toHaveTextContent(
      "This proposal does not bring the day's plan to the floor and the range.",
    );
    expectHeld(aboveRow, above(sheet, row));
    expectHeld(aboveRows, above(sheet, dayGroup(sheet, TODAY).querySelector("[data-fill-rows]")!));
  });
});
