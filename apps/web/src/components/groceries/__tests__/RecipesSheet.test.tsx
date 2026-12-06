import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet, pressOutsideSheet } from "@/__tests__/sheet";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { setGroceryBatches } from "@/lib/api/groceries";
import { queryKeys } from "@/lib/queryKeys";
import type { GroceryList } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { renderTab, settle } from "./groceriesTabHarness";
import { day, idOf, LIST_ID, NOW, OTHER_LIST_ID } from "./groceryFixtures";
import { serve, server } from "./groceryServer";

// The recipes sheet's batch steppers, from the Groceries tab against a faked
// server that builds its answers with `buildGroceryList`: the bounds at 0
// and 100, quick presses, sends on two recipes, a sheet closed with a send
// on its way, a send that fails, and a list replaced with a count waiting.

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

const sendBatches = jest.mocked(setGroceryBatches);

/** A person's count for `name`, as they set it seeing the week's plan. */
const counted = (name: string, batches: number, planned: number) => ({
  recipeId: idOf(`recipe:${name}`),
  batches,
  seenPlanned: planned,
  seenFrom: day(7),
  seenTo: day(13),
});

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  sendBatches.mockReset();
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

async function openRecipes(chip: string): Promise<HTMLElement> {
  fireEvent.click(await screen.findByRole("button", { name: chip }));
  return waitFor(() => {
    const open = openSheet("Recipes on the list");
    if (!open) throw new Error("not open");
    return open;
  });
}
const stepper = (sheet: HTMLElement, way: "Fewer" | "More", name: string) =>
  within(sheet).getByRole("button", { name: `${way} batches of ${name}` });
const count = (sheet: HTMLElement, name: string) =>
  within(sheet).getByRole("group", { name }).querySelector("[data-batch-count]")!.textContent;
const sentCounts = () => sendBatches.mock.calls.map(([, body]) => body.batches);
/** A recipe's row in the sheet. */
const recipeRow = (sheet: HTMLElement, name: string) =>
  sheet.querySelector<HTMLElement>(`[data-grocery-recipe="${idOf(`recipe:${name}`)}"]`)!;
/** The line in a recipe's row that says why its last send failed. */
const failureLine = (sheet: HTMLElement, name: string) =>
  recipeRow(sheet, name).querySelector<HTMLElement>("[data-batch-failure]")!;
/** Reads the list again from beside the tab, as a refetch on focus does. */
let readAgain: () => Promise<void> = async () => undefined;
function Reader(): null {
  const client = useQueryClient();
  readAgain = () => client.invalidateQueries({ queryKey: queryKeys.groceryList() });
  return null;
}
/** Holds the next send's answer until `release`: the server takes the count at once, as a slow answer does. */
function holdNextAnswer(): { release: () => Promise<void> } {
  const gate = deferred<void>();
  const real = sendBatches.getMockImplementation()!;
  sendBatches.mockImplementationOnce(async (...args) => {
    const answered = await real(...args);
    await gate.promise;
    return answered;
  });
  return { release: () => act(async () => gate.resolve()) };
}

describe("the batch steppers", () => {
  it("at 0, Fewer is unavailable and sends nothing, and More sends 1", async () => {
    serve({ batches: [counted("Lohikeitto", 0, 4)] });
    renderTab();
    const sheet = await openRecipes("Lohikeitto ×0");
    expect(count(sheet, "Lohikeitto")).toBe("0");
    expect(stepper(sheet, "Fewer", "Lohikeitto")).toHaveAttribute("aria-disabled", "true");
    expect(stepper(sheet, "More", "Lohikeitto")).not.toHaveAttribute("aria-disabled");
    fireEvent.click(stepper(sheet, "Fewer", "Lohikeitto"));
    await settle();
    expect(sendBatches).not.toHaveBeenCalled();
    expect(count(sheet, "Lohikeitto")).toBe("0");
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    expect(count(sheet, "Lohikeitto")).toBe("1");
    await waitFor(() => expect(sentCounts()).toEqual([1]));
    expect(sendBatches.mock.calls[0]![0]).toBe(LIST_ID);
    expect(sendBatches.mock.calls[0]![1]).toEqual({
      recipeId: idOf("recipe:Lohikeitto"),
      batches: 1,
      seen: { planned: 4, from: day(7), to: day(13) },
    });
    await screen.findByRole("button", { name: "Lohikeitto ×1", hidden: true });
  });

  it("at 100, More is unavailable and sends nothing, and Fewer sends 99", async () => {
    serve({ batches: [counted("Shakshuka", 100, 2)] });
    renderTab();
    const sheet = await openRecipes("Shakshuka ×100");
    expect(stepper(sheet, "More", "Shakshuka")).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(stepper(sheet, "More", "Shakshuka"));
    await settle();
    expect(sendBatches).not.toHaveBeenCalled();
    expect(count(sheet, "Shakshuka")).toBe("100");
    fireEvent.click(stepper(sheet, "Fewer", "Shakshuka"));
    expect(count(sheet, "Shakshuka")).toBe("99");
    expect(stepper(sheet, "More", "Shakshuka")).not.toHaveAttribute("aria-disabled");
    await waitFor(() => expect(sentCounts()).toEqual([99]));
  });

  it("shows each quick press at once, and sends only the last count once the send on its way answered", async () => {
    serve();
    renderTab();
    const sheet = await openRecipes("Lohikeitto ×1");
    const first = deferred<GroceryList>();
    const real = sendBatches.getMockImplementation()!;
    sendBatches.mockImplementationOnce((...args) => first.promise.then(() => real(...args)));
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    expect(count(sheet, "Lohikeitto")).toBe("4");
    await settle();
    expect(sentCounts()).toEqual([2]);
    await act(async () => first.resolve(undefined as unknown as GroceryList));
    await waitFor(() => expect(sentCounts()).toEqual([2, 4]));
    await screen.findByRole("button", { name: "Lohikeitto ×4", hidden: true });
    expect(count(sheet, "Lohikeitto")).toBe("4");
  });

  it("puts the list's count back and says why in that recipe's figures line, and its next press clears it", async () => {
    serve();
    renderTab();
    const sheet = await openRecipes("Lohikeitto ×1");
    expect(sheet.querySelector("[data-sheet-footer]")).toBeNull();
    // No answer: the short form, which fits the room the figures line holds.
    sendBatches.mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK"));
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    const line = failureLine(sheet, "Lohikeitto");
    const figures = recipeRow(sheet, "Lohikeitto").querySelector<HTMLElement>("[data-batch-line]")!;
    expect(line).toHaveAttribute("role", "alert");
    expect(line).toBeEmptyDOMElement();
    await waitFor(() => expect(line).toHaveTextContent("Could not confirm. Try again."));
    // In the room the figures hold, which give way to it while it shows.
    expect(line.parentElement).toBe(figures.parentElement);
    expect(line.className.split(" ")).toContain("[grid-area:1/1]");
    expect(figures.className.split(" ")).toContain("invisible");
    expect(failureLine(sheet, "Shakshuka")).toBeEmptyDOMElement();
    expect(count(sheet, "Lohikeitto")).toBe("1");
    // A press on another recipe leaves the line. The next press on this one clears it.
    fireEvent.click(stepper(sheet, "More", "Shakshuka"));
    expect(line).not.toBeEmptyDOMElement();
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    expect(line).toBeEmptyDOMElement();
    expect(figures.className.split(" ")).not.toContain("invisible");
    await screen.findByRole("button", { name: "Lohikeitto ×2", hidden: true });
  });

  it("sends one recipe's count only once the other's has answered, so both end on the counts pressed", async () => {
    serve();
    renderTab();
    const sheet = await openRecipes("Lohikeitto ×1");
    const first = holdNextAnswer();
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    fireEvent.click(stepper(sheet, "More", "Shakshuka"));
    await settle();
    expect(sentCounts()).toEqual([2]);
    await first.release();
    await waitFor(() => expect(sentCounts()).toEqual([2, 2]));
    expect(sendBatches.mock.calls[1]![1].recipeId).toBe(idOf("recipe:Shakshuka"));
    await screen.findByRole("button", { name: "Shakshuka ×2", hidden: true });
    await screen.findByRole("button", { name: "Lohikeitto ×2", hidden: true });
    await settle();
    expect(count(sheet, "Lohikeitto")).toBe("2");
    expect(count(sheet, "Shakshuka")).toBe("2");
  });

  it("keeps one send at a time when the sheet closes with a count on its way and opens again", async () => {
    serve();
    renderTab();
    let sheet = await openRecipes("Lohikeitto ×1");
    const first = holdNextAnswer();
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    pressOutsideSheet();
    await waitFor(() => expect(openSheet("Recipes on the list")).toBeNull());
    sheet = await openRecipes("Lohikeitto ×1");
    expect(count(sheet, "Lohikeitto")).toBe("2");
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    await settle();
    expect(sentCounts()).toEqual([2]);
    await first.release();
    await waitFor(() => expect(sentCounts()).toEqual([2, 3]));
    await screen.findByRole("button", { name: "Lohikeitto ×3", hidden: true });
  });

  it("never sends a count still waiting to a list another device put in place of the one it was pressed on", async () => {
    serve();
    renderTab(<Reader />);
    const sheet = await openRecipes("Lohikeitto ×1");
    const gate = deferred<void>();
    const real = sendBatches.getMockImplementation()!;
    sendBatches.mockImplementationOnce((...args) => gate.promise.then(() => real(...args)));
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    fireEvent.click(stepper(sheet, "More", "Shakshuka"));
    await settle();
    expect(sentCounts()).toEqual([2]);
    // Another device moves the list to days that share none: a new list with the same recipes stands in its place.
    server.listId = OTHER_LIST_ID;
    await act(() => readAgain());
    await settle();
    // The count on its way meets the new list and is refused. Shakshuka's count was pressed on the old list.
    await act(async () => gate.resolve());
    await settle();
    await settle();
    expect(sendBatches.mock.calls.map(([id]) => id)).not.toContain(OTHER_LIST_ID);
    expect(server.batches.find((b) => b.recipeId === idOf("recipe:Shakshuka"))?.batches ?? 1).toBe(1);
  });
});
