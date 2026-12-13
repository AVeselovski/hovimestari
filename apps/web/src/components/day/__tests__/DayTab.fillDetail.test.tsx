import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries } from "@/lib/api/days";
import { planEntries, removeEntries } from "@/lib/api/entries";
import { getFillAlternatives, proposeFill } from "@/lib/api/fills";
import { getTargets } from "@/lib/api/targets";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { createTranslator } from "next-intl";
import messages from "../../../../messages/en.json";
import { fakePropose } from "./fakeFills";
import {
  becomes,
  box,
  button,
  dayGroup,
  fillWorld,
  openFill,
  openSheet,
  planCalls,
  propose,
  resultOf,
  rowsOf,
  TOMORROW,
  WEDNESDAY,
} from "./fillHarness";
import { renderDay, type FakeDays } from "./harness";
import { mealEntry, TODAY } from "./support";

// ---------------------------------------------------------------------------
// Fill days on the Day tab: the lines a proposal reads with, what a screen
// reader hears, and where focus goes, against the fake fill routes, which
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

const FRIDAY = "2026-11-20";

/** Plans `kcal` and `protein` on `date` as one meal. */
function planOn(server: FakeDays, date: string, energyKcal: number, proteinG: number): void {
  server.entries.push(
    mealEntry("Planned meal", 1, { energyKcal, proteinG, carbsG: 100, fatG: 50 }, { date, status: "planned" }),
  );
}

describe("Fill days, the lines", () => {
  it("keeps each distance whole in the days, and says the within form aloud as the summary does", async () => {
    const server = fillWorld();
    planOn(server, WEDNESDAY, 2000, 100);
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const wednesday = sheet.querySelector<HTMLElement>(`[data-fill-day="${WEDNESDAY}"]`)!;
    expect([...wednesday.querySelectorAll(".whitespace-nowrap")].map((s) => s.textContent)).toEqual([
      "200\u00a0kcal to the upper bound ·",
      "40\u00a0g below the floor",
    ]);
    expect(within(wednesday).getByRole("checkbox")).toHaveAccessibleDescription(
      "Planned: In the range, 200\u00a0kcal to the upper bound. 40\u00a0g below the floor",
    );
  });

  it("names the macro of a distance of zero in the days, as the line has no label over each", async () => {
    const server = fillWorld();
    planOn(server, WEDNESDAY, 2200, 100);
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const wednesday = sheet.querySelector<HTMLElement>(`[data-fill-day="${WEDNESDAY}"]`)!;
    expect([...wednesday.querySelectorAll(".whitespace-nowrap")].map((s) => s.textContent)).toEqual([
      "Calories at the upper bound ·",
      "40\u00a0g below the floor",
    ]);
    expect(within(wednesday).getByRole("checkbox")).toHaveAccessibleDescription(
      "Planned: Calories at the upper bound. 40\u00a0g below the floor",
    );
  });

  it("keeps each distance whole in a day's result line", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    for (const date of [TODAY, TOMORROW]) {
      const result = dayGroup(sheet, date).querySelector<HTMLElement>("[data-fill-result]")!;
      const whole = [...result.querySelectorAll(".whitespace-nowrap")].map((s) => s.textContent ?? "");
      expect(whole).toHaveLength(2);
      expect(whole[0]).toMatch(/^\S+\u00a0kcal (?:to the upper bound|below the range|above the range) ·$/);
      expect(whole[1]).toMatch(/^\S+\u00a0g (?:to the upper bound|below the floor|above the range)\.$/);
      // The line reads as one sentence, the distances last.
      expect(result.textContent).toMatch(/^Planned becomes \S+ kcal · \S+ g\. /);
      expect(result.textContent!.endsWith(` ${whole.join(" ")}`)).toBe(true);
      // Shown and spoken come from one sentence: the catalog's, with the shown distances.
      const [, kcal, protein] = /^Planned becomes (\S+) kcal · (\S+) g\./.exec(result.textContent!)!;
      const positions = whole.join(" ").replace(/\.$/, "");
      expect(result.textContent).toBe(
        createTranslator({ locale: "en", messages, namespace: "day.fill" })("after", { kcal, protein, positions }),
      );
      // The room the line keeps is laid out the same way, so it holds whatever the line wraps to.
      const forms = [...result.closest("[data-reserved]")!.querySelectorAll(":scope > .invisible")];
      // Each macro's three forms at the longest distance and its form at zero: 4 by 4.
      expect(forms).toHaveLength(16);
      for (const form of forms) {
        expect([...form.querySelectorAll(".whitespace-nowrap")].map((s) => s.textContent)).toEqual([
          expect.stringMatching(/^(?:8888\u00a0kcal .+|Calories at the upper bound) ·$/),
          expect.stringMatching(/^(?:888\.8\u00a0g .+|Protein at the upper bound)\.$/),
        ]);
      }
    }
  });

  it("says when a proposal leaves a day open, and when nothing in the library fits, after the day's result", async () => {
    const server = fillWorld();
    planOn(server, WEDNESDAY, 2190, 20);
    planOn(server, FRIDAY, 1700, 10);
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    fireEvent.click(box(sheet, TODAY));
    fireEvent.click(box(sheet, FRIDAY));
    await propose(sheet, [WEDNESDAY]);

    const note = (date: string) => dayGroup(sheet, date).querySelector("[data-fill-note]");
    expect(note(WEDNESDAY)).toHaveTextContent("Nothing in your library fits within 2200 kcal for this day.");
    expect(rowsOf(sheet, FRIDAY).length).toBeGreaterThan(0);
    expect(note(FRIDAY)).toHaveTextContent("This proposal does not bring the day's plan to the floor and the range.");
    // The note is the day's last line, under its result.
    for (const date of [WEDNESDAY, FRIDAY]) {
      expect(dayGroup(sheet, date).lastElementChild).toBe(note(date));
      expect(note(date)!.previousElementSibling).toContainElement(
        dayGroup(sheet, date).querySelector("[data-fill-result]"),
      );
    }
  });

  it("says nothing was proposed when no day gets an item, and Add to plan sends nothing", async () => {
    const server = fillWorld();
    planOn(server, WEDNESDAY, 2190, 20);
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    fireEvent.click(box(sheet, TODAY));
    await propose(sheet, [WEDNESDAY]);
    expect(sheet.querySelector("[data-fill-count]")).toHaveTextContent(/^Nothing proposed for these days\.$/);
    const add = button(sheet, "Add to plan");
    expect(add).toBeDisabled();
    fireEvent.click(add);
    expect(planCalls()).toHaveLength(0);
  });

  it("shows a day whose targets went before the answer with its figures alone, and no note", async () => {
    const server = fillWorld();
    jest.mocked(proposeFill).mockImplementation(async (body) => {
      const answer = fakePropose(server, body);
      return { ...answer, days: answer.days.map((d) => ({ ...d, targets: null, items: [] })) };
    });
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet);
    const { figures } = server.day(TODAY).withPlan;
    expect(resultOf(sheet, TODAY)).toBe(becomes(figures.energyKcal, figures.proteinG));
    expect(dayGroup(sheet, TODAY).querySelector("[data-fill-note]")).toBeNull();
  });

  it("reads a day's result with the spoken distances", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    for (const date of [TODAY, TOMORROW]) {
      const shown = resultOf(sheet, date);
      const spoken = dayGroup(sheet, date).querySelector("[data-fill-result] + .sr-only")!.textContent ?? "";
      // The same sentence, each within form said with "In the range", and the two distances apart.
      expect(spoken).toBe(
        shown
          .replace(/ · (?=\S+\u00a0(?:kcal|g) (?:to|below|above) the)/, ". ")
          .replace(/(\S+\u00a0(?:kcal|g) to the upper bound)/g, "In the range, $1"),
      );
    }
  });
});

describe("Fill days, where focus goes", () => {
  it("puts focus on the first day's heading when a proposal arrives, and on the first box back on Days", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    await waitFor(() => expect(sheet.querySelector(`[data-fill-heading="${TODAY}"]`)).toHaveFocus());

    fireEvent.click(button(sheet, "Different proposal"));
    await waitFor(() => expect(jest.mocked(proposeFill)).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(sheet.querySelector(`[data-fill-heading="${TODAY}"]`)).toHaveFocus());

    fireEvent.click(button(sheet, "Days"));
    await waitFor(() => expect(box(sheet, TODAY)).toHaveFocus());
  });

  it("keeps the footer the same in both views: Different proposal sits in the proposal's first row", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const footer = () => sheet.querySelector("[data-form-error]")!.parentElement!;
    const shape = () => [...footer().querySelectorAll("button")].map((b) => b.className);
    const daysShape = shape();
    expect(sheet.querySelector("[data-footer-start]")).toBeNull();
    await propose(sheet);
    expect(shape()).toEqual(daysShape);
    expect(sheet.querySelector("[data-footer-start]")).toBeNull();
    const different = button(sheet, "Different proposal");
    expect(sheet.querySelector("[data-fill-proposal]")).toContainElement(different);
    expect(different.parentElement).toContainElement(button(sheet, "Days"));
  });

  it("closes only the swap sheet on Escape, and the fill sheet keeps its proposal", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet);
    const rows = rowsOf(sheet, TODAY).length;
    fireEvent.click(within(rowsOf(sheet, TODAY)[0]).getByRole("button", { name: /^Swap / }));
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s).not.toBe(sheet);
      return s!;
    });
    // Escape reaches the swap sheet alone. The fill sheet under it holds a
    // proposal, so it refuses a stray dismissal of its own as well.
    fireEvent.keyDown(swapSheet, { key: "Escape" });
    await waitFor(() => expect(openSheet()).toBe(sheet));
    expect(sheet).toHaveAttribute("data-open");
    expect(rowsOf(sheet, TODAY)).toHaveLength(rows);
  });
});
