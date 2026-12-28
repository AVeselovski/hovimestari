import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred, queryWrapper } from "@/__tests__/helpers/queryClient";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries, setDaysUntracked } from "@/lib/api/days";
import { getFood } from "@/lib/api/foods";
import { getSuggestions } from "@/lib/api/gap";
import { getTargets } from "@/lib/api/targets";
import { queryKeys } from "@/lib/queryKeys";
import type { DaySummaryList } from "@hovimestari/types";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { timeout } from "./gapHarness";
import { DayHarness, FakeDays, liveToast, refused, renderDay, seededClient, serve, toasts } from "./harness";
import { TODAY, dayOf, foodEntry, withoutMark } from "./support";

// ---------------------------------------------------------------------------
// Untracked day on the Day tab, a checkbox under the log: one press on the box
// marks the shown day, whatever its date, with one request and no read, and
// the next press puts everything back. A press on its words does nothing. No
// toast stands over the box it confirms: the box and the summary say
// the state. The box shows what was pressed from the press on, never the old
// state between.
// Where things sit on the page is measured in a real browser.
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

const YESTERDAY = "2026-11-15";
const FRIDAY = "2026-11-13";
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

const control = () => document.querySelector<HTMLElement>("[data-untracked-day]")!;
const summary = () => document.querySelector<HTMLElement>("[data-day-summary]")!;
const untrackedWords = () => within(summary()).queryAllByText("Untracked");
const library = () => document.querySelector("[data-gap-section]");
/** The marked day's own state is on the page: both macros say the word, or neither. */
const landed = (untracked: boolean) => waitFor(() => expect(untrackedWords()).toHaveLength(untracked ? 2 : 0));

async function show(server: FakeDays, date: string = TODAY) {
  if (date !== TODAY) mockSearch = new URLSearchParams({ date });
  serve(server);
  const view = renderDay();
  await waitFor(() => expect(control()).not.toBeNull());
  // The week read ahead and today's list are in, so what is read later is the press's own.
  await waitFor(() => expect(getDaySummaries).toHaveBeenCalled());
  await act(async () => {});
  return view;
}

/** Every read the page may make, counted. */
const reads = () =>
  [getDay, getDaySummaries, getSuggestions, getTargets].map((fn) => jest.mocked(fn).mock.calls.length);

/** Every state the box was drawn in, from now on. */
function recordBox(): { seen: boolean[]; stop: () => void } {
  const seen = [box().checked];
  const observer = new MutationObserver(() => {
    if (seen.at(-1) !== box().checked) seen.push(box().checked);
  });
  observer.observe(document.body, { subtree: true, childList: true, attributes: true, characterData: true });
  return { seen, stop: () => observer.disconnect() };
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

describe("DayTab, Untracked day under the log", () => {
  it.each([
    ["a day with entries", [foodEntry("Quark", 250)]],
    ["an empty day", []],
  ])("stands under the log of %s, outside it, unticked, with its one line of meaning", async (_name, entries) => {
    await show(new FakeDays(entries));
    expect(box()).not.toBeChecked();
    expect(box()).toHaveAccessibleDescription("Kept out of the week's average.");
    expect(document.querySelectorAll("li[data-entry-id]")).toHaveLength(entries.length);
    // Right after the log's own section, not in it, and before the library.
    const log = document.querySelector("[data-entries-head]")!.closest("section")!;
    expect(control().previousElementSibling).toBe(log);
    expect(control().closest("ul, li, section")).toBeNull();
    expect(control().parentElement!.nextElementSibling).toBe(library());
    // Nothing of a row's form: outside the box itself, no part has a wash or a rule, in any state.
    expect(control().querySelector("[data-row-main]")).toBeNull();
    const parts = [control(), ...control().querySelectorAll("*")].filter((el) => !el.matches("input"));
    const washOrRule = /(^|:)(bg-|border(-|$)|divide-)/;
    expect(parts.flatMap((el) => [...el.classList]).filter((name) => washOrRule.test(name))).toEqual([]);
  });

  it("flips from the box and the room around it, and a press on its words does nothing", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    for (const words of ["Untracked day", "Kept out of the week's average."]) {
      fireEvent.click(within(control()).getByText(words));
      await act(async () => {});
      expect(box()).not.toBeChecked();
    }
    fireEvent.click(control());
    await act(async () => {});
    expect(setDaysUntracked).not.toHaveBeenCalled();

    // The target around the box is its label, 44px each way.
    const target = box().closest("label")!;
    expect(target).toHaveClass("relative", "after:absolute", "after:size-11");
    fireEvent.click(target);
    expect(box()).toBeChecked();
    await landed(true);
    expect(jest.mocked(setDaysUntracked).mock.calls).toEqual([[[TODAY], true]]);
  });

  it("takes its name and description from its words, which a finger exploring the screen finds too", async () => {
    await show(new FakeDays());
    expect(box()).toHaveAccessibleName("Untracked day");
    expect(box()).toHaveAccessibleDescription("Kept out of the week's average.");
    for (const words of ["Untracked day", "Kept out of the week's average."]) {
      expect(within(control()).getByText(words).closest("[aria-hidden]")).toBeNull();
    }
  });

  it("is not there before the day is", async () => {
    serve(new FakeDays());
    jest.mocked(getDay).mockReturnValue(new Promise(() => {}));
    renderDay();
    await act(async () => {});
    expect(control()).toBeNull();
  });

  it("reads a day without the field as not marked", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    serve(server);
    // A server from before the field.
    jest.mocked(getDay).mockImplementation(async (date) => withoutMark(server.day(date)));
    renderDay();
    await waitFor(() => expect(control()).not.toBeNull());
    expect(box()).not.toBeChecked();
    expect(untrackedWords()).toHaveLength(0);
    expect(summary()).toHaveTextContent("1900 to 2200 kcal");
  });
});

describe("DayTab, marking a day untracked", () => {
  it.each([
    ["today", TODAY],
    ["yesterday", YESTERDAY],
    ["an earlier day", FRIDAY],
    ["tomorrow", TOMORROW],
  ])("marks %s with one request, no read and no toast", async (_name, date) => {
    const server = new FakeDays([foodEntry("Quark", 250, { date, status: date > TODAY ? "planned" : "eaten" })]);
    await show(server, date);
    const before = reads();
    expect(library() !== null).toBe(date >= TODAY);

    fireEvent.click(box());
    await landed(true);
    await act(async () => {});
    expect(toasts()).toHaveLength(0);

    expect(jest.mocked(setDaysUntracked).mock.calls).toEqual([[[date], true]]);
    expect(reads()).toEqual(before);
    expect(box()).toBeChecked();
    // Its figures stay, its ranges give way to the word, and its library goes.
    expect(summary()).toHaveTextContent("148");
    expect(summary()).not.toHaveTextContent("1900");
    expect(library()).toBeNull();
  });

  it("puts the marked day in the cached week, and its average as the server has it", async () => {
    const server = new FakeDays([
      foodEntry("Quark", 250),
      foodEntry("Quark", 900, { date: TOMORROW, status: "planned" }),
    ]);
    const { client } = await show(server);
    const week = () => client.getQueryData<DaySummaryList>(queryKeys.dayRange(...WEEK))!;
    const before = week();
    fireEvent.click(box());
    await landed(true);
    expect(week()).toEqual(server.range(...WEEK));
    expect(week().average.withPlan.dates).toEqual([TOMORROW]);
    expect(before.average.withPlan.dates).toEqual([TODAY, TOMORROW]);
  });

  it("a second press puts back exactly the day, the week and the summary that were there, with no toast", async () => {
    const { client } = await show(
      new FakeDays([foodEntry("Quark", 250), foodEntry("Oats", 80, { status: "planned" })]),
    );
    const held = () => [client.getQueryData(queryKeys.day(TODAY)), client.getQueryData(queryKeys.dayRange(...WEEK))];
    const before = held();
    const words = summary().textContent;
    fireEvent.click(box());
    await landed(true);

    fireEvent.click(box());
    await landed(false);
    await waitFor(() => expect(library()).not.toBeNull());
    expect(jest.mocked(setDaysUntracked).mock.calls).toEqual([
      [[TODAY], true],
      [[TODAY], false],
    ]);
    expect(held()).toEqual(before);
    expect(summary().textContent).toBe(words);
    expect(toasts()).toHaveLength(0);
  });

  it("unticking takes the mark off, and reads that day's library alone, once", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    server.setUntracked([TODAY], true);
    await show(server);
    expect(box()).toBeChecked();
    expect(library()).toBeNull();
    const [days, ranges, lists] = reads();

    fireEvent.click(box());
    await landed(false);
    await waitFor(() => expect(library()).not.toBeNull());
    await act(async () => {});
    expect(reads().slice(0, 3)).toEqual([days, ranges, lists + 1]);
    expect(server.untracked.size).toBe(0);
    expect(toasts()).toHaveLength(0);
  });

  // A week away: the day's arrow, the box, the arrow, the box. A toast stands over the box on a phone.
  it("marks three days in a row through the date arrows, and no toast ever stands", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const view = await show(server);
    const days = [TODAY, TOMORROW, "2026-11-18"];
    for (const [i, date] of days.entries()) {
      if (i > 0) {
        fireEvent.click(screen.getByRole("button", { name: "Next day" }));
        view.rerender(<DayHarness />);
        await waitFor(() => expect(box()).not.toBeChecked());
      }
      fireEvent.click(box());
      await waitFor(() => expect(server.untracked.has(date)).toBe(true));
      await landed(true);
      await act(async () => {});
      expect(toasts()).toHaveLength(0);
    }
    expect(server.untracked).toEqual(new Set(days));
    expect(setDaysUntracked).toHaveBeenCalledTimes(3);
  });

  it("says nothing when another device had already marked it, and shows the mark", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    server.setUntracked([TODAY], true);
    fireEvent.click(box());
    await waitFor(() => expect(untrackedWords()).toHaveLength(2));
    await act(async () => {});
    expect(toasts()).toHaveLength(0);
    expect(box()).toBeChecked();
  });
});

// Across states: pressed, sending and stored show the same box.
describe("DayTab, the box between the press and the answer", () => {
  it("never shows the old state again, marking or taking the mark off", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    const recorded = recordBox();
    const mark = slowAnswer(server);
    fireEvent.click(box(), { detail: 1 });
    expect(box()).toBeChecked();
    await act(async () => {});
    expect(box()).toBeChecked();
    await mark();
    await landed(true);

    const unmark = slowAnswer(server);
    fireEvent.click(box(), { detail: 1 });
    expect(box()).not.toBeChecked();
    await unmark();
    await waitFor(() => expect(library()).not.toBeNull());
    recorded.stop();
    expect(recorded.seen).toEqual([false, true, false]);
  });

  it("ignores a second press while the answer is out, and takes one after it", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    const mark = slowAnswer(server);
    fireEvent.click(box());
    fireEvent.click(box());
    expect(box()).toBeChecked();
    expect(box()).toBeEnabled();
    await mark();
    await landed(true);
    expect(setDaysUntracked).toHaveBeenCalledTimes(1);
    fireEvent.click(box());
    await landed(false);
    expect(setDaysUntracked).toHaveBeenCalledTimes(2);
  });

  it("a day shown while another day's answer is out shows its own state", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    const view = await show(server);
    const mark = slowAnswer(server);
    fireEvent.click(box());
    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    view.rerender(<DayHarness />);
    await screen.findByText("Nothing planned yet.");
    expect(box()).not.toBeChecked();
    await mark();
    expect(box()).not.toBeChecked();
  });

  it("keeps focus on the box from the keyboard, through the press and the answer, both ways", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    const input = box();
    input.focus();
    for (const untracked of [true, false]) {
      const answer = slowAnswer(server);
      fireEvent.click(input, { detail: 0 });
      expect(input).toHaveFocus();
      await answer();
      await landed(untracked);
      expect(input).toHaveFocus();
    }
    expect(box()).toBe(input);
  });
});

describe("DayTab, a mark that cannot be sent or does not land", () => {
  it("sends nothing while known offline, says so, and the box stays as it was", async () => {
    await show(new FakeDays([foodEntry("Quark", 250)]));
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    try {
      fireEvent.click(box());
      await waitFor(() => expect(liveToast()).toHaveTextContent("You are offline. Changes need a connection."));
      expect(setDaysUntracked).not.toHaveBeenCalled();
      expect(box()).not.toBeChecked();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
    fireEvent.click(box());
    await landed(true);
    await waitFor(() => expect(toasts().filter((el) => !el.hasAttribute("data-ending"))).toHaveLength(0));
  });

  it("sends nothing while the app asks for today", async () => {
    await show(new FakeDays([foodEntry("Quark", 250)]));
    // The device's date runs a day ahead, and the ask it starts gets no answer: writes hold.
    clockFrom("2026-11-17T12:00:00Z");
    jest.mocked(getTargets).mockReturnValue(new Promise(() => {}));
    act(() => void window.dispatchEvent(new Event("pageshow")));
    await act(async () => {});
    fireEvent.click(box());
    await act(async () => {});
    expect(setDaysUntracked).not.toHaveBeenCalled();
    expect(box()).not.toBeChecked();
  });

  it("goes back to the day's own state when the server refuses, with no Try again", async () => {
    await show(new FakeDays([foodEntry("Quark", 250)]));
    jest.mocked(setDaysUntracked).mockRejectedValueOnce(refused(400, "invalid_request"));
    fireEvent.click(box());
    await waitFor(() => expect(liveToast()).not.toBeEmptyDOMElement());
    expect(liveToast()).not.toHaveTextContent("untracked");
    expect(within(liveToast()).queryByRole("button", { name: "Try again" })).toBeNull();
    expect(box()).not.toBeChecked();
    expect(untrackedWords()).toHaveLength(0);
    expect(library()).not.toBeNull();
  });

  it("says it could not confirm when no answer comes, and Try again sends the same state", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    await show(server);
    // The mark landed and its answer was lost.
    jest.mocked(setDaysUntracked).mockImplementationOnce(async (dates, untracked) => {
      server.setUntracked(dates, untracked);
      throw timeout();
    });
    fireEvent.click(box());
    await waitFor(() =>
      expect(liveToast()).toHaveTextContent("Could not confirm. Check your connection and try again."),
    );
    fireEvent.click(within(liveToast()).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(untrackedWords()).toHaveLength(2));
    expect(box()).toBeChecked();
    expect(jest.mocked(setDaysUntracked).mock.calls).toEqual([
      [[TODAY], true],
      [[TODAY], true],
    ]);
  });
});

// The page keeps its place while the library under the box goes: `useScrollHold` measures the entries' column,
// from the press on, and only on the day that was pressed. The pixels are measured in a real browser.
describe("DayTab, the page's scroll while the library goes", () => {
  it("holds from the press on, and lets go when another day is shown", async () => {
    const observed = jest.spyOn(ResizeObserver.prototype, "observe");
    const holds = () => observed.mock.calls.filter(([el]) => el.hasAttribute("data-scroll-hold-content")).length;
    mockSearch = new URLSearchParams();
    const server = new FakeDays([foodEntry("Quark", 250)]);
    serve(server);
    const tab = () => (
      <main>
        <DayHarness />
      </main>
    );
    const view = render(tab(), { wrapper: queryWrapper(seededClient()) });
    await waitFor(() => expect(control()).not.toBeNull());
    const content = document.querySelector<HTMLElement>("[data-scroll-hold-content]")!;
    expect(content).toContainElement(control());
    expect(content).toContainElement(library() as HTMLElement);
    expect(content.nextElementSibling).toHaveAttribute("data-scroll-hold-reserve");
    expect(holds()).toBe(0);
    fireEvent.click(box());
    expect(holds()).toBe(1);
    await waitFor(() => expect(library()).toBeNull());
    expect(holds()).toBe(1);
    const stopped = jest.spyOn(ResizeObserver.prototype, "disconnect");
    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    view.rerender(tab());
    await screen.findByText("Nothing planned yet.");
    expect(stopped).toHaveBeenCalled();
    expect(holds()).toBe(1);
    // Back on the day that was pressed, nothing is held until the next press.
    fireEvent.click(screen.getByRole("button", { name: "Previous day" }));
    view.rerender(tab());
    await screen.findByText("Quark");
    expect(holds()).toBe(1);
  });
});

// `dayOf` is the server's own computation, so a fixture and an answer agree on what the mark does.
it("a marked day has no gap and no position in either reading", () => {
  const day = dayOf([foodEntry("Quark", 250)], TODAY, TODAY, undefined, true);
  expect([day.gap, day.eaten.energy, day.withPlan.energy, day.withPlan.protein]).toEqual([null, null, null, null]);
});
