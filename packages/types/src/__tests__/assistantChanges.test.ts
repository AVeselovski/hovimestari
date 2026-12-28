import { describe, expect, it } from "@jest/globals";
import {
  ASSISTANT_CHANGE_ACTIONS,
  AssistantChangeSummarySchema,
  RecipeFieldChangeSchema,
} from "../assistantChanges.js";

// The record of a recipe's method is counts and step numbers, so it takes no
// negative count and no step numbered below 1.

const steps = { field: "steps", from: 4, to: 5, added: 1, removed: 0, changed: [2], reordered: false };

describe("RecipeFieldChangeSchema, the method", () => {
  it("takes counts from 0 and steps numbered from 1", () => {
    expect(RecipeFieldChangeSchema.safeParse(steps).success).toBe(true);
    expect(RecipeFieldChangeSchema.safeParse({ ...steps, from: null, to: 0, added: 0 }).success).toBe(true);
  });

  it.each([
    ["a negative from", { from: -1 }],
    ["a negative to", { to: -1 }],
    ["a negative added", { added: -1 }],
    ["a negative removed", { removed: -1 }],
    ["a step numbered 0", { changed: [0] }],
  ])("refuses %s", (_, part) => {
    expect(RecipeFieldChangeSchema.safeParse({ ...steps, ...part }).success).toBe(false);
  });
});

// A batch's record holds what a batch can change, its servings and its
// lines, the lines it noted, and each entry with whether it was attached.
describe("the cook.logged summary", () => {
  const entry = {
    kind: "recipe",
    name: "Shakshuka",
    date: "2026-11-21",
    status: "planned",
    amount: { servings: 1, asMade: true },
    figures: { energyKcal: 0, proteinG: 0, carbsG: 0, fatG: 0 },
  };
  const cook = {
    entity: "cook",
    recipeName: "Shakshuka",
    date: "2026-11-21",
    servings: 3,
    changes: [
      { field: "servings", from: 2, to: 3 },
      { field: "lines", added: [], removed: [{ name: "Oil", grams: 15 }], changed: [], reordered: false },
    ],
    lineNotes: ["Feta"],
    entries: [{ ...entry, attached: true }],
  };

  it("takes a batch's servings and lines", () => {
    expect(AssistantChangeSummarySchema.safeParse(cook).success).toBe(true);
  });

  it("keeps no note on a batch's changed line, as a recipe edit's changed line keeps one", () => {
    const changed = [{ name: "Feta", grams: { from: 60, to: 100 }, note: "added" }];
    const lines = { field: "lines", added: [], removed: [], changed, reordered: false };
    const parsed = AssistantChangeSummarySchema.parse({ ...cook, changes: [lines] });
    expect(parsed).toMatchObject({ changes: [{ changed: [{ name: "Feta", grams: { from: 60, to: 100 } }] }] });
    expect(JSON.stringify(parsed)).not.toContain("note");
    const edit = { entity: "recipe", name: "Shakshuka", changes: [lines] };
    expect(JSON.stringify(AssistantChangeSummarySchema.parse(edit))).toContain('"note":"added"');
  });

  it.each([
    ["a name change", { changes: [{ field: "name", from: "A", to: "B" }] }],
    ["a tags change", { changes: [{ field: "tags", from: null, to: ["Brunch"] }] }],
    ["servings with no recipe's servings", { changes: [{ field: "servings", from: null, to: 3 }] }],
    ["an entry that does not say whether it was attached", { entries: [entry] }],
    ["no lineNotes", { lineNotes: undefined }],
  ])("refuses %s", (_, part) => {
    expect(AssistantChangeSummarySchema.safeParse({ ...cook, ...part }).success).toBe(false);
  });

  it("lets a recipe saved from a batch name the batch, and a recipe made any other way leave it out", () => {
    const recipe = { entity: "recipe", name: "Shakshuka, spicy", changes: [] };
    expect(AssistantChangeSummarySchema.safeParse(recipe).success).toBe(true);
    const fromCook = { recipeName: "Shakshuka", date: "2026-11-21" };
    expect(AssistantChangeSummarySchema.safeParse({ ...recipe, fromCook }).success).toBe(true);
  });
});

// An edit's record: what changed from the batch as it was, its day among
// them, and every entry from it with no word on whether it was attached. A
// record from when a change reached one entry names that one alone.
describe("the cook.changed summary", () => {
  const entry = {
    kind: "recipe",
    name: "Shakshuka",
    date: "2026-11-21",
    status: "eaten",
    amount: { servings: 1, asMade: true },
    figures: { energyKcal: 410, proteinG: 24, carbsG: 10, fatG: 30 },
  };
  const lines = {
    field: "lines",
    added: [],
    removed: [],
    changed: [{ name: "Feta", grams: { from: 60, to: 120 }, note: "changed" }],
    reordered: false,
  };
  const change = {
    entity: "cook_change",
    recipeName: "Shakshuka",
    date: "2026-11-22",
    changes: [{ field: "date", from: "2026-11-21", to: "2026-11-22" }, { field: "servings", from: 2, to: 3 }, lines],
    entries: [entry],
  };

  it("takes the day, the servings and the lines, a line's note among them", () => {
    const parsed = AssistantChangeSummarySchema.parse(change);
    expect(JSON.stringify(parsed)).toContain('"note":"changed"');
  });

  it("takes every entry from the batch, and the one entry of a record from when a change reached one", () => {
    for (const entries of [[entry, { ...entry, date: "2026-11-23", status: "planned" }], [entry]]) {
      expect(AssistantChangeSummarySchema.parse({ ...change, entries })).toMatchObject({ entries });
    }
  });

  it("is the action cook.changed", () => {
    expect(ASSISTANT_CHANGE_ACTIONS).toContain("cook.changed");
  });

  it.each([
    ["a name change", { changes: [{ field: "name", from: "A", to: "B" }] }],
    ["a date that is not a day", { changes: [{ field: "date", from: "2026-11-21", to: "tomorrow" }] }],
    ["servings with no servings before", { changes: [{ field: "servings", from: null, to: 3 }] }],
    ["no entries", { entries: undefined }],
  ])("refuses %s", (_, part) => {
    expect(AssistantChangeSummarySchema.safeParse({ ...change, ...part }).success).toBe(false);
  });
});

// The grocery list's record: one form per action, inside the record's one
// union by entity, each told apart by what it changed.
describe("the grocery list summaries", () => {
  const days = { from: "2026-12-07", to: "2026-12-13" };
  const forms = {
    days: { entity: "grocery_list", change: "days", days, before: null, started: true },
    cleared: { entity: "grocery_list", change: "cleared", days },
    batches: { entity: "grocery_list", change: "batches", recipeName: "Chili con carne", from: 1, to: 2 },
    ticks: { entity: "grocery_list", change: "ticks", ticked: true, lines: ["Sipuli"] },
    item: { entity: "grocery_list", change: "item", name: "Tiskiaine", amount: null, aisle: "other" },
    line: {
      entity: "grocery_list",
      change: "line",
      name: "Sipuli",
      item: false,
      changes: [
        { field: "name", from: "Sipuli", to: "Punasipuli" },
        { field: "amount", from: null, to: "2 kpl" },
        { field: "aisle", from: "produce", to: "other" },
        { field: "leftOff", from: false, to: true },
      ],
    },
    removed: { entity: "grocery_list", change: "removed", lines: ["Sipuli", "Tiskiaine"] },
  };

  it.each(Object.entries(forms))("takes the %s form whole", (_, form) => {
    expect(AssistantChangeSummarySchema.parse(form)).toEqual(form);
  });

  it.each([
    ["a change it does not know", { ...forms.ticks, change: "sorted" }],
    ["an aisle it does not know", { ...forms.item, aisle: "garden" }],
    ["a negative batch count", { ...forms.batches, to: -1 }],
    ["a line change of a field it does not know", { ...forms.line, changes: [{ field: "price", from: 1, to: 2 }] }],
    ["days without a start", { ...forms.cleared, days: { to: "2026-12-13" } }],
  ])("refuses %s", (_, form) => {
    expect(AssistantChangeSummarySchema.safeParse(form).success).toBe(false);
  });
});
