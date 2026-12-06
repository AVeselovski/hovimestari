import { deferred } from "@/__tests__/helpers/queryClient";
import { useBatchSteps } from "@/components/groceries/useBatchSteps";
import type { GroceryOutcome } from "@/components/groceries/useGroceryActions";
import type { GroceryList } from "@hovimestari/types";
import { act, renderHook } from "@testing-library/react";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { fakeActions, NOW, week } from "./groceryFixtures";

// The batch steppers' sends on their own, with the list's writes faked: a
// recipe that leaves the list while a count of it is on its way.

beforeEach(() => clockFrom(NOW));
afterEach(() => jest.restoreAllMocks());

describe("useBatchSteps", () => {
  it("forgets the counts of a recipe that left the list mid-send, so they do not show when it comes back", async () => {
    const list = week();
    const soup = list.recipes.find((r) => r.recipe.name === "Lohikeitto")!;
    const without: GroceryList = { ...list, recipes: list.recipes.filter((r) => r !== soup) };
    const actions = fakeActions();
    const first = deferred<GroceryOutcome>();
    jest.mocked(actions.setBatches).mockReturnValueOnce(first.promise);
    const { result, rerender } = renderHook(({ shown }) => useBatchSteps(shown, actions), {
      initialProps: { shown: list },
    });

    act(() => result.current.step(soup, 2));
    act(() => result.current.step(soup, 3));
    expect(result.current.countOf(soup)).toBe(3);
    // A read lands with the recipe gone from the list, such as after its servings were moved off these days.
    rerender({ shown: without });
    await act(async () => first.resolve({ ok: true }));
    expect(actions.setBatches).toHaveBeenCalledTimes(1);

    // Planned again: the list's own count shows, not the count pressed before it left.
    rerender({ shown: { ...list } });
    expect(result.current.countOf(soup)).toBe(soup.batches);
    // A press on another recipe sends that recipe alone: the soup's old count never goes out.
    const chili = list.recipes.find((r) => r.recipe.name === "Chili con carne")!;
    await act(async () => result.current.step(chili, chili.batches + 1));
    expect(jest.mocked(actions.setBatches).mock.calls.map(([, r, n]) => [r.recipe.name, n])).toEqual([
      ["Lohikeitto", 2],
      ["Chili con carne", chili.batches + 1],
    ]);
  });
});
