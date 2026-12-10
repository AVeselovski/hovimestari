import { savedMeal } from "@/components/recipes/__tests__/recipesHarness";
import { MAX_RECIPE_TAGS, type RecipeSummary } from "@hovimestari/types";
import { filtersInForce, mealChipsOf, NO_CHIPS, recipeChipsOf } from "../librarySegments";

// ---------------------------------------------------------------------------
// What each Library segment puts in the chip row after Favourites, what a
// press leaves chosen, and what is in force on a list.
// ---------------------------------------------------------------------------

const figures = { energyKcal: 400, proteinG: 30, carbsG: 40, fatG: 10 };
let next = 0;

function recipe(name: string, tags: readonly string[]): RecipeSummary {
  next += 1;
  return {
    id: `00000000-0000-4000-8000-${String(next).padStart(12, "0")}`,
    name,
    servings: 2,
    timeMinutes: null,
    tags: [...tags],
    favourite: false,
    archived: false,
    perServing: figures,
    basis: figures,
    lastPutOn: null,
    lastServings: null,
    imageId: null,
    foodsGone: false,
  };
}

describe("recipeChipsOf", () => {
  const recipes = [recipe("Pasta", ["dinner", "Quick"]), recipe("Curry", ["Dinner", "Spicy"])];

  it("offers each tag once whatever its case, in the spelling of the first recipe by name, in Finnish order", () => {
    expect(recipeChipsOf(recipes, []).options).toEqual(["Dinner", "Quick", "Spicy"]);
  });

  it("offers no tag while the recipes load", () => {
    expect(recipeChipsOf(undefined, []).options).toEqual([]);
  });

  it("counts a tag as chosen whatever its case, and a press lets go of it in any spelling", () => {
    const chips = recipeChipsOf(recipes, ["dinner"]);
    expect(chips.isOn("Dinner")).toBe(true);
    expect(chips.isOn("Quick")).toBe(false);
    expect(chips.toggle("Dinner")).toEqual([]);
    expect(chips.toggle("Quick")).toEqual(["dinner", "Quick"]);
  });

  it("keeps a chosen tag as a chip, after the tags in use, once no recipe holds it", () => {
    const chips = recipeChipsOf(recipes, ["Brunch"]);
    expect(chips.options).toEqual(["Dinner", "Quick", "Spicy", "Brunch"]);
    expect(chips.isOn("Brunch")).toBe(true);
  });

  it("chooses no more tags than a recipe filter takes, and still lets go of one", () => {
    const picks = Array.from({ length: MAX_RECIPE_TAGS }, (_, i) => `tag${i}`);
    const chips = recipeChipsOf(recipes, picks);
    expect(chips.toggle("Spicy")).toBe(picks);
    expect(chips.toggle("tag0")).toEqual(picks.slice(1));
  });
});

describe("mealChipsOf", () => {
  const meals = [savedMeal("Bowl", "Wolt"), savedMeal("Soup", "Foodora"), savedMeal("Burger", "Wolt")];

  it("offers each source once, in Finnish order, and none while the meals load", () => {
    expect(mealChipsOf(meals, []).options).toEqual(["Foodora", "Wolt"]);
    expect(mealChipsOf(undefined, []).options).toEqual([]);
  });

  it("chooses one source at a time: another lets go of the first, and the same again of both", () => {
    const chips = mealChipsOf(meals, ["Wolt"]);
    expect(chips.isOn("Wolt")).toBe(true);
    expect(chips.isOn("Foodora")).toBe(false);
    expect(chips.toggle("Foodora")).toEqual(["Foodora"]);
    expect(chips.toggle("Wolt")).toEqual([]);
  });

  it("keeps a chosen source as a chip, in its place, once no meal names it", () => {
    expect(mealChipsOf(meals, ["Kotipizza"]).options).toEqual(["Foodora", "Kotipizza", "Wolt"]);
    expect(mealChipsOf(undefined, ["Kotipizza"]).options).toEqual(["Kotipizza"]);
  });
});

describe("filtersInForce", () => {
  const byName = { sort: "name", bounds: {} } as const;

  it("is nothing with no chip and no filter, or a filter by name with no bound", () => {
    expect(filtersInForce(NO_CHIPS)).toEqual({ narrowed: false, filtered: false });
    expect(filtersInForce(NO_CHIPS, byName)).toEqual({ narrowed: false, filtered: false });
  });

  it("narrows with Favourites, with a chip of the segment, or with a bound", () => {
    expect(filtersInForce({ favourites: true, picks: [] })).toEqual({ narrowed: true, filtered: true });
    expect(filtersInForce({ favourites: false, picks: ["Wolt"] })).toEqual({ narrowed: true, filtered: true });
    expect(filtersInForce(NO_CHIPS, { sort: "name", bounds: { minProteinG: 30 } })).toEqual({
      narrowed: true,
      filtered: true,
    });
  });

  it("counts an order alone as a filter that narrows nothing", () => {
    expect(filtersInForce(NO_CHIPS, { sort: "protein", bounds: {} })).toEqual({ narrowed: false, filtered: true });
  });
});
