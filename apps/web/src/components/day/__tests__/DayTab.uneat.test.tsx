import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { patchEntry, removeEntry, restoreEntry, setEntriesStatus } from "@/lib/api/entries";
import { getFood } from "@/lib/api/foods";
import { getTargets } from "@/lib/api/targets";
import type { EntryStatus } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { timeout } from "./gapHarness";
import { FakeDays, liveToast, renderDay, rowOf, serve } from "./harness";
import { TODAY, estimateEntry, foodEntry, recipeEntry } from "./support";

// ---------------------------------------------------------------------------
// Un-eat from the check: a tap on an eaten entry's check marks it planned,
// with Undo, through the same path as a mark eaten. The circle still marks
// eaten. A future day's dashed circle is no button.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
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

let searchParams = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => searchParams,
  usePathname: () => "/",
}));

const SERVING = { energyKcal: 365.1, proteinG: 21.78, carbsG: 9.87, fatG: 25.69 };
const YESTERDAY = "2026-11-15";

const check = (name: string) => within(rowOf(name)).getByRole("button", { name: `Mark ${name} planned` });
const circle = (name: string) => within(rowOf(name)).getByRole("button", { name: `Mark ${name} eaten` });
const statusesSent = (): EntryStatus[] => jest.mocked(setEntriesStatus).mock.calls.map(([, status]) => status);

beforeEach(() => {
  searchParams = new URLSearchParams();
  // The fixture's day is today on the device, so nothing asks for today before the test starts.
  clockFrom(`${TODAY}T12:00:00Z`);
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [getDay, setEntriesStatus, patchEntry, removeEntry, restoreEntry, getTargets, getFood]) {
    jest.mocked(fn).mockReset();
  }
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});
afterEach(() => jest.restoreAllMocks());

describe("DayTab, the check marks an entry planned", () => {
  it("is a button named Mark Shakshuka planned, a tap sends planned for that id alone, and Undo sends eaten", async () => {
    const server = new FakeDays([recipeEntry("Shakshuka", 1, SERVING), foodEntry("Oats", 80)]);
    serve(server);
    renderDay();
    await screen.findByText("Shakshuka");
    const shakshuka = server.entries[0];

    fireEvent.click(check("Shakshuka"));
    await waitFor(() => expect(circle("Shakshuka")).toBeInTheDocument());
    expect(setEntriesStatus).toHaveBeenCalledTimes(1);
    expect(setEntriesStatus).toHaveBeenCalledWith([shakshuka.id], "planned");
    expect(statusesSent()).not.toContain("eaten");
    expect(server.entries[0].status).toBe("planned");
    // Oats keeps its check.
    expect(check("Oats")).toBeInTheDocument();
    expect(within(liveToast()).getByText("Marked Shakshuka planned.")).toBeInTheDocument();

    fireEvent.click(within(liveToast()).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(check("Shakshuka")).toBeInTheDocument());
    expect(setEntriesStatus).toHaveBeenLastCalledWith([shakshuka.id], "eaten");
    expect(server.entries[0].status).toBe("eaten");
  });

  it("the circle still sends eaten and never planned, and its Undo sends planned", async () => {
    const server = new FakeDays([foodEntry("Quark", 250, { status: "planned" })]);
    serve(server);
    renderDay();
    await screen.findByText("Quark");
    fireEvent.click(circle("Quark"));
    await waitFor(() => expect(check("Quark")).toBeInTheDocument());
    expect(statusesSent()).toEqual(["eaten"]);
    expect(within(liveToast()).getByText("Marked Quark eaten.")).toBeInTheDocument();
    fireEvent.click(within(liveToast()).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(circle("Quark")).toBeInTheDocument());
    expect(statusesSent()).toEqual(["eaten", "planned"]);
  });

  it("marks an estimate and an entry from a batch planned like any entry", async () => {
    const cook = { id: "00000000-0000-4000-9000-00000000c00c", date: TODAY, servings: 3, differs: true };
    const server = new FakeDays([
      estimateEntry("Lunch out", SERVING),
      recipeEntry("Lentil soup", 1.5, SERVING, { cook }),
    ]);
    serve(server);
    renderDay();
    await screen.findByText("Lunch out");
    fireEvent.click(check("Lunch out"));
    await waitFor(() => expect(circle("Lunch out")).toBeInTheDocument());
    expect(setEntriesStatus).toHaveBeenLastCalledWith([server.entries[0].id], "planned");
    fireEvent.click(check("Lentil soup"));
    await waitFor(() => expect(circle("Lentil soup")).toBeInTheDocument());
    expect(setEntriesStatus).toHaveBeenLastCalledWith([server.entries[1].id], "planned");
    expect(statusesSent()).toEqual(["planned", "planned"]);
  });

  it("keeps focus on the mark after a press from the keyboard, as it turns both ways", async () => {
    serve(new FakeDays([foodEntry("Quark", 250)]));
    renderDay();
    await screen.findByText("Quark");
    const mark = check("Quark");
    mark.focus();
    fireEvent.click(mark, { detail: 0 });
    await waitFor(() => expect(circle("Quark")).toBeInTheDocument());
    // One element in both states, so focus stays where the press was.
    expect(circle("Quark")).toBe(mark);
    expect(document.activeElement).toBe(mark);
    fireEvent.click(mark, { detail: 0 });
    await waitFor(() => expect(check("Quark")).toBe(mark));
    expect(document.activeElement).toBe(mark);
  });

  it("keeps the row's height and its main button's place the same eaten, planned and busy", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    serve(server);
    let answer: () => void = () => {};
    jest.mocked(setEntriesStatus).mockImplementationOnce(
      (ids, status) =>
        new Promise((resolve) => {
          answer = () => resolve(server.status(ids, status));
        }),
    );
    renderDay();
    await screen.findByText("Quark");
    // jsdom lays nothing out, so this pins what fixes the row's box: the same
    // nodes, in the same order, with the same classes. The pixels are measured
    // in a real browser.
    const shape = () => {
      const li = rowOf("Quark");
      const [mark, main] = [...li.children] as HTMLElement[];
      // The mark's 44 px round shape, which holds the icon and the busy ring.
      const markShape = mark.querySelector<HTMLElement>("[data-mark-shape]")!;
      return {
        li,
        liClass: li.className,
        mark,
        markClass: mark.className,
        markShape,
        markShapeClass: markShape.className,
        main,
        mainClass: main.className,
      };
    };
    const eaten = shape();
    fireEvent.click(check("Quark"));
    const busy = shape();
    expect(busy.mark).toHaveAttribute("aria-busy", "true");
    act(() => answer());
    await waitFor(() => expect(circle("Quark")).toBeInTheDocument());
    const planned = shape();
    for (const state of [busy, planned]) {
      expect(state.li).toBe(eaten.li);
      expect(state.liClass).toBe(eaten.liClass);
      expect(state.mark).toBe(eaten.mark);
      expect(state.markClass).toBe(eaten.markClass);
      expect(state.markShape).toBe(eaten.markShape);
      expect(state.markShapeClass).toBe(eaten.markShapeClass);
      expect(state.main).toBe(eaten.main);
      expect(state.mainClass).toBe(eaten.mainClass);
    }
    // The 44 px box moved into the mark's shape, inside the button that grows into the gutter.
    expect(eaten.markClass.split(/\s+/)).toContain("shrink-0");
    expect(eaten.markShapeClass.split(/\s+/)).toEqual(expect.arrayContaining(["size-11", "shrink-0"]));
  });
});

describe("DayTab, the check where it cannot send", () => {
  it("sends nothing while known offline, and says so", async () => {
    serve(new FakeDays([foodEntry("Quark", 250)]));
    renderDay();
    await screen.findByText("Quark");
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    act(() => void window.dispatchEvent(new Event("offline")));
    try {
      fireEvent.click(check("Quark"));
      await waitFor(() => expect(liveToast()).toHaveTextContent("You are offline. Changes need a connection."));
      expect(setEntriesStatus).not.toHaveBeenCalled();
      expect(check("Quark")).toBeInTheDocument();
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });

  it("is unavailable while the app asks for today, and a press sends nothing", async () => {
    serve(new FakeDays([foodEntry("Quark", 250)]));
    renderDay();
    await screen.findByText("Quark");
    // The device's date runs a day ahead, and the ask it starts gets no answer: writes hold.
    clockFrom("2026-11-17T12:00:00Z");
    jest.mocked(getTargets).mockReturnValue(new Promise(() => {}));
    act(() => void window.dispatchEvent(new Event("pageshow")));
    await waitFor(() => expect(check("Quark")).toHaveAttribute("aria-disabled", "true"));
    fireEvent.click(check("Quark"));
    await act(async () => {});
    expect(setEntriesStatus).not.toHaveBeenCalled();
  });

  it("says it could not confirm an un-eat that timed out, and Try again sends planned again", async () => {
    const server = new FakeDays([foodEntry("Quark", 250)]);
    serve(server);
    renderDay();
    await screen.findByText("Quark");
    jest.mocked(setEntriesStatus).mockRejectedValueOnce(timeout());
    fireEvent.click(check("Quark"));
    const toast = await waitFor(() => liveToast());
    expect(toast).toHaveTextContent("Could not confirm. Check your connection and try again.");
    expect(check("Quark")).toBeInTheDocument();
    fireEvent.click(within(toast).getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(circle("Quark")).toBeInTheDocument());
    const calls = jest.mocked(setEntriesStatus).mock.calls;
    expect(calls).toEqual([
      [[server.entries[0].id], "planned"],
      [[server.entries[0].id], "planned"],
    ]);
    await waitFor(() => expect(liveToast()).toHaveTextContent("Marked Quark planned."));
  });
});

describe("DayTab, un-eat on other days", () => {
  it("on a past day, counts the entry as not marked eaten and shows Mark all eaten", async () => {
    serve(new FakeDays([foodEntry("Quark", 250, { date: YESTERDAY }), foodEntry("Oats", 80, { date: YESTERDAY })]));
    searchParams = new URLSearchParams({ date: YESTERDAY });
    renderDay();
    await screen.findByText("Quark");
    expect(screen.queryByRole("button", { name: "Mark all eaten" })).toBeNull();
    expect(document.querySelector('[data-note="unmarked"]')).toHaveTextContent(/^$/);

    fireEvent.click(check("Quark"));
    await waitFor(() =>
      expect(document.querySelector('[data-note="unmarked"]')).toHaveTextContent(
        "1 planned entry was not marked eaten.",
      ),
    );
    expect(screen.getByRole("button", { name: "Mark all eaten" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copy" })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent("never marked");
  });

  it("draws a future day's planned entry as a dashed circle that is no button", async () => {
    const tomorrow = "2026-11-17";
    serve(new FakeDays([foodEntry("Quark", 250, { status: "planned", date: tomorrow })]));
    searchParams = new URLSearchParams({ date: tomorrow });
    renderDay();
    await screen.findByText("Quark");
    const mark = rowOf("Quark").querySelector('[data-mark="future"]')!;
    expect(mark).toHaveAttribute("role", "img");
    expect(mark.closest("button")).toBeNull();
    expect(within(rowOf("Quark")).queryByRole("button", { name: /^Mark Quark/ })).toBeNull();
  });
});
