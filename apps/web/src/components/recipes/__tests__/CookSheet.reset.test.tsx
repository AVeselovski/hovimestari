import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { createTestQueryClient, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { viewHoldPassed } from "@/__tests__/sheet";
import { FakeDays, serve } from "@/components/day/__tests__/fakeDays";
import { TODAY, recipeEntry } from "@/components/day/__tests__/support";
import { detailOf, fineliFood } from "@/components/foods/__tests__/support";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useEntryActions } from "@/hooks/useEntryActions";
import { TodayContext, type TodayState } from "@/hooks/useToday";
import { createCook } from "@/lib/api/cooks";
import { getDay } from "@/lib/api/days";
import { getFavouriteFoods, getFood, getOwnFoods, searchFoods } from "@/lib/api/foods";
import type { Entry, Recipe } from "@hovimestari/types";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactElement } from "react";
import { CookSheet, type CookSheetProps } from "../CookSheet";
import { FakeCooks, serveCooks } from "./cookServer";
import { EGG, FETA, OIL, TOMATO, food, shakshuka } from "./recipeFixtures";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";

// ---------------------------------------------------------------------------
// Reset on a changed line of the batch sheet, with the real entry actions,
// against the fake days, recipe and batch servers. The app's today is Monday 16
// November 2026, the clock runs from noon that day, and dates and figures
// format as a British phone.
//
// The fake batch server computes a batch's figures with the shared
// functions the sheet uses, so "the figures shown equal the server's" here
// means the sheet reads the same lines and servings into them as the request
// carries. That the web and the real server agree is shown by the browser
// walk against the real backend, not by this suite. jsdom lays nothing out
// either: what holds a row's height here is the row keeping every line it
// showed and its row classes, and the heights themselves are measured in the
// browser.
// ---------------------------------------------------------------------------

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/" }));
jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/cooks", () => ({ createCook: jest.fn() }));
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn().mockResolvedValue({ items: [] }) }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn().mockResolvedValue({ meals: [] }),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  deleteSavedMeal: jest.fn(),
}));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/entries", () => ({
  addEntry: jest.fn(),
  setEntriesStatus: jest.fn(),
  patchEntry: jest.fn(),
  removeEntry: jest.fn(),
  restoreEntry: jest.fn(),
  copyEntries: jest.fn(),
  removeEntries: jest.fn(),
}));
jest.mock("@/lib/api/foods", () => ({
  searchFoods: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
  getFood: jest.fn(),
  createFood: jest.fn(),
  updateFood: jest.fn(),
  deleteFood: jest.fn(),
  setFavourite: jest.fn(),
  lookupBarcode: jest.fn(),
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

jest.setTimeout(20_000);

const TODAY_STATE: TodayState = { today: TODAY, holding: false, confirm: "fresh", unconfirmed: false, retry: () => {} };
const SPINACH = food("Pinaatti", { energyKcal: 20.1, proteinG: 2.4, carbsG: 0.6, fatG: 0.4 });
const ALL = [EGG, TOMATO, FETA, OIL, SPINACH];
const summaries = ALL.map((f) => fineliFood(f.name, { id: f.id, per100g: f.per100g }));

let recipe: Recipe;
let days: FakeDays;
let recipes: FakeRecipes;
let cooks: FakeCooks;
let onClose: jest.Mock;
let onSaved: jest.Mock;

/** A plain entry of the recipe, as its day answers it. */
function serving(date: string, servings = 1, overrides: Partial<Entry> = {}): Entry {
  return recipeEntry("Shakshuka", servings, recipe.basis, {
    date,
    status: "planned",
    recipe: { id: recipe.id, archived: false, deleted: false },
    ...overrides,
  });
}

beforeEach(() => {
  clockFrom(`${TODAY}T12:00:00Z`);
  setTestLocale("en-GB");
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  jest.mocked(searchFoods).mockImplementation(async (q) => ({
    foods: summaries.filter((f) => f.name.toLowerCase().includes(q.toLowerCase())),
    near: [],
  }));
  jest.mocked(getFavouriteFoods).mockResolvedValue({ foods: [] });
  jest.mocked(getOwnFoods).mockResolvedValue({ foods: [] });
  jest.mocked(getFood).mockImplementation(async (id) => detailOf(summaries.find((f) => f.id === id)!));
  recipe = shakshuka();
  recipes = serveRecipes(new FakeRecipes([recipe], ALL));
  onClose = jest.fn();
  onSaved = jest.fn();
  serveDays([]);
});
afterEach(() => jest.restoreAllMocks());

/** Puts `entries` on the fake days server and the batch server over it. */
function serveDays(entries: Entry[]): void {
  days = new FakeDays(entries);
  serve(days, { recipes: false });
  cooks = serveCooks(days, recipes);
}

function Host(props: Partial<CookSheetProps>): ReactElement {
  const actions = useEntryActions(null);
  return (
    <CookSheet
      open
      returnFocusTo={null}
      onClose={onClose}
      onSaved={onSaved}
      recipe={recipe}
      day={TODAY}
      actions={actions}
      {...props}
    />
  );
}

function sheetIn(props: Partial<CookSheetProps>, today: TodayState = TODAY_STATE): ReactElement {
  return (
    <QueryClientProvider client={registerTestQueryClient(createTestQueryClient())}>
      <TodayContext.Provider value={today}>
        <ToastProvider>
          <Host {...props} />
          <ToastRegion />
        </ToastProvider>
      </TodayContext.Provider>
    </QueryClientProvider>
  );
}

/** Renders the sheet and waits for the days it reads for the other planned servings. */
async function renderSheet(props: Partial<CookSheetProps> = {}, today?: TodayState): Promise<void> {
  render(sheetIn(props, today));
  await waitFor(() => expect(getDay).toHaveBeenCalledTimes(7));
  // The answers reach the sheet a task later.
  await act(() => new Promise((r) => setTimeout(r, 20)));
}

/** The sheet's dialog, read from the DOM, so it is found under the picker too. */
const sheet = () => document.querySelector("[data-cook-ingredients]")!.closest<HTMLElement>('[role="dialog"]')!;
const picker = () =>
  document.querySelector<HTMLElement>("[data-status-line]")!.closest<HTMLElement>('[role="dialog"]')!;
const settle = () => act(() => new Promise((r) => setTimeout(r, 400)));
const logButton = () => within(sheet()).getByRole("button", { name: "Log" });
const items = () => [...sheet().querySelectorAll<HTMLElement>("[data-ingredient-rows] li")];
/** The slot at a row's end: the arrow's, Put back's or Reset's. */
const trailSlot = (li: HTMLElement) => li.querySelector<HTMLElement>("[data-row-trail]")!;
const row = (name: RegExp) => within(sheet()).getByRole("button", { name });
const figureCells = () =>
  [...sheet().querySelectorAll("[data-recipe-figures] tbody tr")].map((tr) =>
    [...tr.querySelectorAll("td")].map((td) => td.textContent!.replace(/ /g, " ")),
  );

/** Changes a line's amount through the picker. */
async function changeAmount(name: RegExp, amount: string): Promise<void> {
  fireEvent.click(row(name));
  fireEvent.change(await within(picker()).findByRole("textbox", { name: "Amount" }), { target: { value: amount } });
  await viewHoldPassed(picker);
  fireEvent.click(within(picker()).getByRole("button", { name: "Save" }));
  await act(async () => {});
}

/** Leaves a recipe's line out through the picker. */
async function leaveOut(name: RegExp): Promise<void> {
  fireEvent.click(row(name));
  const leave = await within(picker()).findByRole("button", { name: "Leave out" });
  await viewHoldPassed(picker);
  fireEvent.click(leave);
  await act(async () => {});
}

/** Adds a food through the picker and closes it. */
async function addIngredient(query: string, name: RegExp, amount: string): Promise<void> {
  fireEvent.click(within(sheet()).getByRole("button", { name: "Add ingredient" }));
  fireEvent.change(await within(picker()).findByLabelText("Search foods"), { target: { value: query } });
  await settle();
  fireEvent.click(await within(picker()).findByRole("button", { name }));
  await viewHoldPassed(picker);
  fireEvent.change(within(picker()).getByRole("textbox", { name: "Amount" }), { target: { value: amount } });
  fireEvent.click(within(picker()).getByRole("button", { name: "Add" }));
  await act(async () => {});
  fireEvent.click(within(picker()).getByRole("button", { name: "Done" }));
  await act(async () => {});
}

async function log(): Promise<void> {
  fireEvent.click(logButton());
  await act(async () => {});
}

/** The row of the line named `name`, by its name's text. */
const itemOf = (name: RegExp) => items().find((li) => name.test(li.querySelector("span.block")?.textContent ?? ""))!;
const resetOf = (name: string) => within(sheet()).queryByRole("button", { name: `Reset ${name} to the recipe` });
const putBackOf = (name: string) => within(sheet()).queryByRole("button", { name: `Put back ${name}` });
/** Each row's text, its mark line, whether its slot holds the arrow, and its buttons' names, in the list's order. */
const shape = () =>
  items().map((li) => ({
    text: li.textContent!.replace(/\u00a0/g, " "),
    mark: li.querySelector("[data-line-mark]")?.textContent?.replace(/\u00a0/g, " ") ?? null,
    arrow: li.querySelector("[data-row-main] [data-row-trail] svg") !== null,
    buttons: within(li)
      .getAllByRole("button")
      .map((b) => b.getAttribute("aria-label") ?? b.textContent),
    // The slot's width and edge, whole tokens: the arrow's, Reset's and Put back's are one.
    slot: trailSlot(li)
      .className.split(/\s+/)
      .filter((c) => /^(w|shrink|pr)-/.test(c)),
  }));

/** Opens a line's picker and types a note into it, then saves. */
async function changeNote(name: RegExp, note: string): Promise<void> {
  fireEvent.click(row(name));
  fireEvent.change(await within(picker()).findByRole("textbox", { name: "Note" }), { target: { value: note } });
  await viewHoldPassed(picker);
  fireEvent.click(within(picker()).getByRole("button", { name: "Save" }));
  await act(async () => {});
}

describe("CookSheet: Reset a changed line", () => {
  it("puts a changed line back to the row it had before the change, in its place, and sends nothing", async () => {
    const entry = serving(TODAY);
    serveDays([entry]);
    await renderSheet({ entry });
    const before = shape();
    const figures = figureCells();
    expect(resetOf("Feta")).toBeNull();

    await changeAmount(/^Feta/, "100");
    const changed = shape();
    // Only the feta's row changed: the rows above and under it read as they did.
    expect(changed.filter((_, i) => i !== 2)).toEqual(before.filter((_, i) => i !== 2));
    expect(changed[2].mark).toBe("Changed. Recipe: 60 g");
    expect(changed[2].arrow).toBe(false);
    const reset = resetOf("Feta")!;
    expect(reset).toHaveTextContent(/^Reset$/);
    // Reset takes the arrow's slot, one width in both forms.
    expect(changed[2].slot).toEqual(before[2].slot);
    expect(figureCells()).not.toEqual(figures);

    fireEvent.click(reset);
    // The same rows in the same order, the feta's as it was: its amount, no mark, the arrow, no Reset.
    expect(shape()).toEqual(before);
    expect(itemOf(/^Feta/).querySelector("[data-line-mark]")).toBeNull();
    expect(resetOf("Feta")).toBeNull();
    expect(figureCells()).toEqual(figures);
    expect(createCook).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps the line's body a button that opens the line, with Reset beside it", async () => {
    await renderSheet({ entry: serving(TODAY) });
    await changeAmount(/^Feta/, "100");
    const feta = itemOf(/^Feta/);
    expect(within(feta).getAllByRole("button")).toHaveLength(2);
    fireEvent.click(row(/^Feta/));
    expect(await within(picker()).findByRole("textbox", { name: "Amount" })).toHaveValue("100");
  });

  it("lets the batch log as the recipe has it after a Reset", async () => {
    const entry = serving(TODAY);
    serveDays([entry]);
    await renderSheet({ entry });
    await changeAmount(/^Feta/, "100");
    fireEvent.click(resetOf("Feta")!);
    await log();
    const sent = cooks.created[0].lines[2];
    expect(sent).toMatchObject({ foodId: FETA.id, amount: { grams: 60 }, fromLineId: recipe.lines[2].id });
  });

  it("shows only Put back on a changed line left out, and Reset again once it is put back with its change", async () => {
    await renderSheet({ entry: serving(TODAY) });
    await changeAmount(/^Feta/, "100");
    await leaveOut(/^Feta/);
    expect(putBackOf("Feta")).not.toBeNull();
    expect(resetOf("Feta")).toBeNull();
    expect(within(itemOf(/^Feta/)).getAllByRole("button")).toHaveLength(1);
    // Put back stands in the same slot Reset stood in, of the same width.
    expect(trailSlot(itemOf(/^Feta/))).toBe(putBackOf("Feta"));
    expect(shape()[2].slot).toEqual(["w-[calc(--spacing(17)+var(--row-bleed-r))]", "shrink-0", "pr-(--row-bleed-r)"]);

    fireEvent.click(putBackOf("Feta")!);
    expect(itemOf(/^Feta/).querySelector("[data-line-mark]")).toHaveTextContent("Changed. Recipe: 60 g");
    expect(resetOf("Feta")).not.toBeNull();
    expect(putBackOf("Feta")).toBeNull();
    // Focus finds the row by its attribute, which is on the body in every form with one: not on Reset.
    expect(row(/^Feta/)).toHaveFocus();
  });

  it("puts focus on a changed line's body when the server refuses that line", async () => {
    const entry = serving(TODAY);
    serveDays([entry]);
    await renderSheet({ entry });
    await changeAmount(/^Feta/, "100");
    // The feta is the third line sent: the server's index is 2.
    cooks.refuseNext = refusedAt(404, "food_not_found", 2);
    await log();
    const feta = row(/^Feta/);
    expect(feta).toHaveAttribute("aria-invalid", "true");
    expect(resetOf("Feta")).not.toBeNull();
    expect(feta).toHaveFocus();
  });

  it("offers no Reset on a line the batch added", async () => {
    await renderSheet({ entry: serving(TODAY) });
    await addIngredient("pinaatti", /^Pinaatti/, "80");
    expect(itemOf(/^Pinaatti/).querySelector("[data-line-mark]")).toHaveTextContent("Added");
    expect(resetOf("Pinaatti")).toBeNull();
    expect(itemOf(/^Pinaatti/).querySelector("[data-row-main] [data-row-trail] svg")).not.toBeNull();
  });

  it("offers no Reset and no mark on a line whose note alone changed", async () => {
    await renderSheet({ entry: serving(TODAY) });
    const before = shape();
    await changeNote(/^Feta/, "crumbled");
    expect(itemOf(/^Feta/)).toHaveTextContent("crumbled");
    expect(itemOf(/^Feta/).querySelector("[data-line-mark]")).toBeNull();
    expect(resetOf("Feta")).toBeNull();
    expect(shape()[2].arrow).toBe(before[2].arrow);
  });

  it("returns focus to the line's body after its picker saves a change", async () => {
    await renderSheet({ entry: serving(TODAY) });
    const body = row(/^Feta/);
    await changeAmount(/^Feta/, "100");
    // The picker has closed on Save, and its line is now a changed line with Reset.
    await waitFor(() => expect(document.querySelector("[data-status-line]")).toBeNull());
    expect(resetOf("Feta")).not.toBeNull();
    // The body stayed the same button through the change, so the picker's opener is still on screen.
    expect(row(/^Feta/)).toBe(body);
    await waitFor(() => expect(body).toHaveFocus());
  });

  it("puts focus on the line's body after Reset from the keyboard", async () => {
    await renderSheet({ entry: serving(TODAY) });
    await changeAmount(/^Feta/, "100");
    await waitFor(() => expect(document.querySelector("[data-status-line]")).toBeNull());
    const user = userEvent.setup();
    resetOf("Feta")!.focus();
    await user.keyboard("{Enter}");
    expect(resetOf("Feta")).toBeNull();
    expect(row(/^Feta/)).toHaveFocus();
  });
});
