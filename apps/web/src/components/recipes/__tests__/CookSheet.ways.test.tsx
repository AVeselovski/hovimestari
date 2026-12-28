import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred, queryWrapper } from "@/__tests__/helpers/queryClient";
import { viewHoldPassed } from "@/__tests__/sheet";
import { FakeDays, liveToast, renderDay, rowOf, seededClient, serve } from "@/components/day/__tests__/harness";
import { TODAY, foodEntry, recipeEntry } from "@/components/day/__tests__/support";
import { openLogSheet } from "@/components/log/__tests__/logHarness";
import { TodayProvider } from "@/components/targets/TodayProvider";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { TodayContext, type TodayState } from "@/hooks/useToday";
import { createCook, getCook, updateCook } from "@/lib/api/cooks";
import { getDay } from "@/lib/api/days";
import { getRecipe } from "@/lib/api/recipes";
import { formatGrams, formatKcal } from "@/lib/foodFormat";
import { beginEntryWrite } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import { recipeSummaryOf } from "@/lib/recipeCache";
import type { Cook, CookBody, Day, Entry, Recipe } from "@hovimestari/types";
import type { QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { draftLineOf, lineBodyOf } from "../recipeDraft";
import { RecipePage } from "../RecipePage";
import { FakeCooks, serveCooks } from "./cookServer";
import { shakshuka } from "./recipeFixtures";
import { FakeRecipes, refusedAt, serveRecipes } from "./recipeServer";

// ---------------------------------------------------------------------------
// The three ways into the batch sheet, each on the real screen that
// holds it: an entry's sheet on the Day tab, the log sheet's recipe view, and
// the recipe's page. And what a batch's serving reads on the Day tab after.
// The fake days, recipe and batch servers answer. The app's today is Monday
// 16 November 2026, the clock runs from noon that day, and dates and figures
// format as a British phone.
// ---------------------------------------------------------------------------

const router = { push: jest.fn(), replace: jest.fn(), back: jest.fn() };
let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => searchParams,
  usePathname: () => "/",
}));
jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/cooks", () => ({ createCook: jest.fn(), getCook: jest.fn(), updateCook: jest.fn() }));
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
// "From your library" reads the fake's own list (`serve()`).
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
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
  copyEntries: jest.fn(),
  removeEntries: jest.fn(),
}));
jest.mock("@/lib/api/foods", () => ({
  searchFoods: jest.fn().mockResolvedValue({ foods: [], near: [] }),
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

const TOMORROW = "2026-11-17";
const IN_FOUR_DAYS = "2026-11-20";
let recipe: Recipe;
let recipes: FakeRecipes;
let days: FakeDays;
let cooks: FakeCooks;

function serving(date: string, servings = 1, overrides: Partial<Entry> = {}): Entry {
  return recipeEntry("Shakshuka", servings, recipe.basis, {
    date,
    status: "planned",
    recipe: { id: recipe.id, archived: false, deleted: false },
    ...overrides,
  });
}

function world(entries: Entry[]): void {
  days = new FakeDays(entries);
  days.recipes.set(recipe.id, { name: recipe.name, basis: recipe.basis, archived: false });
  serve(days, { recipes: false });
  cooks = serveCooks(days, recipes);
}

beforeEach(() => {
  clockFrom(`${TODAY}T12:00:00Z`);
  setTestLocale("en-GB");
  searchParams = new URLSearchParams();
  for (const fn of Object.values(router)) fn.mockReset();
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  recipe = shakshuka();
  recipes = serveRecipes(new FakeRecipes([recipe]));
});
afterEach(() => jest.restoreAllMocks());

/** The batch sheet, read from the DOM. */
const cookSheet = () =>
  document.querySelector("[data-cook-ingredients]")?.closest<HTMLElement>('[role="dialog"]') ?? null;
const dialogs = () => [
  ...document.querySelectorAll<HTMLElement>('[role="dialog"][aria-modal="true"]:not([data-toast])'),
];
const mainButton = (name: string) => within(rowOf(name)).getByRole("button", { name: new RegExp(`^${name}`) });
/** A row's amount line and its two figures as shown. */
function rowShows(name: string): string[] {
  const button = mainButton(name);
  // The amount line's text, after the kind slot that starts it.
  const meta = button.querySelector("[data-kind-line] > :last-child")!.textContent;
  const figures = [...button.querySelectorAll(".font-mono > span")].map((line) => {
    const copy = line.cloneNode(true) as Element;
    for (const spoken of copy.querySelectorAll(".sr-only")) spoken.remove();
    return copy.textContent!.replace(/ /g, " ");
  });
  return [meta ?? "", ...figures];
}
const rowOfServer = (entry: Entry, meta: string) => [
  meta,
  `${formatKcal(entry.figures.energyKcal)} kcal`,
  `${formatGrams(entry.figures.proteinG)} g`,
];

async function openEntry(name: string): Promise<HTMLElement> {
  fireEvent.click(await waitFor(() => mainButton(name)));
  return screen.findByRole("dialog", { name });
}

async function pressLogBatch(within_: HTMLElement): Promise<HTMLElement> {
  fireEvent.click(within(within_).getByRole("button", { name: "Log a batch" }));
  await waitFor(() => expect(cookSheet()).not.toBeNull());
  // The days it reads for the other planned servings land a task later.
  await act(() => new Promise((r) => setTimeout(r, 30)));
  return cookSheet()!;
}

describe("Log a batch from an entry on the Day tab", () => {
  it("stacks the batch sheet on the entry's sheet, logs in one request, closes both and shows the batch's serving on both days", async () => {
    const saturday = serving(TODAY);
    const sunday = serving(TOMORROW);
    world([foodEntry("Quark", 250), saturday, sunday]);
    const { client } = renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const reads = jest.mocked(getRecipe).mock.calls.length;
    const sheet = await pressLogBatch(entrySheet);
    // The recipe is read for the batch's lines, once, and the sheet opens on it.
    expect(getRecipe).toHaveBeenCalledTimes(reads + 1);
    expect(sheet).toHaveAccessibleName("A batch of Shakshuka");
    expect(dialogs()).toHaveLength(2);
    expect(within(sheet).getByLabelText("Made on")).toHaveValue(TODAY);
    // Logging a batch keeps its footer as it was: no line above Log until a refusal.
    expect(sheet.querySelector("[data-sheet-footer] [data-form-error]")).toBeEmptyDOMElement();
    expect(within(sheet).getByRole("button", { name: "Log" })).not.toHaveAttribute("aria-describedby");

    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Tue 17 Nov · 1 serving" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Log" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(createCook).toHaveBeenCalledTimes(1);
    expect(cooks.created[0]).toMatchObject({
      attach: [saturday.id, sunday.id],
      attachStatus: [{ id: saturday.id, status: "eaten" }],
      add: [],
      servings: 3,
    });
    // The toast names the days, since the batch fed two.
    const toast = liveToast();
    expect(toast).toHaveTextContent("Logged a batch of Shakshuka with changes, on 2 days.");
    expect(within(toast).queryByRole("button")).toBeNull();

    // The row is the server's entry: marked eaten, the batch's figures, and "batch with changes" once.
    const held = days.entries.find((e) => e.id === saturday.id)!;
    expect(held.figures).not.toEqual(saturday.figures);
    await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1 serving · batch with changes")));
    expect(within(rowOf("Shakshuka")).queryByRole("button", { name: "Mark Shakshuka eaten" })).toBeNull();
    // The other day is in the cache from the same answer, both readings as the server holds them.
    const cached = client.getQueryData<Day>(queryKeys.day(TOMORROW))!;
    expect(cached.entries.map((e) => [e.cook?.id, e.status, e.figures])).toEqual([
      [cooks.created[0].id, "planned", days.entries.find((e) => e.id === sunday.id)!.figures],
    ]);
    expect(cached.withPlan.figures).toEqual(days.day(TOMORROW).withPlan.figures);
    expect(cached.eaten.figures).toEqual(days.day(TOMORROW).eaten.figures);
    // Its sheet now names the batch, says it differs, and offers no second batch.
    const again = await openEntry("Shakshuka");
    expect(again.querySelector("[data-entry-batch]")).toHaveTextContent(
      "From the batch made on Mon 16 Nov. It differs from the recipe.",
    );
    expect(within(again).queryByRole("button", { name: "Log a batch" })).toBeNull();
    expect(within(again).getByRole("link", { name: "Open recipe" })).toBeInTheDocument();
  });

  it("says batch with changes on the row only while the batch differs: a batch made as written reads as the recipe", async () => {
    const entry = serving(TODAY);
    world([entry]);
    renderDay();
    const sheet = await pressLogBatch(await openEntry("Shakshuka"));
    fireEvent.click(within(sheet).getByRole("button", { name: "Log" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    const held = days.entries[0];
    expect(held.cook).toMatchObject({ differs: false });
    await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1 serving")));
    const again = await openEntry("Shakshuka");
    expect(again.querySelector("[data-entry-batch]")!.textContent).toBe("From the batch made on Mon 16 Nov.");
  });

  it("goes back to the entry's sheet on Cancel, with focus on Log a batch, and to the row when that closes", async () => {
    world([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const sheet = await pressLogBatch(entrySheet);
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(cookSheet()).toBeNull());
    expect(within(entrySheet).getByRole("button", { name: "Log a batch" })).toHaveFocus();
    expect(createCook).not.toHaveBeenCalled();
    fireEvent.click(within(entrySheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(mainButton("Shakshuka")).toHaveFocus();
  });

  it("waits on unsaved changes as Open recipe does, and says why", async () => {
    world([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const reads = jest.mocked(getRecipe).mock.calls.length;
    fireEvent.change(within(entrySheet).getByLabelText("Servings", { selector: "input" }), { target: { value: "2" } });
    const button = within(entrySheet).getByRole("button", { name: "Log a batch" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Save or cancel first.");
    fireEvent.click(button);
    await act(async () => {});
    expect(getRecipe).toHaveBeenCalledTimes(reads);
    expect(cookSheet()).toBeNull();
  });

  it("is busy while the recipe is read, opens once for two presses, and says a failed read in the entry sheet's footer", async () => {
    world([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const held = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValueOnce(held.promise);
    const button = within(entrySheet).getByRole("button", { name: "Log a batch" });
    const reads = jest.mocked(getRecipe).mock.calls.length;
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
    expect(getRecipe).toHaveBeenCalledTimes(reads + 1);
    await act(async () => held.reject(refusedAt(404, "recipe_not_found")));
    expect(cookSheet()).toBeNull();
    expect(button).not.toHaveAttribute("aria-busy");
    expect(entrySheet.querySelector("[data-sheet-footer]")).toHaveTextContent("This recipe is no longer available.");
  });

  describe("a recipe read that answers after the entry's sheet has moved on", () => {
    /** Presses Log a batch with the recipe's read held, and answers how to let it go. */
    async function pressWithReadHeld(entrySheet: HTMLElement): Promise<() => Promise<void>> {
      const held = deferred<Recipe>();
      jest.mocked(getRecipe).mockReturnValueOnce(held.promise);
      const button = within(entrySheet).getByRole("button", { name: "Log a batch" });
      fireEvent.click(button);
      await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
      return async () => {
        await act(async () => held.resolve(JSON.parse(JSON.stringify(recipe)) as Recipe));
        await act(() => new Promise((r) => setTimeout(r, 30)));
      };
    }

    it("opens no batch sheet over servings typed during the read, and keeps what was typed", async () => {
      world([serving(TODAY)]);
      renderDay();
      const entrySheet = await openEntry("Shakshuka");
      const release = await pressWithReadHeld(entrySheet);
      const field = within(entrySheet).getByLabelText("Servings", { selector: "input" });
      fireEvent.change(field, { target: { value: "2" } });
      await release();
      expect(cookSheet()).toBeNull();
      expect(dialogs()).toHaveLength(1);
      expect(field).toHaveValue("2");
      expect(within(entrySheet).getByRole("button", { name: "Log a batch" })).not.toHaveAttribute("aria-busy");
    });

    it("opens once the changes are undone and Log a batch is pressed again", async () => {
      world([serving(TODAY)]);
      renderDay();
      const entrySheet = await openEntry("Shakshuka");
      const release = await pressWithReadHeld(entrySheet);
      const field = within(entrySheet).getByLabelText("Servings", { selector: "input" });
      fireEvent.change(field, { target: { value: "2" } });
      await release();
      fireEvent.change(field, { target: { value: "1" } });
      await pressLogBatch(entrySheet);
      expect(dialogs()).toHaveLength(2);
    });

    it("opens no batch sheet after Remove entry was pressed during the read", async () => {
      world([serving(TODAY)]);
      renderDay();
      const entrySheet = await openEntry("Shakshuka");
      const release = await pressWithReadHeld(entrySheet);
      fireEvent.click(within(entrySheet).getByRole("button", { name: "Remove entry" }));
      await waitFor(() => expect(days.entries).toHaveLength(0));
      await release();
      expect(cookSheet()).toBeNull();
      await waitFor(() => expect(dialogs()).toHaveLength(0));
      expect(createCook).not.toHaveBeenCalled();
    });
  });

  it("closes the entry's sheet with the batch sheet once a lost answer's batch is known to be stored, with no toast", async () => {
    const entry = serving(TODAY);
    world([entry]);
    renderDay();
    const sheet = await pressLogBatch(await openEntry("Shakshuka"));
    // The first request lands and its answer is lost. The second, changed, is answered with the first batch.
    jest.mocked(createCook).mockImplementationOnce(async (body) => {
      cooks.create(body);
      throw refusedAt(500, "internal");
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Log" }));
    await waitFor(() => expect(createCook).toHaveBeenCalledTimes(1));
    await act(() => new Promise((r) => setTimeout(r, 50)));
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "4" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Log" }));
    await waitFor(() =>
      expect(sheet.querySelector("[data-sheet-footer]")).toHaveTextContent(
        "This batch was already logged as it was first sent. Press Cancel to see it on the day.",
      ),
    );
    expect(dialogs()).toHaveLength(2);
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(document.querySelector("[data-toast]")).toBeNull();
    // The day shows the batch as it was stored: the recipe's own two servings, so no mark.
    const held = days.entries.find((e) => e.id === entry.id)!;
    expect(held.cook).toMatchObject({ servings: 2, differs: false });
    await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1 serving")));
  });

  it("puts Open recipe and Log a batch in one row, and dims both with one line while the sheet has changes", async () => {
    world([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const row = entrySheet.querySelector<HTMLElement>("[data-recipe-actions]")!;
    expect(row.children).toHaveLength(2);
    expect(row.children[0]).toHaveAccessibleName("Open recipe");
    expect(row.children[1]).toHaveAccessibleName("Log a batch");
    const why = entrySheet.querySelector<HTMLElement>("[data-open-recipe-why]")!;
    // Under the row, not in it: the line showing moves neither action.
    expect(row.contains(why)).toBe(false);
    expect(why).toBeEmptyDOMElement();
    fireEvent.change(within(entrySheet).getByLabelText("Servings", { selector: "input" }), { target: { value: "2" } });
    expect(why).toHaveTextContent("Save or cancel first.");
    for (const control of [
      within(entrySheet).getByRole("link", { name: "Open recipe" }),
      within(entrySheet).getByRole("button", { name: "Log a batch" }),
    ]) {
      expect(control).toHaveAttribute("aria-disabled", "true");
      expect(control).toHaveAccessibleDescription("Save or cancel first.");
    }
  });

  it("offers no batch for an entry of a deleted recipe, which keeps Open recipe", async () => {
    world([serving(TODAY, 1, { recipe: { id: recipe.id, archived: false, deleted: true } })]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    expect(within(entrySheet).getByRole("link", { name: "Open recipe" })).toBeInTheDocument();
    expect(within(entrySheet).queryByRole("button", { name: "Log a batch" })).toBeNull();
    expect(entrySheet.querySelector("[data-entry-batch]")).toBeNull();
  });
});

describe("Edit batch from a serving of a batch on the Day tab", () => {
  /** Logs a batch of the recipe as written, made today, through the fake, over `entries`: it takes the recipe's. */
  function loggedOver(entries: Entry[]): Cook {
    world(entries);
    const id = "5a0b0c0d-0000-4000-8000-0000000000d1";
    cooks.create({
      id,
      recipeId: recipe.id,
      date: TODAY,
      servings: recipe.servings,
      lines: recipe.lines.map((l) => ({ ...lineBodyOf(draftLineOf(l, true)), fromLineId: l.id })),
      attach: entries.filter((e) => e.kind === "recipe").map((e) => e.id),
      add: [],
      attachStatus: [],
    } as CookBody);
    return cooks.get(id);
  }

  /** The same recipe made again the day before, with `entries` from it, beside the first batch. */
  function anotherBatch(entries: Entry[]): Cook {
    days.entries.push(...entries);
    const id = "5a0b0c0d-0000-4000-8000-0000000000d2";
    const attach = entries.map((e) => e.id);
    cooks.create({ ...cooks.created[0], id, date: "2026-11-15", attach } as CookBody);
    return cooks.get(id);
  }

  async function pressEditBatch(entrySheet: HTMLElement): Promise<HTMLElement> {
    fireEvent.click(within(entrySheet).getByRole("button", { name: "Edit batch" }));
    await waitFor(() => expect(cookSheet()).not.toBeNull());
    await act(() => new Promise((r) => setTimeout(r, 30)));
    return cookSheet()!;
  }

  it("puts the batch line on its own line above one row of Open recipe and Edit batch, and dims Edit batch while the sheet has changes", async () => {
    loggedOver([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const row = entrySheet.querySelector<HTMLElement>("[data-recipe-actions]")!;
    expect(row.children).toHaveLength(2);
    expect(row.children[0]).toHaveAccessibleName("Open recipe");
    expect(row.children[1]).toHaveAccessibleName("Edit batch");
    const batch = entrySheet.querySelector<HTMLElement>("[data-entry-batch]")!;
    expect(batch).toHaveTextContent("From the batch made on Mon 16 Nov.");
    expect(row.contains(batch)).toBe(false);
    expect(batch.nextElementSibling).toBe(row);
    expect(within(entrySheet).queryByRole("button", { name: "Log a batch" })).toBeNull();

    fireEvent.change(within(entrySheet).getByLabelText("Servings", { selector: "input" }), { target: { value: "2" } });
    const button = within(entrySheet).getByRole("button", { name: "Edit batch" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAccessibleDescription("Save or cancel first.");
    // The batch line stays where it was: nothing in the block above the date comes or goes.
    expect(entrySheet.querySelector("[data-entry-batch]")).toBe(batch);
    fireEvent.click(button);
    await act(async () => {});
    expect(getCook).not.toHaveBeenCalled();
    expect(cookSheet()).toBeNull();
  });

  it("reads the batch, saves it in one request, closes both sheets, and every day with a serving from it shows the new figures, those of another batch of the recipe the old ones", async () => {
    const today = serving(TODAY);
    const later = [serving(TOMORROW, 1, { status: "eaten" }), serving(IN_FOUR_DAYS)];
    const cook = loggedOver([foodEntry("Quark", 250), today, ...later]);
    const other = anotherBatch([serving(TOMORROW, 2)]);
    const { client } = renderDay();
    // The other days are read ahead, as the week strip and a visit there do.
    for (const date of [TOMORROW, IN_FOUR_DAYS]) {
      client.setQueryData(queryKeys.day(date), JSON.parse(JSON.stringify(days.day(date))));
    }
    const shown = (date: string) => client.getQueryData<Day>(queryKeys.day(date))!;
    const before = Object.fromEntries([TOMORROW, IN_FOUR_DAYS].map((date) => [date, shown(date)]));
    const entrySheet = await openEntry("Shakshuka");
    const sheet = await pressEditBatch(entrySheet);
    expect(getCook).toHaveBeenCalledTimes(1);
    expect(dialogs()).toHaveLength(2);
    expect(sheet).toHaveAccessibleName("A batch of Shakshuka");
    expect(within(sheet).getByLabelText("It gave", { selector: "input" })).toHaveValue("2");
    // The list holds this batch's servings and not the other's.
    expect(sheet.querySelectorAll("[data-cook-entries] li")).toHaveLength(3);
    expect(within(sheet).getByRole("button", { name: "Save" })).toHaveAccessibleDescription(
      "Saving changes all its servings.",
    );

    const reads = jest.mocked(getDay).mock.calls.length;
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(jest.mocked(updateCook).mock.calls.map(([id]) => id)).toEqual([cook.id]);
    expect(liveToast()).toHaveTextContent("Saved the batch of Shakshuka.");

    const held = days.entries.find((e) => e.id === today.id)!;
    expect(held.figures).not.toEqual(today.figures);
    await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1 serving · batch with changes")));
    // The other days are in the cache from the same answer, both readings as the server holds them.
    for (const { id, date } of later) {
      const figuresOf = (day: Day) => day.entries.find((e) => e.id === id)!.figures;
      expect(figuresOf(shown(date))).toEqual(held.figures);
      expect(figuresOf(shown(date))).not.toEqual(figuresOf(before[date]));
      expect(shown(date)).toEqual(days.day(date));
      expect(shown(date).withPlan.figures).not.toEqual(before[date].withPlan.figures);
    }
    expect(shown(TOMORROW).eaten.figures).not.toEqual(before[TOMORROW].eaten.figures);
    const theirs = (day: Day) => day.entries.filter((e) => e.cook?.id === other.id);
    expect(theirs(shown(TOMORROW))).toEqual(theirs(before[TOMORROW]));
    expect(theirs(shown(TOMORROW))).toHaveLength(1);
    expect(
      jest
        .mocked(getDay)
        .mock.calls.slice(reads)
        .map(([date]) => date),
    ).not.toContain(TOMORROW);
    expect(client.getQueryData<Cook>(queryKeys.cook(cook.id))).toMatchObject({ servings: 3 });
  });

  it("changes both servings of the batch on one day, and not the row of another batch of the recipe", async () => {
    const [first, second, theirs] = [serving(TODAY), serving(TODAY, 2), serving(TODAY)];
    loggedOver([first, second]);
    anotherBatch([theirs]);
    renderDay();
    await waitFor(() => expect(document.querySelectorAll("[data-entry-id]")).toHaveLength(3));
    const rowText = (id: string) => document.querySelector(`[data-entry-id="${id}"]`)!.textContent;
    const before = [first, second, theirs].map((e) => rowText(e.id));
    const open = document.querySelector(`[data-entry-id="${second.id}"]`) as HTMLElement;
    fireEvent.click(within(open).getByRole("button", { name: /^Shakshuka/ }));
    const sheet = await pressEditBatch(await screen.findByRole("dialog", { name: "Shakshuka" }));
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    for (const [i, entry] of [first, second].entries()) {
      await waitFor(() => expect(rowText(entry.id)).not.toBe(before[i]));
      expect(rowText(entry.id)).toContain("batch with changes");
    }
    expect(rowText(theirs.id)).toBe(before[2]);
  });

  describe("after a save whose answer never came", () => {
    /**
     * Two servings of one batch, with tomorrow read ahead, edited from today's
     * to a batch that gave 3. The server stores it and the answer is lost.
     */
    async function loseTheAnswer(): Promise<{ entry: Entry; cook: Cook; sheet: HTMLElement; client: QueryClient }> {
      const entry = serving(TODAY);
      const cook = loggedOver([entry, serving(TOMORROW)]);
      const { client } = renderDay();
      client.setQueryData(queryKeys.day(TOMORROW), JSON.parse(JSON.stringify(days.day(TOMORROW))));
      const sheet = await pressEditBatch(await openEntry("Shakshuka"));
      jest.mocked(updateCook).mockImplementationOnce(async (id, body) => {
        cooks.update(id, body);
        throw refusedAt(500, "internal");
      });
      fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
      fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
      await waitFor(() =>
        expect(sheet.querySelector("[data-sheet-footer]")).toHaveTextContent("Could not save. Try again."),
      );
      expect(dialogs()).toHaveLength(2);
      return { entry, cook, sheet, client };
    }

    it("marks every day of the batch to be read again, not only the day on screen", async () => {
      const { client } = await loseTheAnswer();
      expect(client.getQueryState(queryKeys.day(TOMORROW))!.isInvalidated).toBe(true);
      // The day on screen is read at once, behind the sheets.
      await waitFor(() => expect(client.getQueryData<Day>(queryKeys.day(TODAY))).toEqual(days.day(TODAY)));
    });

    it("closes both sheets as saved when the same press is sent again", async () => {
      const { sheet, cook } = await loseTheAnswer();
      fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
      await waitFor(() => expect(dialogs()).toHaveLength(0));
      expect(liveToast()).toHaveTextContent("Saved the batch of Shakshuka.");
      // Still one batch, with both its servings: the second press found it as it asked.
      expect(cooks.cooks.size).toBe(1);
      expect(cooks.get(cook.id).entries.map((e) => e.date)).toEqual([TODAY, TOMORROW]);
    });

    it("closes both sheets on Cancel, and the entry then opens the batch as stored", async () => {
      const { sheet, entry } = await loseTheAnswer();
      fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
      await waitFor(() => expect(dialogs()).toHaveLength(0));
      expect(document.querySelector("[data-toast]")).toBeNull();
      const held = days.entries.find((e) => e.id === entry.id)!;
      await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1 serving · batch with changes")));
      const again = await pressEditBatch(await openEntry("Shakshuka"));
      expect(getCook).toHaveBeenLastCalledWith(held.cook!.id);
      expect(within(again).getByLabelText("It gave", { selector: "input" })).toHaveValue("3");
    });
  });

  it("takes an entry removed elsewhere off the day once a save says its batch is gone, and Cancel closes both sheets", async () => {
    const entry = serving(TODAY);
    const quark = foodEntry("Quark", 250);
    const cook = loggedOver([quark, entry]);
    const { client } = renderDay();
    const sheet = await pressEditBatch(await openEntry("Shakshuka"));
    // Another device removes the entry while the sheet is open, and with it the batch goes.
    days.remove(entry.id);
    cooks.cooks.delete(cook.id);
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() =>
      expect(sheet.querySelector("[data-sheet-footer]")).toHaveTextContent(
        "This batch is no longer there. Close this and open it again.",
      ),
    );
    // The day behind the sheets is read again: the row and its figures leave it.
    await waitFor(() => expect(client.getQueryData<Day>(queryKeys.day(TODAY))).toEqual(days.day(TODAY)));
    expect(document.querySelector(`[data-entry-id="${entry.id}"]`)).toBeNull();
    expect(dialogs()).toHaveLength(2);
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(document.querySelector("[data-toast]")).toBeNull();
    expect(document.querySelectorAll("[data-entry-id]")).toHaveLength(1);
  });

  it("reads again the day of a serving that was removed elsewhere while the sheet was open, once the save lands without it", async () => {
    const entry = serving(TODAY);
    const cook = loggedOver([foodEntry("Quark", 250), entry, serving(TOMORROW)]);
    const { client } = renderDay();
    const sheet = await pressEditBatch(await openEntry("Shakshuka"));
    days.remove(entry.id);
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(cooks.get(cook.id)).toMatchObject({ servings: 3, entries: [{ date: TOMORROW }] });
    await waitFor(() => expect(client.getQueryData<Day>(queryKeys.day(TODAY))).toEqual(days.day(TODAY)));
    expect(document.querySelector(`[data-entry-id="${entry.id}"]`)).toBeNull();
  });

  it("marks a day off screen stale when its serving was removed elsewhere while the sheet was open, and no day the answer holds", async () => {
    const later = serving(TOMORROW);
    loggedOver([serving(TODAY), later, serving(IN_FOUR_DAYS)]);
    const { client } = renderDay();
    for (const date of [TOMORROW, IN_FOUR_DAYS]) {
      client.setQueryData(queryKeys.day(date), JSON.parse(JSON.stringify(days.day(date))));
    }
    const sheet = await pressEditBatch(await openEntry("Shakshuka"));
    days.remove(later.id);
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    const stale = (date: string) => client.getQueryState(queryKeys.day(date))!.isInvalidated;
    expect([TODAY, TOMORROW, IN_FOUR_DAYS].map(stale)).toEqual([false, true, false]);
  });

  it("counts a save on every day of the batch, so another write out on one of them at the same time ends in a read of it", async () => {
    loggedOver([serving(TODAY), serving(TOMORROW)]);
    const { client } = renderDay();
    client.setQueryData(queryKeys.day(TOMORROW), JSON.parse(JSON.stringify(days.day(TOMORROW))));
    const sheet = await pressEditBatch(await openEntry("Shakshuka"));
    const endOther = beginEntryWrite(client, [TODAY, TOMORROW]);
    fireEvent.change(within(sheet).getByLabelText("It gave", { selector: "input" }), { target: { value: "3" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    // The other write's answer could land last with the older days, so each is read again, or marked to be, once it has settled.
    const stale = (date: string) => client.getQueryState(queryKeys.day(date))!.isInvalidated;
    jest.mocked(getDay).mockClear();
    endOther();
    await waitFor(() => expect(jest.mocked(getDay).mock.calls.map(([date]) => date)).toContain(TODAY));
    expect(stale(TOMORROW)).toBe(true);
  });

  it("goes back to the entry's sheet on Cancel with focus on Edit batch, and reads the batch again for the next press", async () => {
    loggedOver([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const sheet = await pressEditBatch(entrySheet);
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(cookSheet()).toBeNull());
    expect(within(entrySheet).getByRole("button", { name: "Edit batch" })).toHaveFocus();
    await pressEditBatch(entrySheet);
    expect(getCook).toHaveBeenCalledTimes(2);
    expect(updateCook).not.toHaveBeenCalled();
  });

  it("offers Edit batch on a serving whose recipe was deleted since", async () => {
    const entry = serving(TODAY);
    loggedOver([entry]);
    days.entries[0].recipe = { id: recipe.id, archived: false, deleted: true };
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    expect(within(entrySheet).getByRole("button", { name: "Edit batch" })).toBeInTheDocument();
  });

  it("opens nothing when the batch cannot be read, and says why in the entry sheet's footer", async () => {
    loggedOver([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    jest.mocked(getCook).mockRejectedValueOnce(refusedAt(404, "cook_not_found"));
    fireEvent.click(within(entrySheet).getByRole("button", { name: "Edit batch" }));
    await waitFor(() =>
      expect(entrySheet.querySelector("[data-sheet-footer]")).toHaveTextContent(
        "This batch is no longer there. Close this and open it again.",
      ),
    );
    expect(cookSheet()).toBeNull();
  });

  it("opens nothing for an entry that moved to a batch of its own elsewhere, reads its day again, and opens that batch once the entry is opened again", async () => {
    const entry = serving(TODAY);
    const cook = loggedOver([entry, serving(TOMORROW)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    // Another device gives this entry a batch of its own after the day was read: the old batch stays, without the entry.
    const { date, lines } = cooks.created[0];
    cooks.splitOff(entry.id, { date, servings: 3, lines });
    fireEvent.click(within(entrySheet).getByRole("button", { name: "Edit batch" }));
    await waitFor(() =>
      expect(entrySheet.querySelector("[data-sheet-footer]")).toHaveTextContent(
        "This batch is no longer there. Close this and open it again.",
      ),
    );
    expect(getCook).toHaveBeenLastCalledWith(cook.id);
    expect(cookSheet()).toBeNull();
    // The day behind the sheet is read again, so what the line asks for works.
    const held = days.entries.find((e) => e.id === entry.id)!;
    fireEvent.click(within(entrySheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1 serving · batch with changes")));
    const sheet = await pressEditBatch(await openEntry("Shakshuka"));
    expect(getCook).toHaveBeenLastCalledWith(held.cook!.id);
    expect(within(sheet).getByLabelText("It gave", { selector: "input" })).toHaveValue("3");
  });

  it("says Opening… while the batch is read, in the same box, and a second tap opens one sheet", async () => {
    const cook = loggedOver([serving(TODAY)]);
    renderDay();
    const entrySheet = await openEntry("Shakshuka");
    const button = within(entrySheet).getByRole("button", { name: "Edit batch" });
    const labels = (): string[] => [...button.querySelectorAll("span.grid > span")].map((s) => s.textContent ?? "");
    // Idle: both words share one grid cell, so the box is as wide as the longer in every state.
    expect(labels()).toEqual(["Edit batch", "Opening…"]);
    const held = deferred<Cook>();
    jest.mocked(getCook).mockReturnValueOnce(held.promise);
    const reads = jest.mocked(getCook).mock.calls.length;
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAccessibleName("Opening…"));
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(labels()).toEqual(["Edit batch", "Opening…"]);
    expect(button.querySelector("span.grid > span:first-child")).toHaveClass("invisible");
    fireEvent.click(button);
    expect(getCook).toHaveBeenCalledTimes(reads + 1);
    await act(async () => held.resolve(cook));
    await waitFor(() => expect(cookSheet()).not.toBeNull());
    expect(button).toHaveAccessibleName("Edit batch");
    expect(button).not.toHaveAttribute("aria-busy");
    expect(labels()).toEqual(["Edit batch", "Opening…"]);
    expect(dialogs()).toHaveLength(2);
  });
});

describe("Log a batch from the log sheet's recipe view", () => {
  beforeEach(() => {
    world([foodEntry("Quark", 250)]);
    days.recipeSummaries = [recipeSummaryOf(recipe)];
  });

  it("stands beside Open recipe, starts the batch on the sheet's day with the servings typed, and closes both sheets", async () => {
    renderDay();
    const logSheet = await openLogSheet();
    fireEvent.click(
      within(within(logSheet).getByRole("region", { name: "Recipes" })).getByRole("button", { name: /^Shakshuka/ }),
    );
    await within(logSheet).findByRole("button", { name: "Back" });
    await viewHoldPassed();
    const actions = logSheet.querySelector<HTMLElement>("[data-recipe-actions]")!;
    expect([...actions.children].map((c) => c.textContent)).toEqual(["Open recipe", "Log a batch"]);
    fireEvent.change(within(logSheet).getByRole("textbox", { name: "Servings" }), { target: { value: "1.5" } });

    const sheet = await pressLogBatch(actions);
    expect(dialogs()).toHaveLength(2);
    expect(within(sheet).getByLabelText("Made on")).toHaveValue(TODAY);
    const first = within(sheet).getByRole("group", { name: "New servings 1" });
    expect(within(first).getByLabelText("Date")).toHaveValue(TODAY);
    expect(within(first).getByLabelText("Servings", { selector: "input" })).toHaveValue("1.5");
    expect(within(first).getByRole("radio", { name: "Eaten" })).toBeChecked();

    fireEvent.click(within(sheet).getByRole("button", { name: "Log" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(cooks.created[0]).toMatchObject({
      attach: [],
      add: [{ date: TODAY, status: "eaten", servings: 1.5 }],
    });
    // Nothing differs from the recipe: the toast names a batch and no change.
    expect(liveToast()).toHaveTextContent("Logged a batch of Shakshuka.");
    expect(liveToast()).not.toHaveTextContent(/changes/);
    const held = days.entries.find((e) => e.kind === "recipe")!;
    await waitFor(() => expect(rowShows("Shakshuka")).toEqual(rowOfServer(held, "1.5 servings")));
  });

  it("opens no batch sheet when Back was pressed while the recipe was read", async () => {
    renderDay();
    const logSheet = await openLogSheet();
    fireEvent.click(
      within(within(logSheet).getByRole("region", { name: "Recipes" })).getByRole("button", { name: /^Shakshuka/ }),
    );
    await within(logSheet).findByRole("button", { name: "Back" });
    await viewHoldPassed();
    const held = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValueOnce(held.promise);
    const button = within(logSheet).getByRole("button", { name: "Log a batch" });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
    fireEvent.click(within(logSheet).getByRole("button", { name: "Back" }));
    await within(logSheet).findByRole("region", { name: "Recipes" });
    await act(async () => held.resolve(JSON.parse(JSON.stringify(recipe)) as Recipe));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(cookSheet()).toBeNull();
    expect(dialogs()).toHaveLength(1);
  });

  it("starts with 1 serving when the log block holds none it can read", async () => {
    renderDay();
    const logSheet = await openLogSheet();
    fireEvent.click(
      within(within(logSheet).getByRole("region", { name: "Recipes" })).getByRole("button", { name: /^Shakshuka/ }),
    );
    await within(logSheet).findByRole("button", { name: "Back" });
    await viewHoldPassed();
    fireEvent.change(within(logSheet).getByRole("textbox", { name: "Servings" }), { target: { value: "" } });
    const sheet = await pressLogBatch(logSheet.querySelector<HTMLElement>("[data-recipe-actions]")!);
    const first = within(sheet).getByRole("group", { name: "New servings 1" });
    expect(within(first).getByLabelText("Servings", { selector: "input" })).toHaveValue("1");
  });
});

describe("Log a batch from the recipe's page", () => {
  function renderPage(client = seededClient()): void {
    render(
      <TodayProvider>
        <ToastProvider>
          <RecipePage id={recipe.id} />
          <ToastRegion />
        </ToastProvider>
      </TodayProvider>,
      { wrapper: queryWrapper(client) },
    );
  }

  it("waits while today is unknown, and opens with today once it is known", async () => {
    world([]);
    const unknown: TodayState = {
      today: null,
      holding: true,
      confirm: "checking",
      unconfirmed: false,
      retry: () => {},
    };
    const page = (today: TodayState) => (
      <TodayContext.Provider value={today}>
        <ToastProvider>
          <RecipePage id={recipe.id} />
          <ToastRegion />
        </ToastProvider>
      </TodayContext.Provider>
    );
    const view = render(page(unknown), { wrapper: queryWrapper(seededClient()) });
    const button = await screen.findByRole("button", { name: "Log a batch" });
    await screen.findByRole("heading", { name: "Ingredients" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(button);
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(cookSheet()).toBeNull();
    view.rerender(page({ ...unknown, today: TODAY, holding: false, confirm: "fresh" }));
    expect(button).not.toHaveAttribute("aria-disabled");
    fireEvent.click(button);
    await waitFor(() => expect(cookSheet()).not.toBeNull());
    expect(within(cookSheet()!).getByLabelText("Made on")).toHaveValue(TODAY);
    expect(
      within(within(cookSheet()!).getByRole("group", { name: "New servings 1" })).getByLabelText("Date"),
    ).toHaveValue(TODAY);
  });

  it("opens the editor alone when Edit is pressed while the recipe is read for Log a batch", async () => {
    world([]);
    const client = seededClient();
    renderPage(client);
    const button = await screen.findByRole("button", { name: "Log a batch" });
    await screen.findByRole("heading", { name: "Ingredients" });
    // The page's copy is marked stale and its read does not answer yet, so both presses wait on one read.
    const held = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValueOnce(held.promise);
    void client.invalidateQueries({ queryKey: queryKeys.recipeDetail(recipe.id) });
    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute("aria-busy", "true"));
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    await act(async () => held.resolve(JSON.parse(JSON.stringify(recipe)) as Recipe));
    await act(() => new Promise((r) => setTimeout(r, 30)));
    expect(cookSheet()).toBeNull();
    expect(dialogs()).toHaveLength(1);
    expect(dialogs()[0]).toHaveAccessibleName("Edit recipe");
    expect(button).not.toHaveAttribute("aria-busy");
  });

  it("opens with no entry: made today, a first row for today with 1 serving and Eaten, and the toast after it closes", async () => {
    world([]);
    recipes.putOn = (id) => days.entries.find((e) => e.recipe?.id === id)?.date ?? null;
    renderPage();
    const button = await screen.findByRole("button", { name: "Log a batch" });
    await screen.findByRole("heading", { name: "Ingredients" });
    fireEvent.click(button);
    await waitFor(() => expect(cookSheet()).not.toBeNull());
    await act(() => new Promise((r) => setTimeout(r, 30)));
    const sheet = cookSheet()!;
    expect(dialogs()).toHaveLength(1);
    expect(within(sheet).getByLabelText("Made on")).toHaveValue(TODAY);
    expect(sheet.querySelector("[data-cook-opening]")).toBeNull();
    const first = within(sheet).getByRole("group", { name: "New servings 1" });
    expect(within(first).getByLabelText("Date")).toHaveValue(TODAY);
    expect(within(first).getByLabelText("Servings", { selector: "input" })).toHaveValue("1");
    expect(within(first).getByRole("radio", { name: "Eaten" })).toBeChecked();

    const reads = jest.mocked(getRecipe).mock.calls.length;
    fireEvent.click(within(sheet).getByRole("button", { name: "Log" }));
    await waitFor(() => expect(dialogs()).toHaveLength(0));
    expect(cooks.created[0].add).toEqual([expect.objectContaining({ date: TODAY, status: "eaten", servings: 1 })]);
    await waitFor(() => expect(liveToast()).toHaveTextContent("Logged a batch of Shakshuka."));
    expect(button).toHaveFocus();
    // The page reads the recipe again, so it holds the day it is now on.
    await waitFor(() => expect(getRecipe).toHaveBeenCalledTimes(reads + 1));
  });
});
