import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries, setDaysUntracked } from "@/lib/api/days";
import { setEntriesStatus } from "@/lib/api/entries";
import { getFood } from "@/lib/api/foods";
import { getSuggestions } from "@/lib/api/gap";
import { getTargets } from "@/lib/api/targets";
import { queryKeys } from "@/lib/queryKeys";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { FakeDays, renderDay, serve } from "./harness";
import { TODAY, foodEntry } from "./support";

// ---------------------------------------------------------------------------
// A mark and the week sheet at the same time: whatever lands in whatever
// order, the day and the week end as the server has them. The same across
// midnight is in DayTab.midnight.test.tsx.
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

const WEEK = ["2026-11-16", "2026-11-22"] as const;

beforeEach(() => {
  mockSearch = new URLSearchParams();
  clockFrom(`${TODAY}T12:00:00Z`);
  setTestLocale("en-GB");
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, getDaySummaries, setDaysUntracked, setEntriesStatus, getSuggestions, getTargets, getFood]) {
    jest.mocked(fn).mockReset();
  }
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});
afterEach(() => jest.restoreAllMocks());

const box = () => screen.getByRole<HTMLInputElement>("checkbox", { name: "Untracked day" });
const weekRow = () => document.querySelector<HTMLElement>(`[data-week-row="${TODAY}"]`)!;

/** The server stores the mark at once, and its answer lands when told to. */
function slowMark(server: FakeDays) {
  const gate = deferred<void>();
  jest.mocked(setDaysUntracked).mockImplementationOnce(async (dates, untracked) => {
    const answer = server.setUntracked(dates, untracked);
    await gate.promise;
    return answer;
  });
  return () => act(async () => gate.resolve());
}

async function openWeek(): Promise<void> {
  fireEvent.click(screen.getByRole("button", { name: "Week" }));
  await screen.findByRole("dialog", { name: "16 to 22 Nov" });
}

it("a week still on its first read when the mark lands loads, and shows the mark", async () => {
  const server = new FakeDays([foodEntry("Quark", 250)]);
  serve(server);
  // The first read of the week, asked before the mark, takes longer than it.
  const first = deferred<void>();
  jest.mocked(getDaySummaries).mockImplementationOnce(async (from, to) => {
    const old = server.range(from, to);
    await first.promise;
    return old;
  });
  renderDay();
  await screen.findByText("Quark");
  const land = slowMark(server);
  fireEvent.click(box());
  await openWeek();
  expect(document.querySelector("[data-week-frame]")).toHaveAttribute("aria-busy", "true");

  await land();
  await act(async () => first.resolve());
  await waitFor(() => expect(document.querySelector("[data-week-frame]")).not.toHaveAttribute("aria-busy"));
  expect(within(weekRow()).getByRole("rowheader")).toHaveTextContent("Untracked");
  expect(weekRow().querySelector("[data-week-untracked]")).not.toBeNull();
});

it("a mark and an entry write out together end as the server has them, when the mark's older answer lands last", async () => {
  const server = new FakeDays([foodEntry("Quark", 250), foodEntry("Oats", 80, { status: "planned" })]);
  serve(server);
  const { client } = renderDay();
  await screen.findByText("Quark");
  const land = slowMark(server);
  fireEvent.click(box());
  // The entry is marked eaten after the server answered the mark, and answered first.
  fireEvent.click(screen.getByRole("button", { name: "Mark Oats eaten" }));
  await openWeek();
  await waitFor(() => expect(client.getQueryData(queryKeys.day(TODAY))).toEqual(server.day(TODAY)));
  const reads = jest.mocked(getDay).mock.calls.filter(([date]) => date === TODAY).length;

  await land();
  await waitFor(() => expect(client.getQueryData(queryKeys.day(TODAY))).toEqual(server.day(TODAY)));
  await waitFor(() => expect(client.getQueryData(queryKeys.dayRange(...WEEK))).toEqual(server.range(...WEEK)));
  expect(server.day(TODAY)).toMatchObject({ untracked: true, entries: [{ status: "eaten" }, { status: "eaten" }] });
  expect(document.querySelector<HTMLInputElement>("[data-untracked-row] input")!.checked).toBe(true);
  expect(jest.mocked(getDay).mock.calls.filter(([date]) => date === TODAY)).toHaveLength(reads + 1);
});
