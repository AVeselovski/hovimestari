import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { AssistantEntryLineSchema } from "../assistantChanges.js";
import {
  CookBodySchema,
  cookDiff,
  cookDiffers,
  CookEditBodySchema,
  CookEditLineDraftSchema,
  CookEditResultSchema,
  type DiffLine,
} from "../cooks.js";

// What a batch changed from its recipe, and the body of a logged batch.
// A note is not a change, the order of the lines is not a change, and
// a line naming a recipe line the recipe no longer holds was added.

const line = (over: Partial<DiffLine> = {}): DiffLine => ({
  id: randomUUID(),
  foodId: randomUUID(),
  grams: 100,
  written: null,
  name: null,
  ...over,
});
const asMade = (l: DiffLine, over: Partial<DiffLine> = {}) => ({ ...l, id: randomUUID(), fromLineId: l.id, ...over });

describe("cookDiff", () => {
  const egg = line();
  const feta = line({ written: { amount: 1, unit: "pack" } });
  const salt = line({ foodId: null, grams: null, name: "Salt" });
  const recipe = [egg, feta, salt];

  it("finds nothing in a batch made as written, in any order", () => {
    const diff = cookDiff(recipe, 2, [asMade(salt), asMade(feta), asMade(egg)], 2);
    expect(diff).toEqual({ servings: null, changed: [], added: [], leftOut: [] });
    expect(cookDiffers(diff)).toBe(false);
  });

  it("names a changed yield alone as a difference", () => {
    const diff = cookDiff(
      recipe,
      2,
      recipe.map((l) => asMade(l)),
      3,
    );
    expect(diff.servings).toEqual({ recipe: 2, cook: 3 });
    expect(cookDiffers(diff)).toBe(true);
  });

  it("names each changed part of a line, and the lines added and left out", () => {
    const other = randomUUID();
    const cook = [
      asMade(egg, { foodId: other, grams: 120 }),
      asMade(feta, { written: { amount: 2, unit: "pack" } }),
      asMade(salt, { name: "Sea salt" }),
      { ...line(), fromLineId: null },
    ];
    const diff = cookDiff(recipe, 2, cook, 2);
    expect(diff.changed).toEqual([
      { lineId: cook[0]!.id, fromLineId: egg.id, fields: ["food", "amount"] },
      { lineId: cook[1]!.id, fromLineId: feta.id, fields: ["written"] },
      { lineId: cook[2]!.id, fromLineId: salt.id, fields: ["name"] },
    ]);
    expect(diff.added).toEqual([cook[3]!.id]);
    expect(diff.leftOut).toEqual([]);
    expect(cookDiff(recipe, 2, [asMade(egg)], 2).leftOut).toEqual([feta.id, salt.id]);
  });

  it("counts a line naming a recipe line that is gone, or one already named, as added", () => {
    const gone = { ...line(), fromLineId: randomUUID() };
    const twice = asMade(egg);
    const diff = cookDiff(recipe, 2, [asMade(egg), twice, gone, asMade(feta), asMade(salt)], 2);
    expect(diff.added).toEqual([twice.id, gone.id]);
    expect(diff.changed).toEqual([]);
  });
});

describe("CookBodySchema", () => {
  const counted = { counted: true, foodId: randomUUID(), amount: { grams: 100 } };
  const body = (over: object = {}) => ({
    id: randomUUID(),
    recipeId: randomUUID(),
    date: "2026-11-21",
    servings: 3,
    lines: [{ id: randomUUID(), ...counted, fromLineId: randomUUID() }],
    attach: [randomUUID()],
    ...over,
  });
  const codeOf = (input: unknown) => {
    const parsed = CookBodySchema.safeParse(input);
    return parsed.success ? null : parsed.error.issues[0]!.message;
  };

  it("takes a batch with an entry attached, its line's fromLineId defaulting to null", () => {
    const parsed = CookBodySchema.parse(body({ lines: [{ id: randomUUID(), ...counted }] }));
    expect(parsed.lines[0]!.fromLineId).toBeNull();
    expect([parsed.add, parsed.attachStatus]).toEqual([[], []]);
  });

  it("refuses a batch with no entry, and a status for an entry it does not attach", () => {
    expect(codeOf(body({ attach: [] }))).toBe("cook_entries_required");
    expect(codeOf(body({ attachStatus: [{ id: randomUUID(), status: "eaten" }] }))).toBe("cook_entry_invalid");
  });

  it("refuses two lines from one recipe line, an entry attached and added at once, and a yield of 1.5", () => {
    const from = randomUUID();
    const twice = [1, 2].map(() => ({ id: randomUUID(), ...counted, fromLineId: from }));
    expect(codeOf(body({ lines: twice }))).toBe("invalid_request");
    const id = randomUUID();
    expect(codeOf(body({ attach: [id], add: [{ id, date: "2026-11-21", status: "planned", servings: 1 }] }))).toBe(
      "invalid_request",
    );
    expect(codeOf(body({ servings: 1.5 }))).toBe("recipe_servings_invalid");
  });
});

// The whole batch an edit sends: its day, its servings and its lines, with
// the same line rules as a batch logged.
describe("CookEditBodySchema", () => {
  const counted = { counted: true, foodId: randomUUID(), amount: { grams: 100 } };
  const lineOf = (over: object = {}) => ({ id: randomUUID(), ...counted, fromLineId: randomUUID(), ...over });
  const body = (over: object = {}) => ({ date: "2026-11-21", servings: 2, lines: [lineOf()], ...over });
  const codeOf = (input: unknown) => {
    const parsed = CookEditBodySchema.safeParse(input);
    return parsed.success ? null : parsed.error.issues[0]!.message;
  };

  it("takes a whole batch, a line's fromLineId defaulting to null", () => {
    const parsed = CookEditBodySchema.parse(body({ lines: [{ id: randomUUID(), ...counted }] }));
    expect(parsed.lines[0]!.fromLineId).toBeNull();
    expect(parsed).not.toHaveProperty("attach");
  });

  it.each([
    ["no lines", { lines: [] }, "recipe_lines_required"],
    ["61 lines", { lines: Array.from({ length: 61 }, () => lineOf()) }, "recipe_lines_too_many"],
    ["servings 0", { servings: 0 }, "recipe_servings_invalid"],
    ["servings 101", { servings: 101 }, "recipe_servings_invalid"],
    ["a day that is not a date", { date: "2026-02-30" }, "invalid_date"],
  ])("refuses %s", (_, part, code) => {
    expect(codeOf(body(part))).toBe(code);
  });

  it("refuses a repeated line id, in any case, and two lines from one recipe line", () => {
    const id = randomUUID();
    expect(codeOf(body({ lines: [lineOf({ id }), lineOf({ id: id.toUpperCase() })] }))).toBe("invalid_request");
    const from = randomUUID();
    expect(codeOf(body({ lines: [lineOf({ fromLineId: from }), lineOf({ fromLineId: from })] }))).toBe(
      "invalid_request",
    );
  });

  it("takes 60 lines, servings 1 and 100", () => {
    expect(codeOf(body({ lines: Array.from({ length: 60 }, () => lineOf()) }))).toBeNull();
    expect(codeOf(body({ servings: 1 }))).toBeNull();
    expect(codeOf(body({ servings: 100 }))).toBeNull();
  });
});

describe("CookEditLineDraftSchema", () => {
  const counted = { counted: true, foodId: randomUUID(), amount: { grams: 100 } };

  it("takes a line with its id and one without", () => {
    expect(CookEditLineDraftSchema.parse({ id: randomUUID(), ...counted }).id).toBeDefined();
    expect(CookEditLineDraftSchema.parse({ counted: false, name: "Salt" })).not.toHaveProperty("id");
  });

  it("tells a fromLineId left out from one sent as null", () => {
    expect(CookEditLineDraftSchema.parse({ id: randomUUID(), ...counted })).not.toHaveProperty("fromLineId");
    expect(CookEditLineDraftSchema.parse({ ...counted, fromLineId: null }).fromLineId).toBeNull();
  });

  it("refuses a field a line does not have", () => {
    expect(CookEditLineDraftSchema.safeParse({ ...counted, grams: 100 }).success).toBe(false);
  });
});

describe("CookEditResultSchema", () => {
  it("takes changed and unchanged, and no other outcome", () => {
    const outcome = CookEditResultSchema.shape.outcome;
    expect(outcome.options).toEqual(["changed", "unchanged"]);
    expect(outcome.safeParse("created").success).toBe(false);
  });
});

describe("AssistantEntryLineSchema, a recipe's servings", () => {
  const entry = { name: "Shakshuka", date: "2026-11-21", status: "eaten", kind: "recipe", figures: {} };
  const figures = { energyKcal: 365, proteinG: 21.8, carbsG: 9.9, fatG: 25.7 };

  it("reads a row recorded before cooks, with no asMade, and one from a logged batch", () => {
    const old = AssistantEntryLineSchema.parse({ ...entry, figures, amount: { servings: 1 } });
    expect(old.amount).toEqual({ servings: 1 });
    const made = AssistantEntryLineSchema.parse({ ...entry, figures, amount: { servings: 1, asMade: true } });
    expect(made.amount).toEqual({ servings: 1, asMade: true });
  });
});
