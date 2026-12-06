import { describe, expect, it } from "@jest/globals";
import { ASSISTANT_CHANGE_ACTIONS, AssistantChangeActionSchema } from "../assistantChanges.js";
import { SavedMealSchema } from "../savedMeals.js";

// A saved meal carries its favourite mark. A server that does not send one
// yet still parses, as a meal that is not a favourite.

const meal = {
  id: "00000000-0000-4000-8000-000000000001",
  name: "Chicken bowl",
  source: "Wolt",
  figures: { energyKcal: 640, proteinG: 42, carbsG: 60, fatG: 20 },
  archived: false,
  lastCount: null,
};

describe("SavedMealSchema, the favourite", () => {
  it("reads the mark the server sends", () => {
    expect(SavedMealSchema.parse({ ...meal, favourite: true }).favourite).toBe(true);
    expect(SavedMealSchema.parse({ ...meal, favourite: false }).favourite).toBe(false);
  });

  it("reads a meal without the mark as not a favourite", () => {
    expect(SavedMealSchema.parse(meal).favourite).toBe(false);
  });

  it("refuses a mark that is not a boolean", () => {
    expect(SavedMealSchema.safeParse({ ...meal, favourite: "yes" }).success).toBe(false);
  });
});

describe("the saved meal favourite actions", () => {
  it.each(["saved_meal.favourite_set", "saved_meal.favourite_unset"])("names %s", (action) => {
    expect(ASSISTANT_CHANGE_ACTIONS).toContain(action);
    expect(AssistantChangeActionSchema.safeParse(action).success).toBe(true);
  });
});
