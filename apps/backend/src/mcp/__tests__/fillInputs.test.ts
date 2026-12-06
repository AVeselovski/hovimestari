import { SuggestionAddSchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import type { z } from "zod";
import { DATES_SPREAD, DATES_TWICE, getFillAlternativesTool, proposeFillTool, REPLACE_MISSING } from "../tools/gap.js";
import { planEntriesTool } from "../tools/writes/entries.js";

// The inputs of the fill tools, without a database. A refusal the input can
// judge reads as a sentence, as get_days explains its range: the model sees
// the issue's message after "Invalid arguments for tool …:". What a date of
// `today` leaves open is the route schema's, after run resolves it.

const MONDAY = "2026-12-07";
const RECIPE = "0000000a-0000-4000-8000-0000000000bc";
const MEAL = "0000000d-0000-4000-8000-0000000000ef";

/** The messages of the issues `schema` raises for `input`, or none. */
function refusals(schema: z.ZodType, input: unknown): string[] {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
}

describe("propose_fill's input", () => {
  const input = proposeFillTool.inputSchema;

  it("takes distinct dates within 42 days, today among them", () => {
    expect(refusals(input, { dates: [MONDAY, "2026-12-08", "today"] })).toEqual([]);
    expect(refusals(input, { dates: [MONDAY, "2027-01-17"] })).toEqual([]);
  });

  it("refuses a date given twice with a sentence", () => {
    expect(refusals(input, { dates: [MONDAY, "2026-12-08", MONDAY] })).toEqual([DATES_TWICE]);
    expect(refusals(input, { dates: ["today", "today"] })).toEqual([DATES_TWICE]);
  });

  it("refuses dates that span more than 42 days with a sentence", () => {
    // 2026-12-07 to 2027-01-18 is 43 days, both counted.
    expect(refusals(input, { dates: ["2027-01-18", MONDAY] })).toEqual([DATES_SPREAD]);
    expect(DATES_SPREAD).toBe("Give dates within 42 days, the first and last both counted.");
  });
});

describe("get_fill_alternatives' input", () => {
  const input = getFillAlternativesTool.inputSchema;
  const recipe = { kind: "recipe", recipeId: RECIPE, servings: 1 };
  const meal = { kind: "saved_meal", savedMealId: MEAL, count: 1 };
  const proposal = [
    { date: MONDAY, add: recipe },
    { date: "2026-12-08", add: meal },
  ];

  it("takes an item of the proposal on its date, in either case, or with today on one side", () => {
    expect(refusals(input, { date: MONDAY, proposal, replace: { kind: "recipe", id: RECIPE } })).toEqual([]);
    expect(refusals(input, { date: MONDAY, proposal, replace: { kind: "recipe", id: RECIPE.toUpperCase() } })).toEqual(
      [],
    );
    expect(refusals(input, { date: "today", proposal, replace: { kind: "saved_meal", id: MEAL } })).toEqual([]);
  });

  it("refuses an item to replace that is not in the proposal on that date with a sentence", () => {
    for (const body of [
      { date: "2026-12-08", proposal, replace: { kind: "recipe", id: RECIPE } },
      { date: MONDAY, proposal, replace: { kind: "saved_meal", id: RECIPE } },
      { date: MONDAY, proposal, replace: { kind: "recipe", id: MEAL } },
    ]) {
      expect(refusals(input, body)).toEqual([REPLACE_MISSING]);
    }
  });
});

describe("plan_entries' input", () => {
  const entries = planEntriesTool.inputSchema.shape.entries;

  it("takes every add field a proposal gives, flat beside the date, and nothing else", () => {
    const keysOf = (shape: object) => Object.keys(shape).sort();
    expect(entries.element.options.map((o) => keysOf(o.shape))).toEqual(
      SuggestionAddSchema.options.map((o) => keysOf({ ...o.shape, date: null })),
    );
  });

  it("takes each kind of add as propose_fill gives it", () => {
    const adds = [
      { kind: "recipe", recipeId: RECIPE, servings: 1.5 },
      { kind: "saved_meal", savedMealId: MEAL, count: 2 },
      { kind: "food", foodId: RECIPE, amount: { grams: 150 } },
      { kind: "food", foodId: RECIPE, amount: { portionId: MEAL, count: 2 } },
    ];
    for (const add of adds) {
      expect(SuggestionAddSchema.safeParse(add).success).toBe(true);
      expect(refusals(entries, [{ date: "today", ...add }])).toEqual([]);
    }
    expect(refusals(entries, [{ date: MONDAY, ...adds[0], status: "eaten" }])).not.toEqual([]);
  });
});
