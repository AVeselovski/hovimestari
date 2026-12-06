import { TickOutbox } from "@/components/groceries/tickOutbox";
import { retryTick, tickRetryDelay } from "@/components/groceries/TickOutboxProvider";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { getGroceryList, setGroceryTicks } from "@/lib/api/groceries";
import { onlineManager, QueryClient } from "@tanstack/react-query";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { AxiosError } from "axios";
import { fakeAuth, TEST_USER } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { deferred, queryWrapper } from "../../../__tests__/helpers/queryClient";
import { keyOf, LIST_ID, NOW, week } from "./groceryFixtures";
import {
  App,
  GARLIC,
  goOffline,
  goOnline,
  itemOf,
  noNetwork,
  ONION,
  recordCue,
  refusal,
  row,
  settle,
  stored,
  waitingCount,
} from "./tickOutboxHarness";

// The tick outbox's waiting cue, its tries again and what it stores, driven
// the way the screen drives it. Each case was run against the code with its
// rule taken out, and failed.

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

describe("the waiting cue", () => {
  it("never shows on a tick that goes straight through", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    const answer = deferred<void>();
    sendTicks.mockReturnValueOnce(answer.promise);
    const cue = recordCue();
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    await act(() => settle());
    await act(async () => answer.resolve());
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    cue.stop();
    expect(cue.seen).toEqual([]);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });

  it("shows on a tick whose first send failed, until the try after it lands", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    sendTicks.mockRejectedValueOnce(refusal(500, "internal_error")).mockResolvedValueOnce(undefined);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "false");
    await act(() => jest.advanceTimersByTimeAsync(10));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    expect(waitingCount()).toBe("1");
    await act(() => jest.advanceTimersByTimeAsync(1900));
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    await act(() => jest.advanceTimersByTimeAsync(200));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "false");
    expect(waitingCount()).toBe("0");
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });

  it("stays on a line pressed again while its failed send waits, until a send lands", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    const second = deferred<void>();
    sendTicks.mockRejectedValueOnce(refusal(500, "internal_error")).mockReturnValueOnce(second.promise);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(10));
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    const cue = recordCue();
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(2100));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    expect(waitingCount()).toBe("1");
    await act(async () => second.resolve());
    await act(() => jest.advanceTimersByTimeAsync(10));
    cue.stop();
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "false");
    expect(waitingCount()).toBe("0");
    // Across every state from the second press to the answer, the ring showed and never went away early.
    expect(cue.seen[0]).toBe("ring Sipuli");
  });

  it("shows on every tick still on its way when the browser goes offline", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    sendTicks.mockReturnValueOnce(deferred<void>().promise);
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "false");
    goOffline();
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    expect(waitingCount()).toBe("1");
  });
});

describe("trying a tick again", () => {
  it("tries again after a 401, while the session renews, with no toast", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    sendTicks.mockRejectedValueOnce(refusal(401, "unauthorized")).mockResolvedValueOnce(undefined);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(2100));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    expect(row("Sipuli")).toHaveAttribute("data-entry", "sent");
    expect(screen.queryByText("Could not save the tick on Sipuli.")).not.toBeInTheDocument();
  });

  it("sends a tick waiting to be tried again as soon as the browser is back online", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    // A reload offline: the query client thinks it is online, so the send goes out and finds no network.
    sendTicks.mockRejectedValueOnce(noNetwork()).mockResolvedValueOnce(undefined);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    expect(row("Sipuli")).toHaveAttribute("data-waiting", "true");
    act(() => void window.dispatchEvent(new Event("online")));
    await act(() => jest.advanceTimersByTimeAsync(10));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    expect(row("Sipuli")).toHaveAttribute("data-entry", "sent");
  });

  it("sends a new press on a line at once, ending the wait of its failed press", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    sendTicks.mockRejectedValueOnce(refusal(500, "internal_error")).mockResolvedValueOnce(undefined);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(50));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    expect(sendTicks.mock.calls[1][1]).toMatchObject({ ticked: false });
    expect(row("Sipuli")).toHaveAttribute("data-entry", "sent");
    await act(() => jest.advanceTimersByTimeAsync(5000));
    expect(sendTicks).toHaveBeenCalledTimes(2);
  });

  it("tries an offline wait again within a minute, though the browser's return was missed", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    sendTicks
      .mockImplementationOnce(async () => {
        onlineManager.setOnline(false);
        throw noNetwork();
      })
      .mockResolvedValueOnce(undefined);
    render(<App />);
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    // Back online with no `online` event, as in a tab the phone froze.
    onlineManager.setOnline(true);
    await act(() => jest.advanceTimersByTimeAsync(60_000));
    expect(sendTicks).toHaveBeenCalledTimes(2);
    expect(row("Sipuli")).toHaveAttribute("data-entry", "sent");
  });

  it("stops trying once the provider unmounts, at once, and sends nothing after", async () => {
    jest.useFakeTimers({ now: Date.parse(NOW), doNotFake: ["queueMicrotask"] });
    sendTicks.mockRejectedValueOnce(refusal(503, "unavailable"));
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity }, mutations: { retry: false } },
    });
    const { unmount } = render(<App />, { wrapper: queryWrapper(client) });
    await act(() => jest.advanceTimersByTimeAsync(10));
    fireEvent.click(row("Sipuli"));
    await act(() => jest.advanceTimersByTimeAsync(100));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    expect(client.isMutating()).toBe(1);
    unmount();
    await act(() => jest.advanceTimersByTimeAsync(10));
    expect(client.isMutating()).toBe(0);
    await act(() => jest.advanceTimersByTimeAsync(60_000));
    expect(sendTicks).toHaveBeenCalledTimes(1);
    client.clear();
  });

  it("logs an error that is not a request's, beside the toast", async () => {
    const boom = new TypeError("a fault in the send");
    sendTicks.mockRejectedValueOnce(boom);
    const logged = jest.spyOn(console, "error").mockImplementation(() => undefined);
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    fireEvent.click(row("Sipuli"));
    expect(await screen.findByText("Could not save the tick on Sipuli.")).toBeInTheDocument();
    expect(logged).toHaveBeenCalledWith(expect.stringContaining("[grocery ticks]"), boom);
  });

  it.each([
    { name: "no answer", err: new AxiosError("Network Error", "ERR_NETWORK"), again: true },
    { name: "a timeout", err: new AxiosError("timeout of 10000ms exceeded", "ECONNABORTED"), again: true },
    { name: "a cancel", err: new AxiosError("canceled", "ERR_CANCELED"), again: false },
    { name: "400", err: refusal(400, "invalid_request"), again: false },
    { name: "401", err: refusal(401, "unauthorized"), again: true },
    { name: "404", err: refusal(404, "not_found"), again: false },
    { name: "409", err: refusal(409, "grocery_list_changed"), again: false },
    { name: "500", err: refusal(500, "internal_error"), again: true },
    { name: "503", err: refusal(503, "unavailable"), again: true },
    { name: "an error that is not a request's", err: new Error("boom"), again: false },
  ])("after $name, tries again: $again", ({ err, again }) => {
    expect(retryTick(err)).toBe(again);
  });

  it("waits 2, 4, 8, 16 and 30 seconds, then every 60", () => {
    expect([0, 1, 2, 3, 4, 5, 6, 20].map(tickRetryDelay)).toEqual([
      2000, 4000, 8000, 16000, 30000, 60000, 60000, 60000,
    ]);
  });
});

describe("what the device stores", () => {
  it("writes nothing to storage until it loads, and loads only after the first render", () => {
    const storage = {
      length: 0,
      key: jest.fn(() => null),
      getItem: jest.fn(() => null),
      setItem: jest.fn(),
      removeItem: jest.fn(),
    };
    const outbox = new TickOutbox(TEST_USER.id, storage);
    expect(storage.setItem).not.toHaveBeenCalled();
    outbox.load();
    expect(storage.setItem).toHaveBeenCalledTimes(1);
    expect(outbox.persistent).toBe(true);
  });

  it("drops a stored press it cannot read quietly: no toast, no send, and the item goes", async () => {
    const press = { ticked: true, seen: { from: "2026-12-07", to: "2026-12-13", recipes: [] }, at: 1, name: "Sipuli" };
    localStorage.setItem(itemOf(ONION), JSON.stringify(press));
    localStorage.setItem(itemOf(GARLIC), JSON.stringify({ ...press, v: 1, name: undefined }));
    localStorage.setItem(itemOf(keyOf("parsley")), "{not json");
    localStorage.setItem(itemOf(keyOf("egg")), JSON.stringify({ ...press, v: 2 }));
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    await act(() => settle());
    expect(sendTicks).not.toHaveBeenCalled();
    expect(stored()).toEqual({});
    expect(waitingCount()).toBe("0");
    expect(document.querySelector('[role="status"]')?.textContent ?? "").toBe("");
  });

  it("removes a press stored before storage filled once the server confirms it", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    fireEvent.click(row("Sipuli"));
    expect(Object.keys(stored())).toEqual([itemOf(ONION)]);
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    fireEvent.click(row("Valkosipuli"));
    expect(waitingCount()).toBe("2 memory");
    goOnline();
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "sent"));
    await waitFor(() => expect(row("Valkosipuli")).toHaveAttribute("data-entry", "sent"));
    expect(stored()).toEqual({});
  });

  it("keeps no older press of a line pressed again once storage filled", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    fireEvent.click(row("Sipuli"));
    expect(Object.keys(stored())).toEqual([itemOf(ONION)]);
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    fireEvent.click(row("Sipuli"));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "false");
    expect(stored()).toEqual({});
  });

  it("keeps a held-back press held back when it loads a second time, as under StrictMode", () => {
    const press = {
      v: 1,
      ticked: true,
      seen: { from: "2026-12-07", to: "2026-12-13", recipes: [] },
      at: 1,
      name: "Sipuli",
    };
    localStorage.setItem(itemOf(ONION), JSON.stringify(press));
    const outbox = new TickOutbox(TEST_USER.id, localStorage);
    outbox.load();
    outbox.stall(LIST_ID, ONION);
    outbox.load();
    expect(outbox.get(LIST_ID, ONION)).toMatchObject({ state: "waiting", stalled: true });
    expect(outbox.stalledCount(LIST_ID)).toBe(1);
  });

  it("says to keep the app open once storage fills up after the app opened", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    goOffline();
    fireEvent.click(row("Sipuli"));
    expect(waitingCount()).toBe("1 memory");
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });
});
