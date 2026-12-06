import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { FakeDays, serve } from "@/components/day/__tests__/fakeDays";
import { recordToasts } from "@/components/day/__tests__/harness";
import { TODAY, foodEntry } from "@/components/day/__tests__/support";
import { ToastProvider, ToastRegion } from "@/components/ui/Toast";
import { useAuth } from "@/contexts/AuthContext";
import { useEntryActions } from "@/hooks/useEntryActions";
import { TodayContext, type TodayState } from "@/hooks/useToday";
import { setEntriesStatus } from "@/lib/api/entries";
import { MAX_ENTRY_BATCH } from "@hovimestari/types";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// The entry actions on plain data, with no tab around them. What a mark sends
// and what its toast says are the hook's rules. Which entries a tab hands it
// is the tab's, and DayTab.test.tsx shows that through the screen.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/entries", () => ({
  addEntry: jest.fn(),
  setEntriesStatus: jest.fn(),
  patchEntry: jest.fn(),
  removeEntry: jest.fn(),
  restoreEntry: jest.fn(),
}));

const TODAY_STATE: TodayState = { today: TODAY, holding: false, confirm: "fresh", unconfirmed: false, retry: () => {} };

function Providers({ children }: { children?: ReactNode }): ReactNode {
  return (
    <TodayContext.Provider value={TODAY_STATE}>
      <ToastProvider>
        {children}
        <ToastRegion />
      </ToastProvider>
    </TodayContext.Provider>
  );
}

beforeEach(() => {
  clockFrom(`${TODAY}T12:00:00Z`);
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
});

describe("useEntryActions, mark all", () => {
  it("sends 130 entries as 100 then 30, in their order, and shows one toast for all of them", async () => {
    expect(MAX_ENTRY_BATCH).toBe(100);
    const planned = Array.from({ length: 130 }, (_, i) => foodEntry(`Food ${i}`, 10, { status: "planned" }));
    serve(new FakeDays(planned));
    const { result } = renderHook(() => useEntryActions(TODAY), { wrapper: Providers });
    const { shown, stop } = recordToasts();
    try {
      await act(async () => {
        await result.current.markAll(planned);
      });
      await waitFor(() => expect(shown).toHaveLength(1));
    } finally {
      stop();
    }
    const calls = jest.mocked(setEntriesStatus).mock.calls;
    expect(calls.map(([ids]) => ids.length)).toEqual([100, 30]);
    expect(calls.flatMap(([ids]) => ids)).toEqual(planned.map((e) => e.id));
    expect(calls.every(([, status]) => status === "eaten")).toBe(true);
    expect(shown).toEqual([expect.stringContaining("Marked 130 entries eaten.")]);
  });

  it("sends exactly 100 entries as one request", async () => {
    const planned = Array.from({ length: 100 }, (_, i) => foodEntry(`Food ${i}`, 10, { status: "planned" }));
    serve(new FakeDays(planned));
    const { result } = renderHook(() => useEntryActions(TODAY), { wrapper: Providers });
    await act(async () => {
      await result.current.markAll(planned);
    });
    const calls = jest.mocked(setEntriesStatus).mock.calls;
    expect(calls.map(([ids]) => ids)).toEqual([planned.map((e) => e.id)]);
  });
});
