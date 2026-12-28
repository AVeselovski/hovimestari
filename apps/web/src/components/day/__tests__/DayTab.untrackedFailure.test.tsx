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
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { timeout } from "./gapHarness";
import { DayHarness, FakeDays, liveToast, refused, renderDay, serve, toasts } from "./harness";
import { TODAY, foodEntry } from "./support";

// ---------------------------------------------------------------------------
// How long an untracked mark's failure line stands: until a mark of the same
// day lands. A mark of another day leaves it, because nothing else says that
// this one was not confirmed, and it never closes another action's line.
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

beforeEach(() => {
  mockSearch = new URLSearchParams();
  // The fixture's day is today on the device, so nothing asks for today before the test starts.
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

/** The marked day's own state is on the page: both macros say the word. */
const landed = () =>
  waitFor(() => {
    const summary = document.querySelector<HTMLElement>("[data-day-summary]")!;
    expect(within(summary).queryAllByText("Untracked")).toHaveLength(2);
  });
/** The toasts on screen, closing ones left out. */
const standing = () => toasts().filter((el) => !el.hasAttribute("data-ending"));

async function show(server: FakeDays) {
  serve(server);
  const view = renderDay();
  await screen.findByRole("checkbox", { name: "Untracked day" });
  await act(async () => {});
  return view;
}

/** The server stores the mark at once, and answers when told to. */
function slowAnswer(server: FakeDays) {
  const gate = deferred<void>();
  jest.mocked(setDaysUntracked).mockImplementationOnce(async (dates, untracked) => {
    const answer = server.setUntracked(dates, untracked);
    await gate.promise;
    return answer;
  });
  return () => act(async () => gate.resolve());
}

describe("DayTab, a failure line after a mark that lands", () => {
  it.each([
    ["a mark that got no answer", () => jest.mocked(setDaysUntracked).mockRejectedValueOnce(timeout())],
    ["a refused mark", () => jest.mocked(setDaysUntracked).mockRejectedValueOnce(refused(400, "invalid_request"))],
  ])("the line of %s goes once a press on the box lands", async (_name, fail) => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    fail();
    fireEvent.click(box());
    await waitFor(() => expect(liveToast()).not.toBeEmptyDOMElement());
    const answer = slowAnswer(server);
    fireEvent.click(box());
    await act(async () => {});
    // It stands until the answer says the mark landed.
    expect(standing()).toHaveLength(1);
    await answer();
    await landed();
    expect(standing()).toHaveLength(0);
  });

  it("leaves another action's line alone", async () => {
    const server = new FakeDays([foodEntry("Quark", 250), foodEntry("Oats", 80, { status: "planned" })]);
    await show(server);
    // The mark's own failure is replaced by an entry's line, and that one is not the mark's to close.
    jest.mocked(setDaysUntracked).mockRejectedValueOnce(timeout());
    fireEvent.click(box());
    await waitFor(() => expect(liveToast()).toHaveTextContent("Could not confirm."));
    fireEvent.click(screen.getByRole("button", { name: "Mark Oats eaten" }));
    await waitFor(() => expect(liveToast()).toHaveTextContent("Marked Oats eaten."));
    fireEvent.click(box());
    await landed();
    await act(async () => {});
    expect(liveToast()).toHaveTextContent("Marked Oats eaten.");
  });

  it("leaves another day's line, and that day's own press clears it", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const view = await show(server);
    // Today's answer is slow, so tomorrow is marked before it is known that today's was lost.
    const today = deferred<void>();
    jest.mocked(setDaysUntracked).mockImplementationOnce(async () => {
      await today.promise;
      throw timeout();
    });
    fireEvent.click(box());
    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    view.rerender(<DayHarness />);
    await screen.findByText("Nothing planned yet.");
    const tomorrow = slowAnswer(server);
    fireEvent.click(box());
    await act(async () => today.resolve());
    await waitFor(() => expect(liveToast()).toHaveTextContent("Could not confirm."));

    await tomorrow();
    await landed();
    expect(liveToast()).toHaveTextContent("Could not confirm.");
    expect(within(liveToast()).getByRole("button", { name: "Try again" })).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
    view.rerender(<DayHarness />);
    await screen.findByText("Quark");
    expect(box()).not.toBeChecked();
    fireEvent.click(box());
    await landed();
    expect(standing()).toHaveLength(0);
    expect(server.untracked).toEqual(new Set([TODAY, "2026-11-17"]));
  });
});
