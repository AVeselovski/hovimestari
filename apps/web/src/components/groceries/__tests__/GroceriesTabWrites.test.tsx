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
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal, renderTab, row, rowStates, settle } from "./groceriesTabHarness";
import { keyOf, LIST_ID, NOW, OTHER_LIST_ID } from "./groceryFixtures";
import { serve, server } from "./groceryServer";

// Writes from the Groceries tab that do not go through the first time,
// against a faked server that builds its answers with `buildGroceryList` and
// refuses as the real one does: an Add sent again, as it was or changed, a
// press that lands after Clear, a Clear that meets a list another device
// replaced, and a Clear or a removal that fails with a tick held back.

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

/** Whether Sipuli's row shows ticked, read from the page also while a sheet over it hides it from the tree. */
const sipuliTicked = () => rowStates().find((r) => r.key === keyOf("onion"))?.checked;
const lost = () => new AxiosError("Network Error", "ERR_NETWORK");
const reads = () => jest.mocked(getGroceryList).mock.calls.length;

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  for (const fn of [
    getGroceryList,
    setGroceryTicks,
    changeGroceryLine,
    setGroceryRemovals,
    addGroceryItem,
    clearGroceryList,
  ]) {
    jest.mocked(fn).mockReset();
  }
  serve();
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

async function sheetTitled(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const open = openSheet(title);
    if (!open) throw new Error("not open");
    return open;
  });
}
async function confirmClear(): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: "Clear list" }));
  const dialog = await sheetTitled("Clear the list?");
  await confirmArmed();
  fireEvent.click(within(dialog).getByRole("button", { name: "Clear list" }));
  return dialog;
}
/** Opens Add item and presses Add with `name`, leaving the sheet open for what follows. */
async function addNamed(name: string): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: "Add item" }));
  const sheet = await sheetTitled("Add an item");
  fireEvent.change(within(sheet).getByLabelText("Name", { selector: "input" }), { target: { value: name } });
  fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
  return sheet;
}
const addedIds = () => jest.mocked(addGroceryItem).mock.calls.map(([, body]) => body.id);
/** The first Add lands on the server and its answer is lost on the way back. */
function loseFirstAddAnswer(): void {
  const real = jest.mocked(addGroceryItem).getMockImplementation()!;
  jest.mocked(addGroceryItem).mockImplementationOnce(async (...args) => {
    await real(...args);
    throw lost();
  });
}
/** Presses Sipuli while its send fails for want of a connection, so its tick waits to be tried again. */
async function holdTickOnSipuli(): Promise<void> {
  jest.mocked(setGroceryTicks).mockRejectedValueOnce(lost());
  fireEvent.click(row("Sipuli"));
  expect(await screen.findByText("1 tick not saved yet.")).toBeInTheDocument();
}

describe("Add item sent again", () => {
  it("sends the same item when the first Add landed but its answer was lost, so it is on the list once", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    loseFirstAddAnswer();
    const sheet = await addNamed("Foil");
    expect(
      await within(sheet).findByText("Could not confirm. Check your connection and try again."),
    ).toBeInTheDocument();
    fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
    await screen.findByText("Added to Other: Foil.");
    const ids = addedIds();
    expect(ids).toHaveLength(2);
    expect(ids[1]).toBe(ids[0]);
    expect(server.items.map((i) => i.name)).toEqual(["Foil"]);
    expect(rowStates().filter((r) => r.name === "Foil")).toHaveLength(1);
  });

  it("says a server fault on Add could not save: an add is a save", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    jest.mocked(addGroceryItem).mockRejectedValueOnce(refusal(500, "internal_error"));
    const sheet = await addNamed("Foil");
    // The form's alert line is there from the start, empty, so wait for its words, not for the line.
    expect(await within(sheet).findByText("Could not save. Try again.")).toHaveAttribute("role", "alert");
  });

  it("takes a new id when Add is pressed with a changed name after the first landed, so the next press adds it", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    loseFirstAddAnswer();
    const sheet = await addNamed("Foil");
    await within(sheet).findByText("Could not confirm. Check your connection and try again.");
    const before = reads();
    fireEvent.change(within(sheet).getByLabelText("Name", { selector: "input" }), {
      target: { value: "Baking paper" },
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
    expect(await within(sheet).findByText("Something went wrong. Try again.")).toBeInTheDocument();
    // The list is read again, so the item the first Add put there shows.
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    await waitFor(() => expect(rowStates().map((r) => r.name)).toContain("Foil"));
    fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
    await screen.findByText("Added to Other: Baking paper.");
    const ids = addedIds();
    expect(ids).toHaveLength(3);
    expect(ids[1]).toBe(ids[0]);
    expect(ids[2]).not.toBe(ids[0]);
    expect(server.items.map((i) => i.name).sort()).toEqual(["Baking paper", "Foil"]);
  });

  it("gives each item added one after the other its own id", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    await addNamed("Foil");
    await screen.findByText("Added to Other: Foil.");
    await waitFor(() => expect(openSheet("Add an item")).toBeNull());
    await addNamed("Baking paper");
    await screen.findByText("Added to Other: Baking paper.");
    const ids = addedIds();
    expect(ids).toHaveLength(2);
    expect(ids[1]).not.toBe(ids[0]);
    expect(server.items.map((i) => i.name).sort()).toEqual(["Baking paper", "Foil"]);
  });
});

describe("Clear list", () => {
  it("lets a press on its way when the clear lands be refused quietly, and reads the list again", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const tick = deferred<void>();
    const real = jest.mocked(setGroceryTicks).getMockImplementation()!;
    jest.mocked(setGroceryTicks).mockImplementationOnce((...args) => tick.promise.then(() => real(...args)));
    fireEvent.click(row("Sipuli"));
    await confirmClear();
    await screen.findByText("Cleared the list.");
    const before = reads();
    await act(async () => tick.resolve());
    await waitFor(() => expect(reads()).toBeGreaterThan(before));
    await settle();
    expect(screen.queryByText(/The list changed, so/)).not.toBeInTheDocument();
    expect(screen.queryByText(/Could not save the tick/)).not.toBeInTheDocument();
    expect(server.cleared).toBe(true);
    expect(server.marks).toEqual([]);
  });

  it("closes and says the list changed, not that it was cleared, when another device replaced the list first", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    // Another device moved the list to days that share none with these: a new list stands in its place.
    server.listId = OTHER_LIST_ID;
    await confirmClear();
    // What was confirmed is gone: the dialog closes, and a toast says why.
    expect(await screen.findByText("The list changed. It now shows as it is.")).toBeInTheDocument();
    await waitFor(() => expect(openSheet("Clear the list?")).toBeNull());
    expect(clearGroceryList).toHaveBeenCalledWith(LIST_ID);
    expect(server.cleared).toBe(false);
    expect(screen.queryByText("Cleared the list.")).not.toBeInTheDocument();
    // The list read again is the one there is now, and focus is on its Clear list.
    await waitFor(() => expect(document.querySelector("[data-grocery-line]")).not.toBeNull());
    expect((await jest.mocked(getGroceryList).mock.results.at(-1)!.value).list.id).toBe(OTHER_LIST_ID);
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector("[data-clear-list]")));
  });

  it("keeps the ticks held back when the clear fails, and sends them once back online", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    await holdTickOnSipuli();
    jest.mocked(clearGroceryList).mockRejectedValueOnce(refusal(500, "internal_error"));
    const dialog = await confirmClear();
    await waitFor(() =>
      expect(within(dialog).getByRole("alert")).toHaveTextContent(
        "Could not confirm. Check your connection and try again.",
      ),
    );
    expect(screen.getByText("1 tick not saved yet.")).toBeInTheDocument();
    expect(sipuliTicked()).toBe("true");
    act(() => void window.dispatchEvent(new Event("online")));
    await waitFor(() => expect(server.marks.find((m) => m.key === keyOf("onion"))?.state).toBe("ticked"));
  });
});

describe("a removal that fails with a tick held back", () => {
  it("says it could not confirm, leaves the line ticked as it showed, and sends the tick again", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    await holdTickOnSipuli();
    jest.mocked(setGroceryRemovals).mockRejectedValueOnce(refusal(500, "internal_error"));
    fireEvent.click(screen.getByRole("button", { name: "Change Sipuli" }));
    const sheet = await sheetTitled("Sipuli");
    fireEvent.click(within(sheet).getByRole("button", { name: "Remove from list" }));
    await waitFor(() => expect(setGroceryRemovals).toHaveBeenCalledTimes(1));
    await settle();
    // A removal saves nothing: its server fault reads as no answer.
    expect(within(sheet).getByRole("alert")).toHaveTextContent(
      "Could not confirm. Check your connection and try again.",
    );
    expect(sipuliTicked()).toBe("true");
    await waitFor(() => expect(server.marks.find((m) => m.key === keyOf("onion"))?.state).toBe("ticked"));
  });
});
