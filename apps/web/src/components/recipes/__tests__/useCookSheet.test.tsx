import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { deferred } from "@/__tests__/helpers/queryClient";
import { TODAY, recipeEntry } from "@/components/day/__tests__/support";
import { useAuth, useOptionalAuth } from "@/contexts/AuthContext";
import { getCook } from "@/lib/api/cooks";
import { getRecipe } from "@/lib/api/recipes";
import { readRecipeForForm } from "@/lib/recipeRead";
import type { Cook, Entry, Recipe } from "@hovimestari/types";
import { act, renderHook } from "@testing-library/react";
import { useCookSheet, type CookSheetOptions } from "../useCookSheet";
import { cookOf, shakshuka } from "./recipeFixtures";
import { refusedAt } from "./recipeServer";

// ---------------------------------------------------------------------------
// useCookSheet on its own: what a recipe read that answers late may still
// do. Whether the sheet opens is asked of the host when the answer arrives,
// a later press takes the place of an earlier one, and a host that is gone
// hears nothing. The three hosts are driven in CookSheet.ways.test.tsx.
// ---------------------------------------------------------------------------

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/" }));
jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/recipes", () => ({ getRecipe: jest.fn() }));
jest.mock("@/lib/api/cooks", () => ({ getCook: jest.fn() }));
jest.mock("@/lib/recipeRead", () => {
  const actual = jest.requireActual("@/lib/recipeRead");
  return { ...actual, readRecipeForForm: jest.fn(actual.readRecipeForForm) };
});

const actions = { logCook: jest.fn(), saveCook: jest.fn(), holding: false };
let recipe: Recipe;
let entry: Entry;
let opener: HTMLButtonElement;

beforeEach(() => {
  clockFrom(`${TODAY}T12:00:00Z`);
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  recipe = shakshuka();
  entry = recipeEntry("Shakshuka", 1, recipe.basis, { recipe: { id: recipe.id, archived: false, deleted: false } });
  opener = document.createElement("button");
});
afterEach(() => jest.restoreAllMocks());

function mount(options: Partial<CookSheetOptions> = {}) {
  const onReadFailed = jest.fn();
  const mayOpen = jest.fn(() => true);
  const hook = renderHook(() => useCookSheet(actions, { onReadFailed, mayOpen, ...options }));
  const press = () => act(() => hook.result.current.open(opener, { recipeId: recipe.id, day: TODAY }));
  return { ...hook, onReadFailed, mayOpen, press };
}

const tick = () => act(() => new Promise((r) => setTimeout(r, 10)));

describe("useCookSheet", () => {
  it("opens on the answer when the host says it still may, and is busy until then", async () => {
    const held = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValue(held.promise);
    const { result, press, mayOpen } = mount();
    press();
    expect(result.current.reading).toBe(true);
    expect(result.current.isOpen).toBe(false);
    await act(async () => held.resolve(recipe));
    await tick();
    expect(mayOpen).toHaveBeenCalledWith({ recipeId: recipe.id, day: TODAY });
    expect(result.current.isOpen).toBe(true);
    expect(result.current.reading).toBe(false);
  });

  it("opens nothing, and is no longer busy, when the host says it may not by the time the answer arrives", async () => {
    const held = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValue(held.promise);
    let may = true;
    const { result, press, onReadFailed } = mount({ mayOpen: () => may });
    press();
    may = false;
    await act(async () => held.resolve(recipe));
    await tick();
    expect(result.current.isOpen).toBe(false);
    expect(result.current.sheet).toBeNull();
    expect(result.current.reading).toBe(false);
    expect(onReadFailed).not.toHaveBeenCalled();
  });

  it("says a failed read to the host that may still open, and not to one that has moved on", async () => {
    let may = true;
    const { press, onReadFailed } = mount({ mayOpen: () => may });
    jest.mocked(getRecipe).mockRejectedValueOnce(refusedAt(404, "recipe_not_found"));
    press();
    await tick();
    expect(onReadFailed).toHaveBeenCalledTimes(1);
    expect(onReadFailed.mock.calls[0][0]).toBe("This recipe is no longer available.");
    jest.mocked(getRecipe).mockRejectedValueOnce(refusedAt(404, "recipe_not_found"));
    press();
    may = false;
    await tick();
    expect(onReadFailed).toHaveBeenCalledTimes(1);
  });

  it("says a server fault on the read as it says no answer: a read saves nothing", async () => {
    const { press, onReadFailed } = mount();
    jest.mocked(getRecipe).mockRejectedValueOnce(refusedAt(500, "internal_error"));
    press();
    await tick();
    expect(onReadFailed).toHaveBeenCalledTimes(1);
    expect(onReadFailed.mock.calls[0][0]).toBe("Could not confirm. Check your connection and try again.");
  });

  it("asks nothing of a host that is gone when the answer arrives, and tells it of no failure", async () => {
    const held = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValue(held.promise);
    const first = mount();
    first.press();
    first.unmount();
    await act(async () => held.resolve(recipe));
    await tick();
    expect(first.mayOpen).not.toHaveBeenCalled();

    const failing = deferred<Recipe>();
    jest.mocked(getRecipe).mockReturnValue(failing.promise);
    const second = mount();
    second.press();
    second.unmount();
    await act(async () => failing.reject(refusedAt(500, "internal")));
    await tick();
    expect(second.onReadFailed).not.toHaveBeenCalled();
    expect(second.mayOpen).not.toHaveBeenCalled();
  });

  describe("Edit batch", () => {
    const pressEdit = (hook: ReturnType<typeof mount>, cookId: string) =>
      act(() => hook.result.current.open(opener, { recipeId: recipe.id, cookId, entry, day: TODAY }));

    it("reads the recipe and the batch side by side, and opens once both have answered", async () => {
      const cook: Cook = cookOf(
        recipe,
        recipe.lines.map((line) => ({ line, from: line.id })),
        { entries: [entry] },
      );
      const heldRecipe = deferred<Recipe>();
      const heldCook = deferred<Cook>();
      jest.mocked(getRecipe).mockReturnValue(heldRecipe.promise);
      jest.mocked(getCook).mockReturnValue(heldCook.promise);
      const hook = mount();
      pressEdit(hook, cook.id);
      // Both are asked at once, not one after the other.
      expect(getRecipe).toHaveBeenCalledTimes(1);
      expect(getCook).toHaveBeenCalledWith(cook.id);
      await act(async () => heldRecipe.resolve(recipe));
      await tick();
      expect(hook.result.current.isOpen).toBe(false);
      expect(hook.result.current.reading).toBe(true);
      await act(async () => heldCook.resolve(cook));
      await tick();
      expect(hook.result.current.isOpen).toBe(true);
      expect(hook.result.current.sheet?.props).toMatchObject({ edit: { cook, entry }, entry: undefined, recipe });
    });

    it("opens nothing when the batch cannot be read, and says why to the host", async () => {
      jest.mocked(getRecipe).mockResolvedValue(recipe);
      jest.mocked(getCook).mockRejectedValueOnce(refusedAt(404, "cook_not_found"));
      const hook = mount();
      pressEdit(hook, "5a0b0c0d-0000-4000-8000-0000000000e1");
      await tick();
      expect(hook.result.current.isOpen).toBe(false);
      expect(hook.onReadFailed).toHaveBeenCalledTimes(1);
      expect(hook.onReadFailed.mock.calls[0][0]).toBe("This batch is no longer there. Close this and open it again.");
    });

    it("treats a batch with no answer as a failed read, and never opens the sheet to log a new batch", async () => {
      // Offline the batch is not read. Today the recipe is not either, so this case needs a read that
      // answers a recipe offline: the guard must hold whatever the recipe read does.
      jest.mocked(useAuth).mockReturnValue(fakeAuth("offline"));
      jest.mocked(useOptionalAuth).mockReturnValue(fakeAuth("offline"));
      jest.mocked(readRecipeForForm).mockResolvedValueOnce(recipe);
      const hook = mount();
      pressEdit(hook, "5a0b0c0d-0000-4000-8000-0000000000e1");
      await tick();
      expect(getCook).not.toHaveBeenCalled();
      expect(hook.result.current.isOpen).toBe(false);
      expect(hook.result.current.sheet).toBeNull();
      expect(hook.onReadFailed).toHaveBeenCalledTimes(1);
      expect(hook.result.current.reading).toBe(false);
    });
  });
});
