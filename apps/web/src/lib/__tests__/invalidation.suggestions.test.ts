import { TEST_USER } from "@/__tests__/helpers/auth";
import { dayOf } from "@/components/day/__tests__/support";
import { detailOf, fineliFood, fineliPortion } from "@/components/foods/__tests__/support";
import { shakshuka } from "@/components/recipes/__tests__/recipeFixtures";
import type { SavedMeal } from "@hovimestari/types";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { registerTestQueryClient } from "../../__tests__/helpers/queryClient";
import {
  afterAddUnconfirmed,
  afterCookUnconfirmed,
  afterDayChange,
  afterEntryWrite,
  afterFavourite,
  afterFoodChangeOnDays,
  afterFoodGone,
  afterFoodNameLanguageChange,
  afterOwnFoodSaved,
  afterPortionDeleted,
  afterPortionSaved,
  afterRecipeArchived,
  afterRecipeGone,
  afterRecipeSaved,
  afterSavedMealArchived,
  afterSavedMealChange,
  afterSavedMealCreated,
  afterSavedMealGone,
  afterTargetsChange,
  afterTimeZoneChange,
} from "../invalidation";
import { queryKeys } from "../queryKeys";

// Every write that changes a day, the library or the targets reads the Day
// tab's list of suggestions again. The list is a read, never patched.

const tick = () => new Promise((r) => setTimeout(r, 0));

const FOOD = "00000000-0000-4000-8000-000000000004";
const MEAL: SavedMeal = {
  id: "00000000-0000-4000-8000-000000000002",
  name: "Shake",
  source: null,
  description: null,
  figures: { energyKcal: 60, proteinG: 8, carbsG: 3, fatG: 1 },
  archived: false,
  favourite: false,
  lastCount: null,
};

/** The list for one day, on screen, counting its reads. */
async function shownList(client: QueryClient) {
  const fn = jest.fn().mockResolvedValue({ date: "2026-11-16", gap: null, suggestions: [], overCount: 0 });
  const observer = new QueryObserver(client, {
    queryKey: queryKeys.suggestionList("2026-11-16", false, "|"),
    queryFn: fn,
    retry: false,
    staleTime: Infinity,
  });
  const unsubscribe = observer.subscribe(() => {});
  await tick();
  return { reads: () => fn.mock.calls.length, unsubscribe };
}

/** Anything the writes below read again answers at once. */
function answeringClient(): QueryClient {
  return registerTestQueryClient(new QueryClient({ defaultOptions: { queries: { queryFn: async () => null } } }));
}

describe("the list of suggestions", () => {
  it.each([
    ["an entry write", (c: QueryClient) => afterEntryWrite(c, [dayOf([])]).then((r) => r.settled)],
    ["an add that could not confirm", (c: QueryClient) => afterAddUnconfirmed(c, "2026-11-16")],
    ["a targets change", (c: QueryClient) => afterTargetsChange(c)],
    ["a favourite mark", (c: QueryClient) => afterFavourite(c, ["00000000-0000-4000-8000-000000000001"])],
    [
      "a saved meal archived",
      (c: QueryClient) => afterSavedMealArchived(c, "00000000-0000-4000-8000-000000000002", true),
    ],
    [
      "a recipe archived",
      (c: QueryClient) => afterRecipeArchived(c, "00000000-0000-4000-8000-000000000003", true).then((r) => r.settled),
    ],
    ["a cook that could not confirm", (c: QueryClient) => afterCookUnconfirmed(c, ["2026-11-16"])],
    ["a change of the food-name language", (c: QueryClient) => afterFoodNameLanguageChange(c, TEST_USER)],
    ["a change of the time zone", (c: QueryClient) => afterTimeZoneChange(c, TEST_USER)],
    ["a food change on days", (c: QueryClient) => afterFoodChangeOnDays(c)],
    [
      "an own food edited",
      (c: QueryClient) => afterOwnFoodSaved(c, detailOf(fineliFood("Rahka", { id: FOOD })), "edited"),
    ],
    ["a food found gone", (c: QueryClient) => afterFoodGone(c, FOOD)],
    ["a portion saved", (c: QueryClient) => afterPortionSaved(c, FOOD, fineliPortion("KPL_M", 55))],
    ["a portion deleted", (c: QueryClient) => afterPortionDeleted(c, FOOD, "00000000-0000-4000-8000-000000000005")],
    ["a saved meal created", (c: QueryClient) => afterSavedMealCreated(c, MEAL).then((r) => r.settled)],
    ["a saved meal edited", (c: QueryClient) => afterSavedMealChange(c, MEAL)],
    ["a saved meal gone", (c: QueryClient) => afterSavedMealGone(c, MEAL.id)],
    ["a recipe created", (c: QueryClient) => afterRecipeSaved(c, shakshuka(), true).then((r) => r.settled)],
    ["a recipe edited", (c: QueryClient) => afterRecipeSaved(c, shakshuka(), false).then((r) => r.settled)],
    ["a recipe gone", (c: QueryClient) => afterRecipeGone(c, "00000000-0000-4000-8000-000000000003")],
  ])("is read again after %s", async (_name, write) => {
    const client = answeringClient();
    const list = await shownList(client);
    const before = list.reads();
    await write(client);
    expect(list.reads()).toBe(before + 1);
    list.unsubscribe();
  });

  it("is read again when the server's today moves at midnight: yesterday has no gap, and every use moved by a day", async () => {
    const client = answeringClient();
    const list = await shownList(client);
    const before = list.reads();
    await afterDayChange(client);
    expect(list.reads()).toBe(before + 1);
    list.unsubscribe();
  });
});
