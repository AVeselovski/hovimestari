import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries, setDaysUntracked } from "@/lib/api/days";
import { getFood } from "@/lib/api/foods";
import { getSuggestions } from "@/lib/api/gap";
import { getTargets } from "@/lib/api/targets";
import { queryKeys } from "@/lib/queryKeys";
import type { Day, DaySummaryList } from "@hovimestari/types";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FakeDays, liveToast, renderDay, rowNames, rowOf, serve } from "./harness";
import { TODAY, foodEntry } from "./support";

// ---------------------------------------------------------------------------
// What is done to the entries of an untracked day leaves its mark alone: a
// mark eaten, a save, a move away and in, a removal, a copy in and out, and
// the Undo of each. The mark is the date's, so an entry never carries it.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn(), setDaysUntracked: jest.fn() }));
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
  copyEntries: jest.fn(),
  removeEntries: jest.fn(),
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
}));

// The date in the address follows router.replace, as in the app. A test rerenders to show it.
let mockSearch = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: (url: string) => (mockSearch = new URLSearchParams(url.split("?")[1] ?? "")),
    push: jest.fn(),
  }),
  useSearchParams: () => mockSearch,
  usePathname: () => "/",
}));

const TOMORROW = "2026-11-17";
const WEEK = ["2026-11-16", "2026-11-22"] as const;

beforeEach(() => {
  mockSearch = new URLSearchParams();
  // The fixture's day is today on the device, so nothing asks for today before the test starts.
  clockFrom(`${TODAY}T12:00:00Z`);
  setTestLocale("en-GB");
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, getDaySummaries, setDaysUntracked, getSuggestions, getTargets, getFood]) {
    jest.mocked(fn).mockReset();
  }
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});
afterEach(() => jest.restoreAllMocks());

const box = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "Untracked day" });

/** Today marked, with one entry eaten and one planned, and tomorrow not marked. */
async function show(marked = TODAY) {
  const server = new FakeDays([foodEntry("Quark", 250), foodEntry("Oats", 80, { status: "planned" })]);
  server.setUntracked([marked], true);
  serve(server);
  const { client } = renderDay();
  await screen.findByText("Quark");
  await waitFor(() => expect(client.getQueryData(queryKeys.dayRange(...WEEK))).toBeDefined());
  const markOf = (date: string) => client.getQueryData<Day>(queryKeys.day(date))?.untracked;
  const week = () => client.getQueryData<DaySummaryList>(queryKeys.dayRange(...WEEK))!;
  return { server, markOf, week };
}

async function openEntry(name: string): Promise<HTMLElement> {
  fireEvent.click(within(rowOf(name)).getByRole("button", { name: new RegExp(`^${name}`) }));
  return screen.findByRole("dialog", { name });
}
const press = (within_: HTMLElement, name: string) =>
  fireEvent.click(within(within_).getByRole("button", { name }), { detail: 1 });

/** Today is marked everywhere it is held: the row, the summary, the cached day and the cached week. */
async function stillMarked(view: Awaited<ReturnType<typeof show>>): Promise<void> {
  expect(box()).toBeChecked();
  expect(within(document.querySelector<HTMLElement>("[data-day-summary]")!).getAllByText("Untracked")).toHaveLength(2);
  expect(document.querySelector("[data-gap-section]")).toBeNull();
  expect(view.markOf(TODAY)).toBe(true);
  await waitFor(() => expect(view.week()).toEqual(view.server.range(...WEEK)));
  expect(view.week().days[0]!.untracked).toBe(true);
  expect(view.week().average.withPlan.dates).not.toContain(TODAY);
}

it("marking an entry eaten and undoing it keep the day's mark", async () => {
  const view = await show();
  fireEvent.click(screen.getByRole("button", { name: "Mark Oats eaten" }));
  await waitFor(() => expect(liveToast()).toHaveTextContent("Marked Oats eaten."));
  await stillMarked(view);
  press(liveToast(), "Undo");
  await screen.findByRole("button", { name: "Mark Oats eaten" });
  await stillMarked(view);
});

it("removing an entry and undoing it keep the day's mark", async () => {
  const view = await show();
  press(await openEntry("Quark"), "Remove entry");
  await waitFor(() => expect(rowNames()).toEqual(["Oats"]));
  await stillMarked(view);
  press(liveToast(), "Undo");
  await waitFor(() => expect(rowNames()).toEqual(["Quark", "Oats"]));
  await stillMarked(view);
});

it("saving an amount and undoing it keep the day's mark", async () => {
  const view = await show();
  const sheet = await openEntry("Quark");
  fireEvent.change(within(sheet).getByLabelText("Amount", { selector: "input" }), { target: { value: "300" } });
  press(sheet, "Save");
  await waitFor(() => expect(liveToast()).toHaveTextContent("Saved Quark."));
  await stillMarked(view);
  press(liveToast(), "Undo");
  await waitFor(() => expect(view.server.entries[0]!.grams).toBe(250));
  await stillMarked(view);
});

it("moving an entry to another day takes no mark with it, and its Undo changes neither", async () => {
  const view = await show();
  const sheet = await openEntry("Oats");
  fireEvent.change(sheet.querySelector<HTMLInputElement>('input[type="date"]')!, { target: { value: TOMORROW } });
  press(sheet, "Save");
  await waitFor(() => expect(liveToast()).toHaveTextContent("Moved Oats to tomorrow."));
  await stillMarked(view);
  expect(view.markOf(TOMORROW)).toBe(false);
  press(liveToast(), "Undo");
  await waitFor(() => expect(rowNames()).toEqual(["Quark", "Oats"]));
  await stillMarked(view);
  expect(view.markOf(TOMORROW)).toBe(false);
});

it.each([
  ["from a marked day leaves the other day unmarked", TODAY],
  ["to a marked day leaves it marked", TOMORROW],
])("copying entries %s, and so does its Undo", async (_name, marked) => {
  const view = await show(marked);
  fireEvent.click(screen.getByRole("button", { name: "Copy" }));
  const sheet = await screen.findByRole("dialog", { name: "Copy entries" });
  fireEvent.change(within(sheet).getByLabelText("To"), { target: { value: TOMORROW } });
  press(sheet, "Copy");
  await waitFor(() => expect(liveToast()).toHaveTextContent("Copied 2 entries to tomorrow."));
  const marks = () => [view.markOf(TODAY), view.markOf(TOMORROW)];
  expect(marks()).toEqual([marked === TODAY, marked === TOMORROW]);
  press(liveToast(), "Undo");
  await waitFor(() => expect(view.server.entries).toHaveLength(2));
  await waitFor(() => expect(view.week()).toEqual(view.server.range(...WEEK)));
  expect(marks()).toEqual([marked === TODAY, marked === TOMORROW]);
});
