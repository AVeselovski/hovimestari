import { setTestLocale } from "@/__tests__/helpers/locale";
import { openSheet } from "@/__tests__/sheet";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { changeGroceryLine, getGroceryList, setGroceryDays, setGroceryTicks } from "@/lib/api/groceries";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal, renderTab, row, rowStates, settle } from "./groceriesTabHarness";
import { keyOf, LIST_ID, NOW, week } from "./groceryFixtures";

// The Groceries tab's actions against a faked server, with the real outbox,
// catalog and toasts: Copy as text, Left off and what a press redraws. A
// British phone, as the design's examples read.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryDays: jest.fn(),
  setGroceryTicks: jest.fn(),
  changeGroceryLine: jest.fn(),
}));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

/** How many times each row has drawn, by line key: a row reads its entry once per draw. */
const mockRowDraws = new Map<string, number>();
jest.mock("@/components/groceries/useTick", () => {
  const actual = jest.requireActual<typeof import("@/components/groceries/useTick")>("@/components/groceries/useTick");
  return {
    ...actual,
    useTickEntry: (listId: string | null, key: string) => {
      mockRowDraws.set(key, (mockRowDraws.get(key) ?? 0) + 1);
      return actual.useTickEntry(listId, key);
    },
  };
});

const getList = jest.mocked(getGroceryList);
const sendTicks = jest.mocked(setGroceryTicks);

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  getList.mockReset().mockResolvedValue(week());
  sendTicks.mockReset().mockResolvedValue(undefined);
  jest.mocked(setGroceryDays).mockReset();
  jest.mocked(changeGroceryLine).mockReset();
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  localStorage.clear();
});

describe("Copy as text", () => {
  it("copies the lines not ticked and counts them in the toast", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    act(() => onlineManager.setOnline(false));
    fireEvent.click(row("Sipuli"));
    fireEvent.click(screen.getByRole("button", { name: "Copy as text" }));
    expect(await screen.findByText("Copied 7 lines.")).toBeInTheDocument();
    const text = String(writeText.mock.calls[0]![0]);
    expect(text.startsWith("Groceries, Mon 7 Dec to Sun 13 Dec\n\nFruit and vegetables\nPersilja: 1")).toBe(true);
    expect(text).not.toContain("Sipuli");
  });

  it("copies nothing when nothing is left to buy, and says so", async () => {
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const all = week();
    const keys = all.aisles.flatMap((a) => a.lines.map((l) => l.key));
    getList.mockResolvedValue(week({ choices: keys.map((key) => ({ key, choice: "off" as const })) }));
    renderTab();
    await screen.findByText("Nothing to buy on these days.");
    fireEvent.click(screen.getByRole("button", { name: "Copy as text" }));
    expect(await screen.findByText("Nothing left to buy.")).toBeInTheDocument();
    expect(writeText).not.toHaveBeenCalled();
  });

  it("says when the list could not be copied", async () => {
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText: jest.fn().mockRejectedValue(new Error("denied")) },
      configurable: true,
    });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    fireEvent.click(screen.getByRole("button", { name: "Copy as text" }));
    expect(await screen.findByText("Could not copy the list.")).toBeInTheDocument();
  });
});

describe("lines left off", () => {
  const SALT = week()
    .aisles.flatMap((a) => a.lines)
    .find((l) => l.name === "Suola")!.key;
  const leftOff = () => week({ choices: [{ key: SALT, choice: "off" }] });

  it("sit closed at the list's end, and Put back puts a line back on the list", async () => {
    getList.mockResolvedValue(leftOff());
    jest.mocked(changeGroceryLine).mockResolvedValue(week());
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    expect(rowStates().map((r) => r.name)).not.toContain("Suola");
    const details = document.querySelector<HTMLDetailsElement>("[data-left-off]")!;
    expect(details.open).toBe(false);
    expect(within(details).getByText("Left off (1)")).toBeInTheDocument();
    fireEvent.click(within(details).getByRole("button", { name: "Put Suola back" }));
    expect(await screen.findByText("Put Suola back on your lists.")).toBeInTheDocument();
    expect(jest.mocked(changeGroceryLine)).toHaveBeenCalledWith(LIST_ID, { key: SALT, leftOff: false });
    expect(rowStates().map((r) => r.name)).toContain("Suola");
    expect(document.querySelector("[data-left-off]")).toBeNull();
  });

  const PARSLEY = keyOf("parsley");
  const offList = (...keys: string[]) => week({ choices: keys.map((key) => ({ key, choice: "off" as const })) });
  async function putBack(name: string): Promise<void> {
    await screen.findByRole("heading", { name: "Pantry" });
    const details = document.querySelector<HTMLDetailsElement>("[data-left-off]")!;
    details.open = true;
    const button = within(details).getByRole("button", { name: `Put ${name} back` });
    button.focus();
    fireEvent.click(button);
    await screen.findByText(`Put ${name} back on your lists.`);
  }

  it("move focus after Put back to the next line's Put back", async () => {
    getList.mockResolvedValue(offList(PARSLEY, SALT));
    jest.mocked(changeGroceryLine).mockResolvedValue(offList(SALT));
    renderTab();
    await putBack("Persilja");
    await waitFor(() => expect(document.activeElement).toHaveAccessibleName("Put Suola back"));
  });

  it("move focus after Put back on the last line to the Left off summary", async () => {
    getList.mockResolvedValue(offList(PARSLEY, SALT));
    jest.mocked(changeGroceryLine).mockResolvedValue(offList(PARSLEY));
    renderTab();
    await putBack("Suola");
    await waitFor(() => expect(document.activeElement?.tagName).toBe("SUMMARY"));
    expect(document.activeElement).toHaveTextContent("Left off (1)");
  });

  it("move focus after Put back on the only line to that line's tick", async () => {
    getList.mockResolvedValue(leftOff());
    jest.mocked(changeGroceryLine).mockResolvedValue(week());
    renderTab();
    await putBack("Suola");
    await waitFor(() => expect(document.activeElement).toBe(row("Suola")));
  });

  it("try focus once after Put back: a line of that key shown by a later read takes none", async () => {
    // The server answers the line still left off, so no target is on the page after Put back.
    getList.mockResolvedValue(leftOff());
    jest.mocked(changeGroceryLine).mockResolvedValue(leftOff());
    renderTab();
    await putBack("Suola");
    await settle();
    // A refused tick reads the list again, and that read has the line back on it.
    getList.mockResolvedValue(week());
    sendTicks.mockRejectedValueOnce(refusal(400, "invalid_request"));
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(row("Suola")).toBeInTheDocument());
    await settle();
    expect(document.activeElement).not.toBe(row("Suola"));
  });

  it("are not shown when the list has none", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    expect(document.querySelector("[data-left-off]")).toBeNull();
  });
});

it("names its days with the year when they are not this year's", async () => {
  getList.mockResolvedValue(week({ today: "2027-01-02" }));
  renderTab();
  expect(
    await screen.findByRole("button", { name: "Days to shop for: Mon 7 Dec 2026 to Sun 13 Dec 2026. Change" }),
  ).toBeInTheDocument();
});

it("counts a saved tick as something a new list would drop, with no read since", async () => {
  renderTab();
  await screen.findByRole("heading", { name: "Pantry" });
  fireEvent.click(row("Sipuli"));
  await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
  await settle();
  expect(getList).toHaveBeenCalledTimes(1);
  fireEvent.click(document.querySelector<HTMLElement>("[data-days-button]")!);
  const sheet = await waitFor(() => {
    const open = openSheet("Days to shop for");
    if (!open) throw new Error("not open");
    return open;
  });
  fireEvent.change(within(sheet).getByLabelText("To"), { target: { value: "2026-12-27" } });
  fireEvent.change(within(sheet).getByLabelText("From"), { target: { value: "2026-12-21" } });
  expect(within(sheet).getByRole("button", { name: "Start new list" })).toBeInTheDocument();
});

describe("what a press redraws", () => {
  it("redraws the row ticked and no other", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    await settle();
    const before = new Map(mockRowDraws);
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(row("Sipuli")).toHaveAttribute("aria-checked", "true"));
    await settle();
    expect(mockRowDraws.get(keyOf("onion"))!).toBeGreaterThan(before.get(keyOf("onion"))!);
    expect(mockRowDraws.get(keyOf("garlic"))).toBe(before.get(keyOf("garlic")));
  });
});
