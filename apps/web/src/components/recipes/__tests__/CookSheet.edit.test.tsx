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
import { updateEntryCook } from "@/lib/api/cooks";
import { getDay } from "@/lib/api/days";
import { getFavouriteFoods, getFood, getOwnFoods, searchFoods } from "@/lib/api/foods";
import { OfflineError } from "@/lib/failure";
import { formatKcal, formatMacroGrams } from "@/lib/foodFormat";
import { entryFigures, type Cook, type CookBody, type Entry, type Figures, type Recipe } from "@hovimestari/types";
import { QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { CookSheet, type CookSheetProps } from "../CookSheet";
import { draftLineOf, lineBodyOf } from "../recipeDraft";
import { FakeCooks, serveCooks } from "./cookServer";
import { EGG, FETA, OIL, TOMATO, food, shakshuka } from "./recipeFixtures";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";

// ---------------------------------------------------------------------------
// The batch sheet changing the batch of one entry, on its own, with the real entry
// actions, against the fake days, recipe and batch servers. The batch is
// logged through the fake first, so the sheet opens on a batch as the
// server answers it, from today's serving of it unless a test says otherwise. The app's today is Monday 16 November 2026, the clock
// runs from noon that day, and dates and figures format as a British phone.
// ---------------------------------------------------------------------------

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/" }));
jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/cooks", () => ({ createCook: jest.fn(), getCook: jest.fn(), updateEntryCook: jest.fn() }));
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

const SATURDAY = "2026-11-14";
const TOMORROW = "2026-11-17";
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
let onLogged: jest.Mock;

/** A plain entry of the recipe, as its day answers it. */
function serving(date: string, overrides: Partial<Entry> = {}): Entry {
  return recipeEntry("Shakshuka", 1, recipe.basis, {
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
  onLogged = jest.fn();
});
afterEach(() => jest.restoreAllMocks());

/**
 * Logs a batch made on Saturday through the fake, as the server holds it:
 * the feta at 120 g, the oil left out and 80 g of spinach added, giving 3,
 * with one serving eaten today and one planned tomorrow, unless `options` say otherwise.
 */
function logged(options: { entries?: Entry[]; asWritten?: boolean; lines?: CookBody["lines"] } = {}): Cook {
  const entries = options.entries ?? [serving(TODAY, { status: "eaten" }), serving(TOMORROW)];
  days = new FakeDays(entries);
  serve(days, { recipes: false });
  cooks = serveCooks(days, recipes);
  const line = (i: number) => ({ ...lineBodyOf(draftLineOf(recipe.lines[i], true)), fromLineId: recipe.lines[i].id });
  const spinach = {
    id: "5a0b0c0d-0000-4000-8000-0000000000b1",
    counted: true,
    foodId: SPINACH.id,
    amount: { grams: 80 },
    written: null,
    note: null,
    fromLineId: null,
  };
  const lines =
    options.lines ??
    (options.asWritten
      ? [0, 1, 2, 3, 4].map(line)
      : [line(0), line(1), { ...line(2), amount: { grams: 120 } }, line(4), spinach]);
  const id = "5a0b0c0d-0000-4000-8000-0000000000c1";
  cooks.create({
    id,
    recipeId: recipe.id,
    date: SATURDAY,
    servings: options.asWritten ? 2 : 3,
    lines,
    attach: entries.map((e) => e.id),
    add: [],
    attachStatus: [],
  } as CookBody);
  return cooks.get(id);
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
      onLogged={(announce) => {
        onLogged();
        announce();
      }}
      {...props}
    />
  );
}

async function renderEdit(cook: Cook, entry: Entry = cook.entries[0]): Promise<void> {
  render(
    <QueryClientProvider client={registerTestQueryClient(createTestQueryClient())}>
      <TodayContext.Provider value={TODAY_STATE}>
        <ToastProvider>
          <Host edit={{ cook, entry }} />
          <ToastRegion />
        </ToastProvider>
      </TodayContext.Provider>
    </QueryClientProvider>,
  );
  await act(() => new Promise((r) => setTimeout(r, 20)));
}

const sheet = () => document.querySelector("[data-cook-ingredients]")!.closest<HTMLElement>('[role="dialog"]')!;
const picker = () =>
  document.querySelector<HTMLElement>("[data-status-line]")!.closest<HTMLElement>('[role="dialog"]')!;
const input = (label: string) => within(sheet()).getByLabelText(label, { selector: "input" }) as HTMLInputElement;
const items = () => [...sheet().querySelectorAll<HTMLElement>("[data-ingredient-rows] li")];
const marks = () =>
  items().map((li) => li.querySelector("[data-line-mark]")?.textContent?.replace(/\u00a0/g, " ") ?? null);
const row = (name: RegExp) => within(sheet()).getByRole("button", { name });
const figureCells = () =>
  [...sheet().querySelectorAll("[data-recipe-figures] tbody tr")].map((tr) =>
    [...tr.querySelectorAll("td")].map((td) => td.textContent!.replace(/ /g, " ")),
  );
const cellsOf = (perServing: Figures, whole: Figures) => [
  [`${formatKcal(perServing.energyKcal)} kcal`, `${formatKcal(whole.energyKcal)} kcal`],
  [`${formatMacroGrams(perServing.proteinG)} g`, `${formatMacroGrams(whole.proteinG)} g`],
  [`${formatMacroGrams(perServing.carbsG)} g`, `${formatMacroGrams(whole.carbsG)} g`],
  [`${formatMacroGrams(perServing.fatG)} g`, `${formatMacroGrams(whole.fatG)} g`],
];
const saveButton = () => within(sheet()).getByRole("button", { name: "Save" });
const footer = () => sheet().querySelector("[data-sheet-footer]")!;
const footerLine = () => footer().querySelector<HTMLElement>("[data-form-error]")!;
const toastText = () => document.querySelector("[data-toast]")?.textContent ?? null;

async function changeAmount(name: RegExp, amount: string): Promise<void> {
  fireEvent.click(row(name));
  fireEvent.change(await within(picker()).findByRole("textbox", { name: "Amount" }), { target: { value: amount } });
  await viewHoldPassed(picker);
  fireEvent.click(within(picker()).getByRole("button", { name: "Save" }));
  await act(async () => {});
}

/** Adds a food through the picker and closes it. */
async function addIngredient(query: string, name: RegExp, amount: string): Promise<void> {
  fireEvent.click(within(sheet()).getByRole("button", { name: "Add ingredient" }));
  fireEvent.change(await within(picker()).findByLabelText("Search foods"), { target: { value: query } });
  await act(() => new Promise((r) => setTimeout(r, 400)));
  fireEvent.click(await within(picker()).findByRole("button", { name }));
  await viewHoldPassed(picker);
  fireEvent.change(within(picker()).getByRole("textbox", { name: "Amount" }), { target: { value: amount } });
  fireEvent.click(within(picker()).getByRole("button", { name: "Add" }));
  await act(async () => {});
  fireEvent.click(within(picker()).getByRole("button", { name: "Done" }));
  await act(async () => {});
}

async function save(): Promise<void> {
  fireEvent.click(saveButton());
  await act(async () => {});
}

describe("CookSheet, changing a logged batch", () => {
  it("opens on the batch: its day, its servings, its own lines with their marks and its figures, and says nothing of other servings", async () => {
    const cook = logged();
    await renderEdit(cook);
    expect(sheet()).toHaveAccessibleName("A batch of Shakshuka");
    expect(input("Made on")).toHaveValue(SATURDAY);
    expect(input("It gave")).toHaveValue("3");
    expect(within(sheet()).getByText("The recipe makes 2.")).toBeInTheDocument();
    // The recipe's lines in their order, the oil left out in its place, the spinach the batch added after them.
    expect(items().map((li) => li.textContent)).toEqual([
      expect.stringMatching(/^Kananmuna/),
      expect.stringMatching(/^Tomaattimurska/),
      expect.stringMatching(/^Feta/),
      expect.stringMatching(/^Left out\. Oliiviöljy/),
      expect.stringMatching(/^Salt/),
      expect.stringMatching(/^Pinaatti/),
    ]);
    expect(marks()).toEqual([null, null, "Changed. Recipe: 60 g", null, null, "Added"]);
    expect(within(items()[3]).getByRole("button", { name: /^Put back/ })).toBeInTheDocument();
    // The figures are the batch's own before anything changes.
    expect(figureCells()).toEqual(cellsOf(cook.perServing, cook.whole));
    // Two servings came from the batch. The sheet lists neither, attaches none and puts no line above Save.
    expect(cook.entries).toHaveLength(2);
    expect(within(sheet()).queryByText("Servings from this batch")).toBeNull();
    expect(sheet().querySelector("[data-cook-servings]")).toBeNull();
    expect(within(sheet()).queryByRole("button", { name: "Add servings on another day" })).toBeNull();
    // Figures is the last section, with no empty block after it.
    expect(sheet().querySelector("form")!.lastElementChild!.querySelector("[data-recipe-figures]")).not.toBeNull();
    expect(footerLine()).toBeEmptyDOMElement();
    expect(saveButton()).not.toHaveAttribute("aria-describedby");
    // No day is read for other planned servings: the edit attaches none.
    expect(getDay).not.toHaveBeenCalled();
    expect(saveButton()).not.toHaveAttribute("aria-disabled");
  });

  it("starts a batch made as written with no mark", async () => {
    await renderEdit(logged({ asWritten: true }));
    expect(marks()).toEqual([null, null, null, null, null]);
    expect(input("It gave")).toHaveValue("2");
  });

  it("saves the batch whole in one request for the entry it opened from, and no other serving of it changes", async () => {
    const cook = logged();
    const [eaten, planned] = JSON.parse(JSON.stringify(days.entries)) as Entry[];
    const batchBefore = cooks.get(cook.id);
    // Opened from tomorrow's serving: neither the batch's first nor the eaten one.
    await renderEdit(cook, cook.entries[1]);
    await changeAmount(/^Feta/, "150");
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    await save();
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
    expect(updateEntryCook).toHaveBeenCalledTimes(1);
    const [entryId, body] = jest.mocked(updateEntryCook).mock.calls[0];
    expect(entryId).toBe(planned.id);
    expect(body.date).toBe(SATURDAY);
    expect(body.servings).toBe(4);
    expect(body.lines.map((l) => [l.id, l.fromLineId])).toEqual(cook.lines.map((l) => [l.id, l.fromLineId]));
    expect(body.lines[2]).toMatchObject({ amount: { grams: 150 } });
    // The entry is on a batch of its own with the new figures.
    const now = days.entries.find((e) => e.id === planned.id)!;
    expect(now.cook!.id).not.toBe(cook.id);
    expect(now.figures).toEqual(entryFigures(cooks.get(now.cook!.id).basis, { per: "serving", count: 1 }));
    expect(now.figures).not.toEqual(planned.figures);
    // The other serving and the batch it came from are as they were.
    expect(days.entries.find((e) => e.id === eaten.id)).toEqual(eaten);
    expect(cooks.get(cook.id)).toEqual({ ...batchBefore, entries: [eaten] });
    expect(onSaved).toHaveBeenCalledTimes(1);
    expect(toastText()).toBe("Saved the batch of Shakshuka.");
    expect(within(document.querySelector<HTMLElement>("[data-toast]")!).queryByRole("button")).toBeNull();
    // The answer's day went into the cache: nothing was read for it.
    expect(getDay).not.toHaveBeenCalled();
  });

  it("sends the stored lines back field for field when only Made on changes, a line whose recipe line is gone included", async () => {
    const line = (i: number) => ({ ...lineBodyOf(draftLineOf(recipe.lines[i], true)), fromLineId: recipe.lines[i].id });
    const cook = logged({
      lines: [
        {
          id: "5a0b0c0d-0000-4000-8000-0000000000b1",
          counted: true,
          foodId: SPINACH.id,
          amount: { grams: 80 },
          written: null,
          note: null,
          fromLineId: null,
        },
        { ...line(2), amount: { grams: 120 }, note: "crumbled" } as CookBody["lines"][number],
        line(0),
        { ...line(1), fromLineId: "5a0b0c0d-0000-4000-8000-0000000000d1" },
      ],
    });
    await renderEdit(cook);
    // The feta's values change on the server: a save that recomputed the batch would show it.
    const feta = recipes.foods.get(FETA.id)!;
    recipes.foods.set(FETA.id, { ...feta, per100g: { ...feta.per100g, energyKcal: feta.per100g.energyKcal * 2 } });
    fireEvent.change(input("Made on"), { target: { value: "2026-11-13" } });
    await save();
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
    const [, body] = jest.mocked(updateEntryCook).mock.calls[0];
    expect(body.date).toBe("2026-11-13");
    expect(body.servings).toBe(cook.servings);
    // Each stored line, in its stored order, as the body carries it.
    const stored = [...cook.lines]
      .sort((a, b) => a.position - b.position)
      .map((l) =>
        l.counted
          ? {
              counted: true,
              id: l.id,
              foodId: l.food!.id,
              amount: l.portion ? { portionId: l.portion.id, count: l.portion.count } : { grams: l.grams },
              written: l.written,
              note: l.note,
              fromLineId: l.fromLineId,
            }
          : { counted: false, id: l.id, name: l.name, written: l.written, note: l.note, fromLineId: l.fromLineId },
      );
    expect(body.lines).toEqual(stored);
    expect(body.lines[3].fromLineId).toBe("5a0b0c0d-0000-4000-8000-0000000000d1");
    // Made on alone changes no figure, though a food's values changed since the batch was logged, and it moves
    // this entry's batch only.
    const [entry, other] = days.entries;
    expect(entry.cook).toMatchObject({ date: "2026-11-13", servings: cook.servings });
    expect(entry.figures).toEqual(cook.entries[0].figures);
    expect(cooks.get(entry.cook!.id).basis).toEqual(cook.basis);
    expect(other).toEqual(cook.entries[1]);
  });

  it("closes and sends nothing on Save with nothing changed, also after a change put back", async () => {
    await renderEdit(logged());
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    fireEvent.change(input("It gave"), { target: { value: "3" } });
    await save();
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onLogged).not.toHaveBeenCalled();
    expect(updateEntryCook).not.toHaveBeenCalled();
    expect(toastText()).toBeNull();
  });

  it("sends a line added in this edit after the stored ones, marked as added", async () => {
    const cook = logged();
    await renderEdit(cook);
    await addIngredient("tomaatti", /^Tomaattimurska/, "50");
    expect(marks().slice(-2)).toEqual(["Added", "Added"]);
    await save();
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
    const sent = cooks.updated[0].body.lines;
    expect(sent.slice(0, -1).map((l) => l.id)).toEqual(cook.lines.map((l) => l.id));
    expect(sent.at(-1)).toMatchObject({ foodId: TOMATO.id, amount: { grams: 50 }, fromLineId: null });
  });

  it("shows a refusal that names a line under that line, among the lines kept", async () => {
    const cook = logged();
    await renderEdit(cook);
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    // The salt is the fourth line sent, as the oil, left out, is not sent. Among every line on screen the fourth is the oil.
    cooks.refuseNext = refusedAt(404, "food_not_found", 3);
    await save();
    const salt = row(/^Salt/);
    expect(salt).toHaveAttribute("aria-invalid", "true");
    expect(salt).toHaveAccessibleDescription(/This food is no longer/);
    expect(salt).toHaveFocus();
    expect(within(items()[3]).getByRole("button", { name: /^Put back/ })).not.toHaveAttribute("aria-invalid");
    expect(onLogged).not.toHaveBeenCalled();
  });

  it("sends the same batch again after an answer that never came, and closes once it lands", async () => {
    const cook = logged();
    await renderEdit(cook);
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    jest.mocked(updateEntryCook).mockImplementationOnce(async (entryId, body) => {
      cooks.updateEntry(entryId, body);
      throw refusedAt(500, "internal");
    });
    await save();
    await waitFor(() => expect(footer()).toHaveTextContent(/Could not confirm|try again/i));
    expect(onLogged).not.toHaveBeenCalled();
    await save();
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
    expect(cooks.updated.map((u) => u.body)).toEqual([cooks.updated[0].body, cooks.updated[0].body]);
  });

  it("closes with the same toast when the answer says nothing changed: the earlier press stored the batch", async () => {
    const cook = logged();
    await renderEdit(cook);
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    jest.mocked(updateEntryCook).mockImplementationOnce(async (entryId, body) => {
      cooks.updateEntry(entryId, body);
      throw refusedAt(500, "internal");
    });
    await save();
    await waitFor(() => expect(footer()).toHaveTextContent(/Could not confirm|try again/i));
    // The resend is answered unchanged: this press stored nothing.
    const answers: string[] = [];
    jest.mocked(updateEntryCook).mockImplementationOnce(async (entryId, body) => {
      const answer = cooks.updateEntry(entryId, body);
      answers.push(answer.outcome);
      return answer;
    });
    await save();
    await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
    expect(answers).toEqual(["unchanged"]);
    expect(onSaved).toHaveBeenCalledTimes(1);
    // The batch stored is the one asked for, so the toast says it was saved.
    await waitFor(() => expect(toastText()).toBe("Saved the batch of Shakshuka."));
  });

  it("says an entry that is gone in the footer, by the catalog's line, and Cancel then closes the sheet under it too, with no toast", async () => {
    const cook = logged();
    await renderEdit(cook);
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    days.entries.shift();
    await save();
    expect(footer()).toHaveTextContent("This entry is no longer there.");
    expect(onLogged).not.toHaveBeenCalled();
    // The sheet under this one is that entry's.
    fireEvent.click(within(sheet()).getByRole("button", { name: "Cancel" }));
    expect(onLogged).toHaveBeenCalledTimes(1);
    expect(onClose).not.toHaveBeenCalled();
    expect(toastText()).toBeNull();
  });

  it("closes this sheet alone on Cancel after any other refusal", async () => {
    await renderEdit(logged());
    fireEvent.change(input("It gave"), { target: { value: "4" } });
    cooks.refuseNext = refusedAt(404, "food_not_found", 3);
    await save();
    fireEvent.click(within(sheet()).getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onLogged).not.toHaveBeenCalled();
  });

  describe("after a save that got no answer", () => {
    /** Sets It gave to 4 and presses Save. The server stores it and the answer is lost. */
    async function loseAnAnswer(): Promise<void> {
      jest.mocked(updateEntryCook).mockImplementationOnce(async (entryId, body) => {
        cooks.updateEntry(entryId, body);
        throw refusedAt(500, "internal");
      });
      fireEvent.change(input("It gave"), { target: { value: "4" } });
      await save();
      await waitFor(() => expect(footer()).toHaveTextContent("Could not save. Try again."));
      expect(onLogged).not.toHaveBeenCalled();
    }

    it("closes the sheet under it too on Cancel, with no toast", async () => {
      await renderEdit(logged());
      await loseAnAnswer();
      fireEvent.click(within(sheet()).getByRole("button", { name: "Cancel" }));
      expect(onLogged).toHaveBeenCalledTimes(1);
      expect(onClose).not.toHaveBeenCalled();
      expect(onSaved).not.toHaveBeenCalled();
      expect(toastText()).toBeNull();
    });

    it("still sends on Save when the fields are back where they started, since the server may hold the first press", async () => {
      const cook = logged();
      await renderEdit(cook);
      await loseAnAnswer();
      const entry = () => days.entries.find((e) => e.id === cook.entries[0].id)!;
      expect(entry().cook!.servings).toBe(4);
      fireEvent.change(input("It gave"), { target: { value: "3" } });
      await save();
      await waitFor(() => expect(onLogged).toHaveBeenCalledTimes(1));
      expect(updateEntryCook).toHaveBeenCalledTimes(2);
      expect(entry().cook!.servings).toBe(3);
      expect(entry().figures).toEqual(cook.entries[0].figures);
      expect(toastText()).toBe("Saved the batch of Shakshuka.");
    });

    it("closes this sheet alone on Cancel after a save that was never sent", async () => {
      await renderEdit(logged());
      jest.mocked(updateEntryCook).mockRejectedValueOnce(new OfflineError());
      fireEvent.change(input("It gave"), { target: { value: "4" } });
      await save();
      fireEvent.click(within(sheet()).getByRole("button", { name: "Cancel" }));
      expect(onClose).toHaveBeenCalledTimes(1);
      expect(onLogged).not.toHaveBeenCalled();
    });
  });
});
