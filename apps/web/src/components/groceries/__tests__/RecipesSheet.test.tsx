import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet, pressOutsideSheet } from "@/__tests__/sheet";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { setGroceryBatches } from "@/lib/api/groceries";
import type { GroceryList } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal, renderTab, settle } from "./groceriesTabHarness";
import { day, idOf, LIST_ID, NOW } from "./groceryFixtures";
import { serve } from "./groceryServer";

// The recipes sheet's batch steppers, from the Groceries tab against a faked
// server that builds its answers with `buildGroceryList`: the bounds at 0
// and 100, quick presses, sends on two recipes, a sheet closed with a send
// on its way, and a send that fails.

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
/** The failure line's words, without the room it holds unseen. */
const failureText = (sheet: HTMLElement) =>
  sheet.ownerDocument.querySelector("[data-batch-failure] > span:not([aria-hidden])")!.textContent;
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

  it("puts the list's count back and says why when a send fails, and the next press clears the line", async () => {
    serve();
    renderTab();
    const sheet = await openRecipes("Lohikeitto ×1");
    sendBatches.mockRejectedValueOnce(refusal(500, "internal_error"));
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    const line = sheet.querySelector<HTMLElement>("[data-sheet-footer] [data-batch-failure]")!;
    expect(line).toHaveAttribute("role", "alert");
    expect(failureText(sheet)).toBe("");
    await waitFor(() => expect(failureText(sheet)).not.toBe(""));
    expect(count(sheet, "Lohikeitto")).toBe("1");
    fireEvent.click(stepper(sheet, "More", "Lohikeitto"));
    expect(failureText(sheet)).toBe("");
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
});
