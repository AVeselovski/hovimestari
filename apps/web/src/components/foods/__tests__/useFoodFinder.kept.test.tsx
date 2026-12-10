import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { foodSearchQuery } from "@/lib/queryOptions";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef, type ReactElement } from "react";
import { SEARCH_DEBOUNCE_MS, useFoodFinder } from "../useFoodFinder";

// The finder keeps a sheet's last search answer in the cache while a view
// covers the results, by observing it. That observer is there to keep the
// answer, not to read it: an answer that lands must not render the sheet
// that hosts the finder. The host here shows the field only, so no results
// observe the answer, and it counts its own renders.

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/" }));
jest.mock("@/lib/api/foods", () => ({
  searchFoods: jest.fn(() => new Promise(() => {})),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
  getFood: jest.fn(),
  createFood: jest.fn(),
  updateFood: jest.fn(),
  deleteFood: jest.fn(),
  addPortion: jest.fn(),
  updatePortion: jest.fn(),
  deletePortion: jest.fn(),
  setFavourite: jest.fn(),
  lookupBarcode: jest.fn(),
}));

let renders = 0;

function FieldOnlyHost({ withResults = false }: { withResults?: boolean }): ReactElement {
  renders += 1;
  const inputRef = useRef<HTMLInputElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const finder = useFoodFinder({
    open: true,
    canPick: true,
    inputRef,
    contentRef,
    say: jest.fn(),
    onPick: jest.fn(),
    onSavedOwnFood: jest.fn(),
    onOwnFoodDeleted: jest.fn(),
    onFoodGone: jest.fn(),
    label: "Search foods",
  });
  return (
    <div ref={contentRef}>
      {finder.field}
      {withResults && finder.results({ browse: null, notice: null })}
    </div>
  );
}

describe("useFoodFinder, the kept search answer", () => {
  it("keeps the settled search observed, and renders nothing when its answer lands", async () => {
    const client = registerTestQueryClient(createTestQueryClient());
    render(<FieldOnlyHost />, { wrapper: queryWrapper(client) });
    fireEvent.change(screen.getByLabelText("Search foods"), { target: { value: "rahka" } });
    await act(() => new Promise((r) => setTimeout(r, SEARCH_DEBOUNCE_MS + 50)));
    const { queryKey } = foodSearchQuery("rahka");
    expect(client.getQueryCache().find({ queryKey, exact: true })?.getObserversCount()).toBe(1);

    const before = renders;
    await act(async () => {
      client.setQueryData(queryKey, { foods: [], near: [] });
      await new Promise((r) => setTimeout(r, 0));
    });
    expect(renders).toBe(before);
  });

  it("keeps the very query the results read, so Back finds the answer they showed", async () => {
    const client = registerTestQueryClient(createTestQueryClient());
    render(<FieldOnlyHost withResults />, { wrapper: queryWrapper(client) });
    fireEvent.change(screen.getByLabelText("Search foods"), { target: { value: "rahka" } });
    await act(() => new Promise((r) => setTimeout(r, SEARCH_DEBOUNCE_MS + 50)));
    // One observed search in the cache, read by the results and kept by the finder. A kept key that drifted from the
    // results' would be a second query with an observer each.
    const searches = client.getQueryCache().findAll({ queryKey: queryKeys.foodSearches() });
    const observed = searches.filter((q) => q.getObserversCount() > 0);
    expect(observed.map((q) => [q.queryKey, q.getObserversCount()])).toEqual([[foodSearchQuery("rahka").queryKey, 2]]);
  });
});
