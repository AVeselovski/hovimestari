import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { confirmArmed, openSheet } from "@/__tests__/sheet";
import type { AuthContextValue } from "@/contexts/AuthContext";
import {
  addGroceryItem,
  changeGroceryLine,
  clearGroceryList,
  getGroceryList,
  setGroceryRemovals,
  setGroceryTicks,
} from "@/lib/api/groceries";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { renderTab, row, rowStates, settle } from "./groceriesTabHarness";
import { idOf, keyOf, lineOf, LIST_ID, NOW, tickMark, week } from "./groceryFixtures";
import { answer, serve, server } from "./groceryServer";

// Changing the list from the Groceries tab against a faked server that
// builds its answers with `buildGroceryList`: removing a line or an item and
// its Undo, leaving a line off and its Undo, Clear list, and what each does
// to a tick press held back. With the real outbox, catalog and toasts.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryDays: jest.fn(),
  setGroceryTicks: jest.fn(),
  changeGroceryLine: jest.fn(),
  setGroceryRemovals: jest.fn(),
  addGroceryItem: jest.fn(),
  setGroceryBatches: jest.fn(),
  clearGroceryList: jest.fn(),
}));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

const ITEM_ID = idOf("item:washing-up");
const ITEM = { id: ITEM_ID, name: "Washing-up liquid", amount: "1 bottle", aisle: "other" as const };

/** Every request the tab sent after `since`, by function, in order. */
let calls: string[] = [];
const MOCKS = {
  read: getGroceryList,
  tick: setGroceryTicks,
  change: changeGroceryLine,
  removals: setGroceryRemovals,
  add: addGroceryItem,
  clear: clearGroceryList,
} as const;
function record(): void {
  for (const [name, fn] of Object.entries(MOCKS)) {
    const m = jest.mocked(fn as (...a: unknown[]) => Promise<unknown>);
    const impl = m.getMockImplementation()!;
    m.mockImplementation((...args: unknown[]) => {
      calls.push(name);
      return impl(...args);
    });
  }
}

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  for (const fn of Object.values(MOCKS)) jest.mocked(fn).mockReset();
  serve();
  calls = [];
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  localStorage.clear();
});

const changeButton = (name: string) => screen.getByRole("button", { name: `Change ${name}` });
async function openLine(name: string): Promise<HTMLElement> {
  fireEvent.click(changeButton(name));
  return waitFor(() => {
    const open = openSheet(name);
    if (!open) throw new Error("not open");
    return open;
  });
}
const toast = (text: string) => screen.findByText(text);
/** Presses the toast's Undo as a pointer does: a click with a detail of 1. */
const undoByPointer = async () => fireEvent.click(await screen.findByRole("button", { name: "Undo" }), { detail: 1 });
const leftOffNames = () =>
  [...(document.querySelector("[data-left-off]")?.querySelectorAll("li") ?? [])].map((li) => li.textContent);

describe("removing a line and Undo", () => {
  it("removes a line not ticked, and Undo takes the removal back in one request, the rows as before", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const before = rowStates();
    const sheet = await openLine("Sipuli");
    fireEvent.click(within(sheet).getByRole("button", { name: "Remove from list" }));
    await toast("Removed Sipuli.");
    expect(rowStates().map((r) => r.name)).not.toContain("Sipuli");
    record();
    await undoByPointer();
    await waitFor(() => expect(rowStates()).toEqual(before));
    await settle();
    expect(calls).toEqual(["removals"]);
    expect(jest.mocked(setGroceryRemovals).mock.calls.at(-1)![1]).toEqual({
      removed: false,
      lines: [{ key: keyOf("onion") }],
    });
  });

  it("brings a ticked line back ticked with a tick, then reads the list", async () => {
    const list = week();
    serve({ marks: [tickMark(list, lineOf(list, keyOf("onion")))] });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    const before = rowStates();
    fireEvent.click(within(await openLine("Sipuli")).getByRole("button", { name: "Remove from list" }));
    await toast("Removed Sipuli.");
    record();
    await undoByPointer();
    await waitFor(() => expect(rowStates()).toEqual(before));
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    expect(calls).toEqual(["tick", "read"]);
  });

  it("adds a removed item back under its id, name, amount and aisle, ticked again when it showed ticked", async () => {
    serve({
      items: [ITEM],
      marks: [{ key: `h:${ITEM_ID}`, state: "ticked", seen: null, ownName: null, ownAmount: null }],
    });
    renderTab();
    await screen.findByRole("heading", { name: "Other" });
    expect(row("Washing-up liquid")).toHaveAttribute("aria-checked", "true");
    const before = rowStates();
    fireEvent.click(within(await openLine("Washing-up liquid")).getByRole("button", { name: "Remove item" }));
    await toast("Removed Washing-up liquid.");
    expect(screen.queryByRole("heading", { name: "Other" })).not.toBeInTheDocument();
    await undoByPointer();
    await waitFor(() => expect(rowStates()).toEqual(before));
    expect(jest.mocked(addGroceryItem).mock.calls.at(-1)![1]).toEqual(ITEM);
    await waitFor(() => expect(server.marks.find((m) => m.key === `h:${ITEM_ID}`)?.state).toBe("ticked"));
  });

  it("moves focus to the next line's body after a removal, else to the line before", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const keys = rowStates().map((r) => r.key);
    const at = keys.indexOf(keyOf("onion"));
    fireEvent.click(within(await openLine("Sipuli")).getByRole("button", { name: "Remove from list" }));
    await toast("Removed Sipuli.");
    await waitFor(() => expect(document.activeElement?.closest("li")?.dataset.groceryLine).toBe(keys[at + 1]));
    expect(document.activeElement).toHaveAttribute("data-row-main");

    const last = rowStates().at(-1)!;
    const lastName = last.name!;
    fireEvent.click(within(await openLine(lastName)).getByRole("button", { name: /^Remove/ }));
    await toast(`Removed ${lastName}.`);
    const shown = rowStates().map((r) => r.key);
    await waitFor(() => expect(document.activeElement?.closest("li")?.dataset.groceryLine).toBe(shown.at(-1)));
  });

  it("puts focus on the line it brought back when Undo is pressed from the keyboard", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    fireEvent.click(within(await openLine("Sipuli")).getByRole("button", { name: "Remove from list" }));
    // A click from Enter or Space has a detail of 0.
    fireEvent.click(await screen.findByRole("button", { name: "Undo" }), { detail: 0 });
    await waitFor(() => expect(document.activeElement).toBe(row("Sipuli")));
  });
});

describe("leaving a line off and Undo", () => {
  it("moves the line to Left off, and Undo puts it back in its aisle with the tick it showed", async () => {
    const list = week();
    serve({ marks: [tickMark(list, lineOf(list, keyOf("garlic")))] });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const before = rowStates();
    const sheet = await openLine("Valkosipuli");
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Leave off my lists" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await toast("Left Valkosipuli off your lists.");
    expect(rowStates().map((r) => r.name)).not.toContain("Valkosipuli");
    expect(leftOffNames().some((t) => t?.startsWith("Valkosipuli"))).toBe(true);
    expect(jest.mocked(changeGroceryLine).mock.calls.at(-1)![1]).toEqual({ key: keyOf("garlic"), leftOff: true });
    record();
    await undoByPointer();
    await waitFor(() => expect(rowStates()).toEqual(before));
    expect(calls).toEqual(["change"]);
    expect(jest.mocked(changeGroceryLine).mock.calls.at(-1)![1]).toEqual({
      key: keyOf("garlic"),
      leftOff: false,
      aisle: "produce",
    });
    expect(row("Valkosipuli")).toHaveAttribute("aria-checked", "true");
    expect(document.querySelector("[data-left-off]")).toBeNull();
  });
});

describe("leaving a line off with a tick held back", () => {
  it("drops the held-back tick, and Undo puts the line back ticked and sends the tick again", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    jest.mocked(setGroceryTicks).mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    fireEvent.click(row("Valkosipuli"));
    expect(await screen.findByText("1 tick not saved yet.")).toBeInTheDocument();
    const sheet = await openLine("Valkosipuli");
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Leave off my lists" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await toast("Left Valkosipuli off your lists.");
    expect(screen.queryByText("1 tick not saved yet.")).not.toBeInTheDocument();
    await undoByPointer();
    await waitFor(() => expect(row("Valkosipuli")).toHaveAttribute("aria-checked", "true"));
    await waitFor(() => expect(server.marks.find((m) => m.key === keyOf("garlic"))?.state).toBe("ticked"));
    expect(setGroceryTicks).toHaveBeenCalledTimes(2);
  });
});

describe("adding an item and moving a line", () => {
  it("adds an item from the head into its aisle in name order, names the aisle, and gives focus back to Add item", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const add = screen.getByRole("button", { name: "Add item" });
    fireEvent.click(add);
    const sheet = await waitFor(() => {
      const open = openSheet("Add an item");
      if (!open) throw new Error("not open");
      return open;
    });
    fireEvent.change(within(sheet).getByLabelText("Name", { selector: "input" }), { target: { value: "Foil" } });
    fireEvent.change(within(sheet).getByLabelText("Aisle", { selector: "select" }), { target: { value: "pantry" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
    await toast("Added to Pantry: Foil.");
    const pantry = screen.getByRole("heading", { name: "Pantry" }).closest("section")!;
    const names = [...pantry.querySelectorAll("[data-line-name]")].map((n) => n.textContent);
    expect(names).toContain("Foil");
    expect(names).toEqual([...names].sort((a, b) => a!.localeCompare(b!)));
    await waitFor(() => expect(add).toHaveFocus());
  });

  it("moves a line to the aisle chosen, and focus to its ⋯ there", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const sheet = await openLine("Sipuli");
    fireEvent.change(within(sheet).getByLabelText("Aisle", { selector: "select" }), { target: { value: "pantry" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(changeButton("Sipuli")).toHaveFocus());
    const pantry = screen.getByRole("heading", { name: "Pantry" }).closest("section")!;
    expect(within(pantry).getByRole("checkbox", { name: /^Sipuli/ })).toBeInTheDocument();
    expect(within(pantry).getByRole("button", { name: "Change Sipuli" })).toHaveFocus();
  });
});

describe("held-back presses", () => {
  it("sends a removal only once the line's press already on its way has landed", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const tick = deferred<void>();
    jest.mocked(setGroceryTicks).mockReturnValueOnce(tick.promise);
    fireEvent.click(row("Sipuli"));
    fireEvent.click(within(await openLine("Sipuli")).getByRole("button", { name: "Remove from list" }));
    await settle();
    expect(setGroceryRemovals).not.toHaveBeenCalled();
    await act(async () => tick.resolve());
    await toast("Removed Sipuli.");
    expect(setGroceryRemovals).toHaveBeenCalledTimes(1);
  });

  it("drops a held-back press on a line it removes, so it never replays and brings the line back", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    jest.mocked(setGroceryTicks).mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    fireEvent.click(row("Sipuli"));
    expect(await screen.findByText("1 tick not saved yet.")).toBeInTheDocument();
    fireEvent.click(within(await openLine("Sipuli")).getByRole("button", { name: "Remove from list" }));
    await toast("Removed Sipuli.");
    act(() => void window.dispatchEvent(new Event("online")));
    await settle();
    expect(setGroceryTicks).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole("checkbox", { name: /^Sipuli/ })).not.toBeInTheDocument();
    expect(Object.keys(localStorage).filter((k) => k.endsWith(keyOf("onion")))).toEqual([]);
  });
});

describe("each line's ⋯", () => {
  it("is on every row, named for its line, and opens that line's sheet", async () => {
    serve({ items: [ITEM] });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const names = rowStates().map((r) => r.name);
    const buttons = [...document.querySelectorAll<HTMLElement>("[data-grocery-line] [data-line-change]")];
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual(names.map((n) => `Change ${n}`));
    for (const b of buttons) expect(b).toHaveAttribute("aria-haspopup", "dialog");
    expect(within(await openLine("Washing-up liquid")).getByLabelText("Amount", { selector: "input" })).toHaveValue(
      "1 bottle",
    );
  });
});

describe("Clear list", () => {
  it("drops every held-back press of the list, so none replays after it", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    jest.mocked(setGroceryTicks).mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    fireEvent.click(row("Sipuli"));
    expect(await screen.findByText("1 tick not saved yet.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Clear list" }));
    await confirmArmed();
    fireEvent.click(within(openSheet("Clear the list?")!).getByRole("button", { name: "Clear list" }));
    await toast("Cleared the list.");
    act(() => void window.dispatchEvent(new Event("online")));
    await settle();
    expect(setGroceryTicks).toHaveBeenCalledTimes(1);
    expect(Object.keys(localStorage).filter((k) => k.startsWith("hovi-grocery-ticks:"))).toEqual([]);
  });

  it("asks first, naming what goes and what stays, then clears and puts focus on Choose days", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    fireEvent.click(screen.getByRole("button", { name: "Clear list" }));
    const dialog = await waitFor(() => {
      const open = openSheet("Clear the list?");
      if (!open) throw new Error("not open");
      return open;
    });
    expect(within(dialog).getByRole("heading", { name: "Clear the list?" })).toBeInTheDocument();
    expect(
      within(dialog).getByText(
        "Ticks, changes and the items you added all go. Aisle moves and lines left off stay. The plan stays as it is.",
      ),
    ).toBeInTheDocument();
    await confirmArmed();
    fireEvent.click(within(dialog).getByRole("button", { name: "Clear list" }));
    await toast("Cleared the list.");
    expect(clearGroceryList).toHaveBeenCalledWith(LIST_ID);
    const choose = await screen.findByRole("button", { name: "Choose days" });
    await waitFor(() => expect(choose).toHaveFocus());
    expect(answer().list).toBeNull();
  });
});
