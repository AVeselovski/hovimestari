import { getGroceryList, setGroceryTicks } from "@/lib/api/groceries";
import { onlineManager } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { lineOf, NOW, tickMark, week } from "./groceryFixtures";
import { App, GARLIC, goOffline, goOnline, itemOf, ONION, row, settle } from "./tickOutboxHarness";

// A tick that arrived from another tab, and what this tab draws when that tab's
// stored press goes. A browser fires `storage` only in the other tabs, with the
// item's key and its old and new values, so each case dispatches the event that
// tab would cause and sets storage the way that tab left it.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryTicks: jest.fn(),
}));
const mockAuth = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth }));

const getList = jest.mocked(getGroceryList);
const sendTicks = jest.mocked(setGroceryTicks);

/** The list the server holds with Sipuli ticked. */
function onionTicked(): ReturnType<typeof week> {
  const list = week();
  return week({ marks: [tickMark(list, lineOf(list, ONION))] });
}

/** A press on Sipuli as another tab stores it. */
function otherTabPress(atOffset = 1000): string {
  const list = week();
  const { seen } = tickMark(list, lineOf(list, ONION));
  return JSON.stringify({ v: 1, ticked: true, seen, at: Date.now() + atOffset, name: "Sipuli" });
}

/** Another tab stored `value` under `key`: this tab hears of it. */
function otherTabStores(key: string, value: string): void {
  localStorage.setItem(key, value);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue: null, newValue: value }));
  });
}

/** Another tab removed its stored `value` under `key`, once the server answered it there. */
function otherTabRemoves(key: string, value: string): void {
  localStorage.removeItem(key);
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key, oldValue: value, newValue: null }));
  });
}

beforeEach(() => {
  clockFrom(NOW);
  localStorage.clear();
  getList.mockReset().mockResolvedValue(week());
  sendTicks.mockReset().mockResolvedValue(undefined);
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  localStorage.clear();
});

describe("a tick from another tab", () => {
  it("reads the list again when the other tab's press goes, and shows the line unticked after a refusal there", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    const item = itemOf(ONION);
    const value = otherTabPress();
    otherTabStores(item, value);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    const readsBefore = getList.mock.calls.length;
    // The other tab's press was refused: the server still holds the line unticked.
    otherTabRemoves(item, value);
    await waitFor(() => expect(getList.mock.calls.length).toBeGreaterThan(readsBefore), { timeout: 2000 });
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("aria-checked", "false"));
    expect(row("Sipuli")).toHaveAttribute("data-entry", "none");
    // This tab only draws a press from another tab. It never sends it.
    expect(sendTicks).not.toHaveBeenCalled();
  });

  it("keeps the line ticked throughout when the other tab's press was confirmed", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    const item = itemOf(ONION);
    const value = otherTabPress();
    otherTabStores(item, value);
    // Every state the row passes through from here on, not only the last.
    const states: string[] = [];
    const look = (): void => {
      states.push(document.querySelector('[aria-label="Sipuli"]')?.getAttribute("aria-checked") ?? "gone");
    };
    const watcher = new MutationObserver(look);
    watcher.observe(document.body, { subtree: true, attributes: true, childList: true });
    try {
      getList.mockResolvedValue(onionTicked());
      const readsBefore = getList.mock.calls.length;
      otherTabRemoves(item, value);
      await waitFor(() => expect(getList.mock.calls.length).toBeGreaterThan(readsBefore), { timeout: 2000 });
      await waitFor(() => expect(row("Sipuli")).toHaveAttribute("data-entry", "none"));
      await act(() => settle());
    } finally {
      watcher.disconnect();
    }
    expect(states.length).toBeGreaterThan(0);
    expect(states).not.toContain("gone");
    expect(states).not.toContain("false");
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
  });

  it("starts no read for a storage change that changes nothing here", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    const item = itemOf(ONION);
    const value = otherTabPress();
    otherTabStores(item, value);
    await act(() => settle());
    const readsBefore = getList.mock.calls.length;
    // Another key altogether.
    localStorage.setItem("hovi-theme", "dark");
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: "hovi-theme", oldValue: null, newValue: "dark" }));
    });
    // A press this tab never held goes.
    otherTabRemoves(itemOf(GARLIC), otherTabPress());
    // A newer press on the line this tab holds arrives.
    const newer = otherTabPress(2000);
    localStorage.setItem(item, newer);
    act(() => {
      window.dispatchEvent(new StorageEvent("storage", { key: item, oldValue: value, newValue: newer }));
    });
    // An older press of the line goes: this tab holds a later one, which still waits.
    otherTabRemoves(item, value);
    await act(() => settle());
    expect(getList.mock.calls.length).toBe(readsBefore);
    expect(row("Sipuli")).toHaveAttribute("data-entry", "waiting");
  });

  it("reads the list once the connection returns when the other tab's press goes while this tab is offline", async () => {
    render(<App />);
    await screen.findByRole("checkbox", { name: "Sipuli" });
    goOffline();
    const item = itemOf(ONION);
    const value = otherTabPress();
    otherTabStores(item, value);
    const readsBefore = getList.mock.calls.length;
    otherTabRemoves(item, value);
    await act(() => settle());
    // Offline, the read waits: nothing is sent and nothing fails.
    expect(getList.mock.calls.length).toBe(readsBefore);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    goOnline();
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("aria-checked", "false"));
    expect(row("Sipuli")).toHaveAttribute("data-entry", "none");
  });
});
