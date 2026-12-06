import type { AuthContextValue } from "@/contexts/AuthContext";
import { getGroceryList, setGroceryTicks } from "@/lib/api/groceries";
import type { GroceryList } from "@hovimestari/types";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { fakeAuth, TEST_USER } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { deferred, queryWrapper } from "../../../__tests__/helpers/queryClient";
import { lineOf, LIST_ID, NOW, OTHER_LIST_ID, tickMark, week } from "./groceryFixtures";
import {
  App,
  GARLIC,
  goOffline,
  goOnline,
  itemOf,
  ONION,
  OTHER_USER,
  refetch,
  refusal,
  row,
  sent,
  settle,
  stored,
  timeout,
  waitingCount,
} from "./tickOutboxHarness";

// The tick outbox, driven the way the screen drives it: a press through
// `useTick`, the list read through its query, the server behind
// `lib/api/groceries`. Each case was run against the code with the outbox's
// rule taken out, and failed. The cue, retries and storage are in
// `tickOutboxRetry.test.tsx`.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryTicks: jest.fn(),
}));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth }));

const getList = jest.mocked(getGroceryList);
const sendTicks = jest.mocked(setGroceryTicks);

beforeEach(() => {
  clockFrom(NOW);
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  getList.mockReset().mockResolvedValue(week());
  sendTicks.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.useRealTimers();
  jest.restoreAllMocks();
  localStorage.clear();
});

describe("ticking a line", () => {
  it("sends the tick with what the line showed, and holds it against a read that left before it", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    // A read leaves before the press and lands after the server confirmed it, with the old state.
    const oldRead = deferred<GroceryList>();
    getList.mockReturnValueOnce(oldRead.promise);
    let reading: Promise<unknown> = Promise.resolve();
    act(() => {
      reading = refetch();
    });
    fireEvent.click(row("Sipuli"));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    const list = week();
    expect(sent()).toEqual([
      [LIST_ID, { ticked: true, lines: [{ key: ONION, seen: tickMark(list, lineOf(list, ONION)).seen }] }],
    ]);
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    await act(async () => {
      oldRead.resolve(week());
      await reading;
    });
    // The cache tells its observers on the next task.
    await act(() => settle());
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    // A read that starts after the confirmation lands as the server has it: here another device unticked
    // the line meanwhile, so the press stops drawing over the server's state. The outbox hears of the read
    // through the cache's batched notices, so the test waits for the state.
    getList.mockResolvedValueOnce(week());
    await act(() => refetch());
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("aria-checked", "false"));
    expect(row("Sipuli")).toHaveAttribute("data-entry", "none");
  });

  it("holds a tick while offline, says it waits, and sends it when the connection returns", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    fireEvent.click(row("Sipuli"));
    fireEvent.click(row("Valkosipuli"));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    expect(waitingCount()).toBe("2");
    await act(() => settle());
    expect(sendTicks).not.toHaveBeenCalled();
    expect(Object.keys(stored())).toEqual(expect.arrayContaining([itemOf(ONION), itemOf(GARLIC)]));
    goOnline();
    await waitFor(() => expect(waitingCount()).toBe("0"));
    expect(sent().map(([, b]) => [b.ticked, b.lines[0]!.key])).toEqual([
      [true, ONION],
      [true, GARLIC],
    ]);
    expect(stored()).toEqual({});
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });

  it("sends two quick presses on one line in order, the second after the first", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    const first = deferred<void>();
    sendTicks.mockReturnValueOnce(first.promise);
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    // The second press comes while the first is on its way.
    fireEvent.click(row("Sipuli"));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    await act(() => settle());
    expect(sendTicks).toHaveBeenCalledTimes(1);
    await act(async () => first.resolve());
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(2));
    expect(sent().map(([, b]) => b.ticked)).toEqual([true, false]);
    await waitFor(() => expect(waitingCount()).toBe("0"));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
  });

  it("replays three presses on one line as one, after the app was closed", async () => {
    const closed = render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    for (let i = 0; i < 3; i += 1) fireEvent.click(row("Sipuli"));
    expect(waitingCount()).toBe("1");
    closed.unmount();
    act(() => onlineManager.setOnline(true));
    render(<App />);
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    expect(sent()[0]![1].ticked).toBe(true);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    await waitFor(() => expect(waitingCount()).toBe("0"));
    expect(stored()).toEqual({});
  });
});

describe("a failed tick", () => {
  it("is tried again after a timeout, 2 then 4 seconds later, and never rolls back meanwhile", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    sendTicks.mockRejectedValueOnce(timeout()).mockRejectedValueOnce(timeout()).mockResolvedValueOnce(undefined);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(10));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    expect(waitingCount()).toBe("1");
    await act(() => jest.advanceTimersByTimeAsync(2000));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    await act(() => jest.advanceTimersByTimeAsync(3900));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    await act(() => jest.advanceTimersByTimeAsync(200));
    expect(sendTicks).toHaveBeenCalledTimes(3);
    expect(waitingCount()).toBe("0");
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });

  it("is not tried again after a refusal: the row shows the server's state and the toast names the line", async () => {
    sendTicks.mockRejectedValue(refusal(400, "invalid_request"));
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    fireEvent.click(row("Sipuli"));
    expect(await screen.findByText("Could not save the tick on Sipuli.")).toBeInTheDocument();
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    expect(stored()).toEqual({});
    await act(() => settle());
    expect(sendTicks).toHaveBeenCalledTimes(1);
  });

  it("is not tried again forever against a server without the list (404)", async () => {
    sendTicks.mockRejectedValue(refusal(404, "not_found"));
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    fireEvent.click(row("Sipuli"));
    expect(await screen.findByText("Could not save the tick on Sipuli.")).toBeInTheDocument();
    expect(sendTicks).toHaveBeenCalledTimes(1);
    expect(waitingCount()).toBe("0");
  });

  it("on a list that changed drops every tick of that list, reads it again, and counts them", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    fireEvent.click(row("Sipuli"));
    fireEvent.click(row("Valkosipuli"));
    sendTicks.mockRejectedValue(refusal(409, "grocery_list_changed"));
    const reads = getList.mock.calls.length;
    goOnline();
    expect(await screen.findByText("The list changed, so 2 ticks were not saved.")).toBeInTheDocument();
    expect(stored()).toEqual({});
    expect(waitingCount()).toBe("0");
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    await waitFor(() => expect(getList.mock.calls.length).toBeGreaterThan(reads));
  });

  it("keeps two lists' ticks apart: a refusal for one list drops only that list's", async () => {
    // A tick stored for a list the server replaced, and one pressed on the list there is now.
    localStorage.setItem(
      itemOf(GARLIC, OTHER_LIST_ID),
      JSON.stringify({
        v: 1,
        ticked: true,
        seen: { from: "2026-11-30", to: "2026-12-06", recipes: [] },
        at: 1,
        name: "Valkosipuli",
      }),
    );
    const otherAnswer = deferred<void>();
    const thisAnswer = deferred<void>();
    sendTicks.mockImplementation((listId) => (listId === OTHER_LIST_ID ? otherAnswer.promise : thisAnswer.promise));
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(2));
    // The replaced list's tick is refused while this list's tick is still on its way.
    await act(async () => otherAnswer.reject(refusal(409, "grocery_list_changed")));
    expect(await screen.findByText("The list changed, so 1 tick was not saved.")).toBeInTheDocument();
    expect(Object.keys(stored())).toEqual([itemOf(ONION)]);
    // This list's press is still on its way, with no failure: it waits, and shows no cue.
    expect(row("Sipuli")).toHaveAttribute("data-entry", "waiting");
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "false");
    await act(async () => thisAnswer.resolve());
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    expect(stored()).toEqual({});
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });
});

describe("the outbox per user and per device", () => {
  it("never shows or sends another user's ticks", async () => {
    localStorage.setItem(
      itemOf(ONION, LIST_ID, OTHER_USER.id),
      JSON.stringify({
        v: 1,
        ticked: true,
        seen: { from: "2026-12-07", to: "2026-12-13", recipes: [] },
        at: 1,
        name: "Sipuli",
      }),
    );
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    await act(() => settle());
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    expect(waitingCount()).toBe("0");
    expect(sendTicks).not.toHaveBeenCalled();
  });

  it("with no user yet reads, replays and accepts nothing, and replays once the user arrives", async () => {
    localStorage.setItem(
      itemOf(GARLIC),
      JSON.stringify({
        v: 1,
        ticked: true,
        seen: { from: "2026-12-07", to: "2026-12-13", recipes: [] },
        at: 1,
        name: "Valkosipuli",
      }),
    );
    mockAuth = fakeAuth("loading");
    const view = render(<App key="anonymous" />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    fireEvent.click(row("Sipuli"));
    await act(() => settle());
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    expect(row("Valkosipuli")).toHaveAttribute("aria-checked", "false");
    expect(sendTicks).not.toHaveBeenCalled();
    expect(Object.keys(stored())).toEqual([itemOf(GARLIC)]);
    // The renewal lands: the signed-in tree mounts again under the user's key.
    mockAuth = fakeAuth("authenticated");
    view.rerender(<App key={TEST_USER.id} />);
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    expect(sent()[0]![1].lines[0]!.key).toBe(GARLIC);
  });

  it("shows a tick waiting in another tab, and sends it when that tab was closed and the connection returns", async () => {
    const tabA = render(<App />);
    const tabB = render(<App />).container;
    await waitFor(() => expect(within(tabA.container).getAllByRole("checkbox").length).toBeGreaterThan(0));
    await waitFor(() => expect(within(tabB).getAllByRole("checkbox").length).toBeGreaterThan(0));
    goOffline();
    fireEvent.click(row("Sipuli", tabA.container));
    const item = itemOf(ONION);
    act(() => {
      window.dispatchEvent(
        new StorageEvent("storage", { key: item, oldValue: null, newValue: localStorage.getItem(item) }),
      );
    });
    expect(row("Sipuli", tabB)).toHaveAttribute("aria-checked", "true");
    expect(row("Sipuli", tabB)).toHaveAttribute("data-waiting", "true");
    expect(waitingCount(tabB)).toBe("1");
    tabA.unmount();
    goOnline();
    await waitFor(() => expect(waitingCount(tabB)).toBe("0"));
    expect(sent().map(([, b]) => [b.ticked, b.lines[0]!.key])).toEqual([[true, ONION]]);
    expect(stored()).toEqual({});
  });

  it("stops counting a tick another tab saw confirmed", async () => {
    const tabA = render(<App />).container;
    const tabB = render(<App />).container;
    await waitFor(() => expect(within(tabA).getAllByRole("checkbox").length).toBeGreaterThan(0));
    await waitFor(() => expect(within(tabB).getAllByRole("checkbox").length).toBeGreaterThan(0));
    goOffline();
    fireEvent.click(row("Sipuli", tabA));
    const item = itemOf(ONION);
    const value = localStorage.getItem(item);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: item, oldValue: null, newValue: value }));
    });
    expect(waitingCount(tabB)).toBe("1");
    // Tab A's tick is confirmed there, and its item removed.
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: item, oldValue: value, newValue: null }));
    });
    expect(waitingCount(tabB)).toBe("0");
    expect(row("Sipuli", tabB)).toHaveAttribute("aria-checked", "true");
  });

  it("keeps ticks in memory when the device's storage throws, and says to keep the app open", async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    fireEvent.click(row("Sipuli"));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    expect(waitingCount()).toBe("1 memory");
    goOnline();
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(waitingCount()).toBe("0 memory"));
  });
});

describe("sending only what is still to send", () => {
  it("sends only the last of presses made before the first one went out", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    for (let i = 0; i < 3; i += 1) fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    await act(() => settle());
    expect(sent().map(([, b]) => b.ticked)).toEqual([true]);
  });

  it("sends three presses made offline as one tick when the connection returns", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    for (let i = 0; i < 3; i += 1) fireEvent.click(row("Sipuli"));
    goOnline();
    await waitFor(() => expect(waitingCount()).toBe("0"));
    await act(() => settle());
    expect(sent().map(([, b]) => b.ticked)).toEqual([true]);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });

  it("keeps a later press when an earlier press on the line is refused", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    const first = deferred<void>();
    sendTicks.mockReturnValueOnce(first.promise);
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    fireEvent.click(row("Sipuli"));
    await act(async () => first.reject(refusal(400, "invalid_request")));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(2));
    expect(sent().map(([, b]) => b.ticked)).toEqual([true, false]);
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    expect(screen.queryByText("Could not save the tick on Sipuli.")).not.toBeInTheDocument();
  });

  it("lets go of each settled press, so none stays in the cache", async () => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false, gcTime: 0 } },
    });
    render(<App />, { wrapper: queryWrapper(client) });
    await screen.findByRole("checkbox", { name: "Sipuli" });
    for (let i = 1; i <= 3; i += 1) {
      fireEvent.click(row("Sipuli"));
      await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(i));
    }
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    await act(() => settle());
    expect(client.getMutationCache().getAll()).toEqual([]);
  });
});
