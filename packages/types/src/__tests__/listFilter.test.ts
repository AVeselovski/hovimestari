import { describe, expect, it } from "@jest/globals";
import type { z } from "zod";
import {
  FoodFilterSchema,
  FoodSearchQuerySchema,
  MealFilterSchema,
  SavedMealsQuerySchema,
  filterMeals,
  sortMeals,
  withinBounds,
  type SavedMeal,
} from "../index.js";

// Finding saved meals, as the web filters them on the device and the server
// filters them for GET /saved-meals and list_saved_meals: the same two
// functions on both sides.

let n = 0;
const meal = (name: string, over: Partial<SavedMeal> = {}): SavedMeal => {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
    name,
    source: null,
    description: null,
    figures: { energyKcal: 500, proteinG: 30, carbsG: 40, fatG: 15 },
    archived: false,
    favourite: false,
    lastCount: null,
    ...over,
  };
};
const names = (list: SavedMeal[]) => list.map((m) => m.name);
const figures = (proteinG: number, energyKcal = 500) => ({ energyKcal, proteinG, carbsG: 0, fatG: 0 });

describe("withinBounds", () => {
  it("compares the figure as shown to one decimal, never the bound", () => {
    // 22.25 is shown as 22.3.
    const shown = { proteinG: 22.25, energyKcal: 300 };
    expect(withinBounds(shown, { minProteinG: 22.3 })).toBe(true);
    expect(withinBounds(shown, { maxProteinG: 22.3 })).toBe(true);
    expect(withinBounds(shown, { minProteinG: 22.34 })).toBe(false);
    expect(withinBounds(shown, { maxProteinG: 22.26 })).toBe(false);
  });

  it("holds every bound at once, and none when none is given", () => {
    const f = { proteinG: 30, energyKcal: 600 };
    expect(withinBounds(f, {})).toBe(true);
    expect(withinBounds(f, { minProteinG: 30, maxEnergyKcal: 600 })).toBe(true);
    expect(withinBounds(f, { minProteinG: 30, maxEnergyKcal: 599.9 })).toBe(false);
    expect(withinBounds(f, { minEnergyKcal: 600.1 })).toBe(false);
  });
});

describe("filterMeals", () => {
  it("keeps the meals whose name or source holds every word, case and accents folded", () => {
    const list = [
      meal("Kanasalaatti", { source: "Wolt" }),
      meal("Pähkinäpuuro"),
      meal("Lohikeitto", { source: "Foodora" }),
    ];
    expect(names(filterMeals(list, { q: "kana" }))).toEqual(["Kanasalaatti"]);
    expect(names(filterMeals(list, { q: "WOLT" }))).toEqual(["Kanasalaatti"]);
    expect(names(filterMeals(list, { q: "pahkina" }))).toEqual(["Pähkinäpuuro"]);
    expect(names(filterMeals(list, { q: "kana wolt" }))).toEqual(["Kanasalaatti"]);
    expect(names(filterMeals(list, { q: "kana foodora" }))).toEqual([]);
    expect(names(filterMeals(list, { q: "  " }))).toEqual(names(list));
  });

  it("keeps the meals from the source alone, compared exactly as the chip names it", () => {
    const list = [meal("A", { source: "Wolt" }), meal("B", { source: "wolt" }), meal("C")];
    expect(names(filterMeals(list, { source: "Wolt" }))).toEqual(["A"]);
    expect(names(filterMeals(list, { source: "Foodora" }))).toEqual([]);
    expect(names(filterMeals(list, {}))).toEqual(["A", "B", "C"]);
  });

  it("keeps the favourites alone when asked, and every meal with favourites false", () => {
    const list = [meal("A", { favourite: true }), meal("B")];
    expect(names(filterMeals(list, { favourites: true }))).toEqual(["A"]);
    expect(names(filterMeals(list, { favourites: false }))).toEqual(["A", "B"]);
  });

  it("keeps the meals per meal within the bounds as shown, at the rounding edge", () => {
    const edge = meal("Edge", { figures: figures(22.25) });
    const lean = meal("Lean", { figures: figures(10, 300) });
    expect(names(filterMeals([edge, lean], { minProteinG: 22.3 }))).toEqual(["Edge"]);
    expect(names(filterMeals([edge, lean], { maxProteinG: 22.2 }))).toEqual(["Lean"]);
    expect(names(filterMeals([edge, lean], { maxEnergyKcal: 300 }))).toEqual(["Lean"]);
  });

  it("checks archived only when it is given", () => {
    const list = [meal("A"), meal("B", { archived: true })];
    expect(names(filterMeals(list, { archived: false }))).toEqual(["A"]);
    expect(names(filterMeals(list, { archived: true }))).toEqual(["B"]);
    expect(names(filterMeals(list, {}))).toEqual(["A", "B"]);
  });

  it("keeps the order it was given", () => {
    const list = [meal("Ö"), meal("A"), meal("K")];
    expect(names(filterMeals(list, {}))).toEqual(["Ö", "A", "K"]);
  });
});

describe("sortMeals", () => {
  it("by name in Finnish order, å, ä and ö after z", () => {
    const list = [meal("Ö"), meal("Z"), meal("Ä"), meal("a"), meal("Å")];
    expect(names(sortMeals(list, "name"))).toEqual(["a", "Z", "Å", "Ä", "Ö"]);
  });

  it("by protein, most per meal first, ties by name", () => {
    const list = [
      meal("B", { figures: figures(30) }),
      meal("C", { figures: figures(40) }),
      meal("A", { figures: figures(30) }),
    ];
    expect(names(sortMeals(list, "protein"))).toEqual(["C", "A", "B"]);
  });

  it("by energy, fewest kcal per meal first, ties by name", () => {
    const list = [
      meal("B", { figures: figures(1, 400) }),
      meal("C", { figures: figures(1, 300) }),
      meal("A", { figures: figures(1, 400) }),
    ];
    expect(names(sortMeals(list, "energy"))).toEqual(["C", "A", "B"]);
  });

  it("compares figures as shown, so two that show alike tie and go by name", () => {
    const list = [meal("B", { figures: figures(22.25) }), meal("A", { figures: figures(22.3) })];
    expect(names(sortMeals(list, "protein"))).toEqual(["A", "B"]);
  });

  it("orders two of one name by id, and answers a new array", () => {
    const first = meal("Keitto");
    const second = meal("Keitto");
    const list = [second, first];
    const sorted = sortMeals(list, "name");
    expect(sorted.map((m) => m.id)).toEqual([first.id, second.id]);
    expect(list.map((m) => m.id)).toEqual([second.id, first.id]);
  });
});

describe("the filter schemas", () => {
  it("MealFilterSchema defaults to active meals by name", () => {
    expect(MealFilterSchema.parse({})).toEqual({ archived: false, sort: "name" });
    expect(MealFilterSchema.safeParse({ sort: "lastPutOn" }).success).toBe(false);
  });

  it("SavedMealsQuerySchema with no query is today's query: active meals by name", () => {
    expect(SavedMealsQuerySchema.parse({})).toEqual({ archived: false, sort: "name" });
    expect(SavedMealsQuerySchema.parse({ archived: "true" })).toEqual({ archived: true, sort: "name" });
    expect(SavedMealsQuerySchema.safeParse({ archived: "yes" }).success).toBe(false);
  });

  it("SavedMealsQuerySchema and MealFilterSchema name the same fields, so the route and the tool take one filter", () => {
    expect(Object.keys(SavedMealsQuerySchema.shape).sort()).toEqual(Object.keys(MealFilterSchema.shape).sort());
  });

  it.each([
    { name: "SavedMealsQuerySchema", schema: SavedMealsQuerySchema as z.ZodType<{ source?: string }> },
    { name: "MealFilterSchema", schema: MealFilterSchema as z.ZodType<{ source?: string }> },
  ])("$name trims the source as a stored one is, and refuses a blank one", ({ schema }) => {
    expect(schema.parse({ source: "  Wolt " }).source).toBe("Wolt");
    expect(schema.safeParse({ source: "" }).success).toBe(false);
    expect(schema.safeParse({ source: "   " }).success).toBe(false);
    expect(schema.parse({ source: ` ${"x".repeat(40)} ` }).source).toHaveLength(40);
    expect(schema.safeParse({ source: "x".repeat(41) }).success).toBe(false);
    expect(schema.safeParse({ q: "x".repeat(101) }).success).toBe(false);
  });

  it("SavedMealsQuerySchema reads the filter's strings", () => {
    expect(
      SavedMealsQuerySchema.parse({
        q: "kana",
        source: "Wolt",
        minProteinG: "22.3",
        maxEnergyKcal: "600",
        favourites: "true",
        sort: "protein",
      }),
    ).toEqual({
      archived: false,
      q: "kana",
      source: "Wolt",
      minProteinG: 22.3,
      maxEnergyKcal: 600,
      favourites: true,
      sort: "protein",
    });
    expect(SavedMealsQuerySchema.safeParse({ favourites: "yes" }).success).toBe(false);
    expect(SavedMealsQuerySchema.safeParse({ minProteinG: "-1" }).success).toBe(false);
    expect(SavedMealsQuerySchema.safeParse({ source: "x".repeat(41) }).success).toBe(false);
  });

  it("FoodSearchQuerySchema reads favourites as a flag, and leaves it out when it is not sent", () => {
    expect(FoodSearchQuerySchema.parse({ q: "rahka" })).toEqual({ q: "rahka", limit: 30 });
    expect(FoodSearchQuerySchema.parse({ q: "rahka", favourites: "true" }).favourites).toBe(true);
    expect(FoodSearchQuerySchema.parse({ q: "rahka", favourites: "false" }).favourites).toBe(false);
    expect(FoodSearchQuerySchema.safeParse({ q: "rahka", favourites: "1" }).success).toBe(false);
  });

  it("FoodFilterSchema holds favourites only", () => {
    expect(FoodFilterSchema.parse({ favourites: true })).toEqual({ favourites: true });
    expect(FoodFilterSchema.parse({ minProteinG: 1 })).toEqual({});
  });
});
