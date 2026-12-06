import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { seenOf } from "@/components/groceries/groceryLine";
import { TickOutboxProvider, useTickOutbox } from "@/components/groceries/TickOutboxProvider";
import { useGroceryActions, type GroceryOutcome } from "@/components/groceries/useGroceryActions";
import { ToastProvider } from "@/components/ui/Toast";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { setGroceryRemovals, setGroceryTicks } from "@/lib/api/groceries";
import type { GroceryList } from "@hovimestari/types";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal } from "./groceriesTabHarness";
import { keyOf, lineOf, LIST_ID, NOW, week } from "./groceryFixtures";

// The list's writes on their own, with the tick outbox they share. A
// removal that fails presses again the tick it withdrew, unless a newer
// press took that tick's place while the removal was on its way. On screen
// the line's sheet covers the row then, so the newer press comes from
// outside it, such as a press another tab stored.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryTicks: jest.fn(),
  setGroceryRemovals: jest.fn(),
}));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

const wrapper = ({ children }: { children: ReactNode }) => (
  <ToastProvider>
    <TickOutboxProvider>{children}</TickOutboxProvider>
  </ToastProvider>
);
const useBoth = () => ({ actions: useGroceryActions(), ticks: useTickOutbox() });

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  jest.mocked(setGroceryTicks).mockReset();
  jest.mocked(setGroceryRemovals).mockReset();
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

describe("a removal that fails", () => {
  it("leaves a newer press made while it was on its way, and does not press the withdrawn tick over it", async () => {
    const list: GroceryList = week();
    const onion = lineOf(list, keyOf("onion"));
    const seen = seenOf(onion, list.list!);
    // The tick is on its way, and the removal waits behind it in the line's order.
    const tickSent = deferred<void>();
    jest
      .mocked(setGroceryTicks)
      .mockReturnValueOnce(tickSent.promise)
      .mockReturnValue(new Promise(() => undefined));
    const removal = deferred<GroceryList>();
    jest.mocked(setGroceryRemovals).mockReturnValueOnce(removal.promise);
    const { result } = renderHook(useBoth, { wrapper });

    act(() => result.current.ticks.press(LIST_ID, onion.key, { ticked: true, seen, name: onion.name }));
    await waitFor(() => expect(setGroceryTicks).toHaveBeenCalledTimes(1));
    let done!: Promise<GroceryOutcome>;
    act(() => {
      done = result.current.actions.removeLine(list, onion, { ticked: true, waiting: true, more: onion.more });
    });
    // A newer press on the line while the removal is out: an untick.
    act(() => result.current.ticks.press(LIST_ID, onion.key, { ticked: false, seen, name: onion.name }));
    await act(async () => tickSent.resolve());
    await waitFor(() => expect(setGroceryRemovals).toHaveBeenCalledTimes(1));
    await act(async () => {
      removal.reject(refusal(500, "internal_error"));
      expect((await done).ok).toBe(false);
    });

    expect(result.current.ticks.outbox?.get(LIST_ID, onion.key)?.ticked).toBe(false);
  });
});
