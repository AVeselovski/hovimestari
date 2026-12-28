import { describe, expect, it } from "@jest/globals";
import { ASSISTANT_CHANGE_ACTIONS, AssistantChangeActionSchema } from "../assistantChanges.js";
import { filterMeals } from "../listFilter.js";
import { SavedMealBodySchema, SavedMealEditBodySchema, SavedMealSchema, sortedSources } from "../savedMeals.js";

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

describe("SavedMealSchema, the description", () => {
  it("reads the text the server sends, and a meal without the field as one with none", () => {
    expect(SavedMealSchema.parse({ ...meal, description: "Rice.\nKimchi." }).description).toBe("Rice.\nKimchi.");
    expect(SavedMealSchema.parse({ ...meal, description: null }).description).toBeNull();
    expect(SavedMealSchema.parse(meal).description).toBeNull();
  });
});

describe("a saved meal's description, as it is sent", () => {
  const { id, name, source, figures } = meal;
  const edit = { name, source, figures };
  type Schema = typeof SavedMealBodySchema | typeof SavedMealEditBodySchema;
  const forms: [string, Schema, object][] = [
    ["SavedMealBodySchema", SavedMealBodySchema, { id, ...edit }],
    ["SavedMealEditBodySchema", SavedMealEditBodySchema, edit],
  ];

  it.each(forms)("%s trims it, keeps its line breaks and reads blank and null as none", (_name, schema, body) => {
    const read = (description: unknown) => schema.parse({ ...body, description }).description;
    expect(read("  Rice and chicken.\n\nKimchi on the side. \n")).toBe("Rice and chicken.\n\nKimchi on the side.");
    expect(read(" \n ")).toBeNull();
    expect(read("")).toBeNull();
    expect(read(null)).toBeNull();
  });

  it.each(forms)("%s takes 500 characters after trimming and refuses 501 with its own code", (_name, schema, body) => {
    const code = (description: unknown) => schema.safeParse({ ...body, description }).error?.issues[0].message;
    expect(code(`  ${"x".repeat(500)}  `)).toBeUndefined();
    expect(code("x".repeat(501))).toBe("meal_description_too_long");
    expect(code(7)).toBe("invalid_request");
  });

  it("is none on a create that leaves it out, and still left out on an edit that does", () => {
    expect(SavedMealBodySchema.parse({ id, ...edit }).description).toBeNull();
    expect("description" in SavedMealEditBodySchema.parse(edit)).toBe(false);
  });

  it("is no part of a search", () => {
    const kept = SavedMealSchema.parse({ ...meal, description: "Kimchi" });
    expect(filterMeals([kept], { q: "kimchi" })).toEqual([]);
    expect(filterMeals([kept], { q: "chicken" })).toEqual([kept]);
  });
});

describe("the saved meal favourite actions", () => {
  it.each(["saved_meal.favourite_set", "saved_meal.favourite_unset"])("names %s", (action) => {
    expect(ASSISTANT_CHANGE_ACTIONS).toContain(action);
    expect(AssistantChangeActionSchema.safeParse(action).success).toBe(true);
  });
});

describe("sortedSources", () => {
  it("keeps each source once, in Finnish order, as the source chips list them", () => {
    expect(sortedSources(["Wolt", "Äitee", "Foodora", "Wolt", "Ö-baari"])).toEqual([
      "Foodora",
      "Wolt",
      "Äitee",
      "Ö-baari",
    ]);
  });

  it("orders two sources Finnish order calls equal the same way whatever order they came in", () => {
    const composed = "Caf\u00e9";
    const decomposed = "Cafe\u0301";
    expect(composed.localeCompare(decomposed, "fi")).toBe(0);
    expect(sortedSources([composed, decomposed])).toEqual(sortedSources([decomposed, composed]));
    expect(sortedSources([decomposed, "Wolt", composed])).toEqual([decomposed, composed, "Wolt"]);
  });
});
