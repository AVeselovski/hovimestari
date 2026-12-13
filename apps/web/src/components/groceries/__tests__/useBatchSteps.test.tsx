import { deferred } from "@/__tests__/helpers/queryClient";
import { useBatchSteps } from "@/components/groceries/useBatchSteps";
import type { GroceryOutcome } from "@/components/groceries/useGroceryActions";
import { refusal } from "@/components/targets/__tests__/support";
import { AnsweredRefusal } from "@/lib/errors";
import type { GroceryList } from "@hovimestari/types";
import { act, renderHook } from "@testing-library/react";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { build, fakeActions, NOW, OTHER_LIST_ID, week, WEEK_RECIPES } from "./groceryFixtures";

// The batch steppers' sends on their own, with the list's writes faked: a
// recipe that leaves the list while a count of it is on its way, and a list
// another device puts in place of the one a count landed on.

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

  it("says a server fault on a count could not save, in the status line's words: a count is a save", async () => {
    const list = week();
    const soup = list.recipes.find((r) => r.recipe.name === "Lohikeitto")!;
    const actions = fakeActions();
    const fault = refusal(500, "internal_error");
    jest.mocked(actions.setBatches).mockResolvedValueOnce({ ok: false, failure: "the list's own line", cause: fault });
    const { result } = renderHook(() => useBatchSteps(list, actions));
    await act(async () => result.current.step(soup, soup.batches + 1));
    expect(result.current.failureOf(soup)).toBe("Could not save. Try again.");
  });

  it("sends a count pressed on a new list though the same count landed on the list before", async () => {
    const list = week();
    const soupOf = (l: GroceryList) => l.recipes.find((r) => r.recipe.name === "Lohikeitto")!;
    const chiliOf = (l: GroceryList) => l.recipes.find((r) => r.recipe.name === "Chili con carne")!;
    const actions = fakeActions();
    const chiliSend = deferred<GroceryOutcome>();
    jest.mocked(actions.setBatches).mockResolvedValueOnce({ ok: true }).mockReturnValueOnce(chiliSend.promise);
    const { result, rerender } = renderHook(({ shown }) => useBatchSteps(shown, actions), {
      initialProps: { shown: list },
    });
    const soup = soupOf(list);
    // The soup's 2 lands on this list, and the chili's count is on its way after it.
    await act(async () => {
      result.current.step(soup, soup.batches + 1);
      result.current.step(chiliOf(list), chiliOf(list).batches + 1);
    });
    expect(actions.setBatches).toHaveBeenCalledTimes(2);
    // Another device puts a new list in its place, with the soup's own count, before the chili's send answers.
    const other = build({ id: OTHER_LIST_ID, recipes: WEEK_RECIPES });
    rerender({ shown: other });
    expect(result.current.countOf(soupOf(other))).toBe(soupOf(other).batches);
    act(() => result.current.step(soupOf(other), soup.batches + 1));
    await act(async () =>
      chiliSend.resolve({ ok: false, failure: "x", cause: new AnsweredRefusal("grocery_list_changed") }),
    );
    // What the list before held is not what the new one holds: the press on the new list is sent to it.
    expect(actions.setBatches).toHaveBeenCalledTimes(3);
    const [sentOn, recipe, count] = jest.mocked(actions.setBatches).mock.calls[2]!;
    expect([sentOn.list?.id, recipe.recipe.name, count]).toEqual([OTHER_LIST_ID, "Lohikeitto", soup.batches + 1]);
  });
});
