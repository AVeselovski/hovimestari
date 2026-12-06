import { setTestLocale } from "@/__tests__/helpers/locale";
import { openSheet } from "@/__tests__/sheet";
import type { AuthContextValue } from "@/contexts/AuthContext";
import {
  addGroceryItem,
  changeGroceryLine,
  clearGroceryList,
  getGroceryList,
  setGroceryRemovals,
  setGroceryTicks,
} from "@/lib/api/groceries";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal, renderTab, row, rowStates, settle } from "./groceriesTabHarness";
import { idOf, keyOf, NOW } from "./groceryFixtures";
import { serve, server } from "./groceryServer";

// An Undo that does not go through, from the Groceries tab against a faked
// server that builds its answers with `buildGroceryList`: a failure that may
// not have been sent offers Try again, a refusal reads the list again, and
// an Undo that restores a name changed in the same save.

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
const lost = () => new AxiosError("Network Error", "ERR_NETWORK");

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

async function openLine(name: string): Promise<HTMLElement> {
  fireEvent.click(screen.getByRole("button", { name: `Change ${name}` }));
  return waitFor(() => {
    const open = openSheet(name);
    if (!open) throw new Error("not open");
    return open;
  });
}
async function removeLine(name: string): Promise<void> {
  fireEvent.click(within(await openLine(name)).getByRole("button", { name: /^Remove/ }));
  await screen.findByText(`Removed ${name}.`);
}
/** Presses a toast's button: from a pointer a click has a detail of 1, from Enter or Space 0. */
const pressToast = async (name: string, from: "pointer" | "keyboard" = "pointer") =>
  fireEvent.click(await screen.findByRole("button", { name }), { detail: from === "pointer" ? 1 : 0 });

describe("an Undo that may not have been sent", () => {
  it("says so with Try again, and Try again puts the line back as it was", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const before = rowStates();
    await removeLine("Sipuli");
    jest.mocked(setGroceryRemovals).mockRejectedValueOnce(lost());
    await pressToast("Undo");
    expect(await screen.findByText("Could not undo.")).toBeInTheDocument();
    expect(rowStates().map((r) => r.name)).not.toContain("Sipuli");
    await pressToast("Try again");
    await waitFor(() => expect(rowStates()).toEqual(before));
  });

  it("puts focus on the line once Try again from the keyboard brings it back", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    await removeLine("Sipuli");
    jest.mocked(setGroceryRemovals).mockRejectedValueOnce(lost());
    await pressToast("Undo", "keyboard");
    await screen.findByText("Could not undo.");
    await pressToast("Try again", "keyboard");
    await waitFor(() => expect(document.activeElement).toBe(row("Sipuli")));
  });

  it("adds an item back once when the first add landed but its answer was lost", async () => {
    serve({ items: [ITEM] });
    renderTab();
    await screen.findByRole("heading", { name: "Other" });
    const before = rowStates();
    await removeLine("Washing-up liquid");
    const real = jest.mocked(addGroceryItem).getMockImplementation()!;
    jest.mocked(addGroceryItem).mockImplementationOnce(async (...args) => {
      await real(...args);
      throw lost();
    });
    await pressToast("Undo");
    await screen.findByText("Could not undo.");
    await pressToast("Try again");
    await waitFor(() => expect(rowStates()).toEqual(before));
    expect(server.items).toEqual([ITEM]);
    expect(jest.mocked(addGroceryItem).mock.calls.map(([, body]) => body.id)).toEqual([ITEM_ID, ITEM_ID]);
  });
});

describe("an Undo refused", () => {
  it("shows the refusal by its code and reads the list again", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    await removeLine("Sipuli");
    jest.mocked(setGroceryRemovals).mockRejectedValueOnce(refusal(409, "grocery_list_changed"));
    const reads = jest.mocked(getGroceryList).mock.calls.length;
    await pressToast("Undo");
    expect(await screen.findByText("The list changed. It now shows as it is.")).toBeInTheDocument();
    await waitFor(() => expect(jest.mocked(getGroceryList).mock.calls.length).toBeGreaterThan(reads));
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });
});

describe("the Undo of a leave off that also renamed the line", () => {
  it("puts the line back under the name it had, with no name of its own kept", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const before = rowStates();
    const sheet = await openLine("Valkosipuli");
    fireEvent.change(within(sheet).getByLabelText("Name", { selector: "input" }), { target: { value: "Garlic" } });
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Leave off my lists" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await screen.findByText("Left Valkosipuli off your lists.");
    expect(jest.mocked(changeGroceryLine).mock.calls.at(-1)![1]).toEqual({
      key: keyOf("garlic"),
      name: "Garlic",
      leftOff: true,
    });
    await pressToast("Undo");
    await waitFor(() => expect(rowStates()).toEqual(before));
    await settle();
    expect(server.marks.find((m) => m.key === keyOf("garlic"))?.ownName ?? null).toBeNull();
  });
});
