import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet } from "@/__tests__/sheet";
import type { AuthContextValue } from "@/contexts/AuthContext";
import {
  addGroceryItem,
  changeGroceryLine,
  getGroceryList,
  setGroceryBatches,
  setGroceryDays,
} from "@/lib/api/groceries";
import { queryKeys } from "@/lib/queryKeys";
import { useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { renderTab, settle } from "./groceriesTabHarness";
import { idOf, keyOf, LIST_ID, NOW, OTHER_LIST_ID, week } from "./groceryFixtures";
import { answer, serve, server } from "./groceryServer";

// A sheet open on the Groceries tab while another list takes the list's
// place, against a faked server that refuses a write to a list replaced as
// the real one does. The sheet stays open with what was typed and focus in
// it, and works on the list shown. What was pressed or failed on the list
// before never reaches the new one.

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
const CHANGED = "The list changed. It now shows as it is.";

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  for (const fn of [getGroceryList, changeGroceryLine, addGroceryItem, setGroceryBatches]) jest.mocked(fn).mockReset();
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

/** Reads the list again from beside the tab, as a refetch on focus does. */
let readAgain: () => Promise<void> = async () => undefined;
function Reader(): null {
  const client = useQueryClient();
  readAgain = () => client.invalidateQueries({ queryKey: queryKeys.groceryList() });
  return null;
}
/** Another device moves the list to days that share none: a new list, without the items, stands in its place. */
function replaceList(): void {
  server.listId = OTHER_LIST_ID;
  server.items = [];
}
/** The list replaced and read again, with time for the read to render. */
async function replacedAndRead(): Promise<void> {
  replaceList();
  await act(() => readAgain());
  await settle();
}
async function sheetTitled(title: string): Promise<HTMLElement> {
  return waitFor(() => {
    const open = openSheet(title);
    if (!open) throw new Error("not open");
    return open;
  });
}
async function openLine(name: string): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name: `Change ${name}` }));
  return sheetTitled(name);
}
const field = (sheet: HTMLElement, label: string) =>
  within(sheet).getByLabelText(label, { selector: "input" }) as HTMLInputElement;
/** The sheet is the same element as before, still open, and focus is inside it. */
function stillOpen(sheet: HTMLElement, title: string): void {
  expect(openSheet(title)).toBe(sheet);
  expect(sheet.isConnected).toBe(true);
  expect(sheet.contains(document.activeElement)).toBe(true);
}

describe("the line sheet over a replaced list", () => {
  it("stays open with what was typed, and saves to the line of the same key on the list shown", async () => {
    serve();
    renderTab(<Reader />);
    const sheet = await openLine("Sipuli");
    fireEvent.change(field(sheet, "Amount"), { target: { value: "2 bulbs" } });
    field(sheet, "Amount").focus();
    await replacedAndRead();
    stillOpen(sheet, "Sipuli");
    expect(field(sheet, "Amount").value).toBe("2 bulbs");
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(changeGroceryLine).toHaveBeenCalledTimes(1));
    expect(jest.mocked(changeGroceryLine).mock.calls[0]).toEqual([
      OTHER_LIST_ID,
      { key: keyOf("onion"), amount: "2 bulbs" },
    ]);
  });

  it("says the list changed when its own save meets the new list, keeps the sheet, and the next Save lands", async () => {
    serve();
    renderTab(<Reader />);
    const sheet = await openLine("Sipuli");
    fireEvent.change(field(sheet, "Amount"), { target: { value: "2 bulbs" } });
    replaceList();
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    expect(await within(sheet).findByText(CHANGED)).toBeInTheDocument();
    // The refusal reads the list again, and the sheet stays over the list it brought.
    await waitFor(() => expect(getGroceryList).toHaveBeenCalledTimes(2));
    await settle();
    stillOpen(sheet, "Sipuli");
    expect(within(sheet).getByText(CHANGED)).toBeInTheDocument();
    expect(field(sheet, "Amount").value).toBe("2 bulbs");
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(openSheet("Sipuli")).toBeNull());
    expect(jest.mocked(changeGroceryLine).mock.calls.map(([id]) => id)).toEqual([LIST_ID, OTHER_LIST_ID]);
  });

  it("stays open on a line the new list does not have, and its Save says the line is no longer on the list", async () => {
    serve({ items: [ITEM] });
    renderTab(<Reader />);
    const sheet = await openLine("Washing-up liquid");
    fireEvent.change(field(sheet, "Name"), { target: { value: "Dish soap" } });
    await replacedAndRead();
    expect(screen.queryByRole("button", { name: "Change Washing-up liquid", hidden: true })).toBeNull();
    stillOpen(sheet, "Washing-up liquid");
    expect(field(sheet, "Name").value).toBe("Dish soap");
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    expect(await within(sheet).findByText("That line is no longer on the list.")).toBeInTheDocument();
    expect(openSheet("Washing-up liquid")).toBe(sheet);
  });
});

describe("the add item sheet over a replaced list", () => {
  it("stays open with what was typed, and adds to the list shown", async () => {
    serve();
    renderTab(<Reader />);
    fireEvent.click(await screen.findByRole("button", { name: "Add item" }));
    const sheet = await sheetTitled("Add an item");
    fireEvent.change(field(sheet, "Name"), { target: { value: "Foil" } });
    field(sheet, "Name").focus();
    await replacedAndRead();
    stillOpen(sheet, "Add an item");
    expect(field(sheet, "Name").value).toBe("Foil");
    fireEvent.click(within(sheet).getByRole("button", { name: "Add" }));
    expect(await screen.findByText("Added to Other: Foil.")).toBeInTheDocument();
    expect(jest.mocked(addGroceryItem).mock.calls[0]![0]).toBe(OTHER_LIST_ID);
  });
});

describe("the recipes sheet over a replaced list", () => {
  const more = (sheet: HTMLElement, name: string) =>
    within(sheet).getByRole("button", { name: `More batches of ${name}` });
  const failure = (sheet: HTMLElement, name: string) =>
    sheet.querySelector<HTMLElement>(`[data-grocery-recipe="${idOf(`recipe:${name}`)}"] [data-batch-failure]`)!;

  it("stays open, with focus in it, on the new list's recipes", async () => {
    serve();
    renderTab(<Reader />);
    fireEvent.click(await screen.findByRole("button", { name: "Lohikeitto ×1" }));
    const sheet = await sheetTitled("Recipes on the list");
    more(sheet, "Lohikeitto").focus();
    await replacedAndRead();
    stillOpen(sheet, "Recipes on the list");
    fireEvent.click(more(sheet, "Lohikeitto"));
    await waitFor(() => expect(setGroceryBatches).toHaveBeenCalledTimes(1));
    expect(jest.mocked(setGroceryBatches).mock.calls[0]![0]).toBe(OTHER_LIST_ID);
  });

  it("drops a failure's line from the list before, so it never shows on the new list", async () => {
    serve();
    renderTab(<Reader />);
    fireEvent.click(await screen.findByRole("button", { name: "Lohikeitto ×1" }));
    const sheet = await sheetTitled("Recipes on the list");
    jest.mocked(setGroceryBatches).mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    fireEvent.click(more(sheet, "Lohikeitto"));
    await waitFor(() => expect(failure(sheet, "Lohikeitto")).toHaveTextContent("Could not confirm. Try again."));
    await replacedAndRead();
    stillOpen(sheet, "Recipes on the list");
    expect(failure(sheet, "Lohikeitto")).toBeEmptyDOMElement();
  });

  it("says the list changed, on the new list, when its own count met the new list", async () => {
    serve();
    renderTab(<Reader />);
    fireEvent.click(await screen.findByRole("button", { name: "Lohikeitto ×1" }));
    const sheet = await sheetTitled("Recipes on the list");
    replaceList();
    fireEvent.click(more(sheet, "Lohikeitto"));
    await waitFor(() => expect(getGroceryList).toHaveBeenCalledTimes(2));
    await settle();
    await settle();
    stillOpen(sheet, "Recipes on the list");
    await waitFor(() => expect(failure(sheet, "Lohikeitto")).toHaveTextContent(CHANGED));
    expect(within(sheet).getByRole("group", { name: "Lohikeitto" })).toHaveTextContent("1");
  });
});

describe("Put back over a replaced list", () => {
  it("leaves the new list's line of the same key free while the press on the list before is on its way", async () => {
    const salt = week({ choices: [] })
      .aisles.flatMap((a) => a.lines)
      .find((l) => l.name === "Suola")!.key;
    serve({ choices: [{ key: salt, choice: "off" }] });
    renderTab(<Reader />);
    await screen.findByRole("heading", { name: "Pantry" });
    const gate = deferred<void>();
    const real = jest.mocked(changeGroceryLine).getMockImplementation()!;
    jest.mocked(changeGroceryLine).mockImplementationOnce((...args) => gate.promise.then(() => real(...args)));
    const putBack = () => screen.getByRole("button", { name: "Put Suola back" });
    fireEvent.click(putBack());
    expect(putBack()).toHaveAttribute("aria-busy", "true");
    await replacedAndRead();
    expect(putBack()).not.toHaveAttribute("aria-busy");
    await act(async () => gate.resolve());
    expect(await screen.findByText(CHANGED)).toBeInTheDocument();
    expect(jest.mocked(changeGroceryLine).mock.calls[0]![0]).toBe(LIST_ID);
  });
});

describe("the days sheet saving days that share none", () => {
  it("puts focus back on the days button, which stays with the view on the new list", async () => {
    serve();
    jest.mocked(setGroceryDays).mockImplementation(async () => {
      replaceList();
      return answer();
    });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const daysButton = document.querySelector<HTMLElement>("[data-days-button]")!;
    fireEvent.click(daysButton);
    const sheet = await sheetTitled("Days to shop for");
    fireEvent.change(within(sheet).getByLabelText("To"), { target: { value: "2026-12-27" } });
    fireEvent.change(within(sheet).getByLabelText("From"), { target: { value: "2026-12-21" } });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(openSheet("Days to shop for")).toBeNull());
    await settle();
    expect(document.querySelector("[data-days-button]")).toBe(daysButton);
    expect(document.activeElement).toBe(daysButton);
  });
});
