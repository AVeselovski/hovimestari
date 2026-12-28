import type { RecentList, SavedMeal, SavedMealList } from "@hovimestari/types";
import { QueryClient } from "@tanstack/react-query";
import { putMealFavourite } from "../mealCache";
import { queryKeys } from "../queryKeys";

let ids = 0;
function savedMeal(name: string, source: string | null, overrides: Partial<SavedMeal> = {}): SavedMeal {
  ids += 1;
  return {
    id: `00000000-0000-4000-8000-${String(ids).padStart(12, "0")}`,
    name,
    source,
    description: null,
    figures: { energyKcal: 600, proteinG: 40, carbsG: 60, fatG: 20 },
    archived: false,
    favourite: false,
    lastCount: null,
    ...overrides,
  };
}

describe("putMealFavourite", () => {
  it("turns the meal's mark in place in both lists and the recent items, and no other meal's", () => {
    const client = new QueryClient();
    const bowl = savedMeal("Chicken bowl", "Wolt");
    const soup = savedMeal("Salmon soup", null);
    const stew = savedMeal("Old stew", null, { archived: true });
    client.setQueryData<SavedMealList>(queryKeys.savedMealList(false), { meals: [bowl, soup] });
    client.setQueryData<SavedMealList>(queryKeys.savedMealList(true), { meals: [stew] });
    client.setQueryData<RecentList>(queryKeys.recents(), {
      items: [{ kind: "saved_meal", meal: soup, last: { count: 1 } }],
    });
    putMealFavourite(client, soup.id, true);
    putMealFavourite(client, stew.id, true);
    const active = client.getQueryData<SavedMealList>(queryKeys.savedMealList(false))!.meals;
    expect(active.map((m) => [m.name, m.favourite])).toEqual([
      ["Chicken bowl", false],
      ["Salmon soup", true],
    ]);
    expect(client.getQueryData<SavedMealList>(queryKeys.savedMealList(true))!.meals[0].favourite).toBe(true);
    const recent = client.getQueryData<RecentList>(queryKeys.recents())!.items[0];
    expect(recent.kind === "saved_meal" && recent.meal.favourite).toBe(true);
  });

  it("writes no list that was never read", () => {
    const client = new QueryClient();
    putMealFavourite(client, "00000000-0000-4000-8000-000000000001", true);
    expect(client.getQueryData(queryKeys.savedMealList(false))).toBeUndefined();
    expect(client.getQueryData(queryKeys.recents())).toBeUndefined();
  });
});
