import { describe, expect, it } from "@jest/globals";
import type { GroceryList, GroceryMarkRow } from "../index.js";
import {
  batchRow,
  build,
  grams,
  idOf,
  inAisle,
  key,
  lineOf,
  mark,
  named,
  reads,
  recipe,
  words,
} from "./support/groceryInput.js";

// Ticks and removals against a plan that moves on: the design's c.7 cases,
// each named by its number. One principle decides every one of them: when
// the app cannot know whether what was bought is still there, it asks again.

const chili = (planned: Record<number, number>, g = 300) => recipe("Chili con carne", 4, planned, [grams("onion", g)]);
const lohikeitto = (g: number, planned: Record<number, number> = { 11: 4 }) =>
  recipe("Lohikeitto", 4, planned, [grams("onion", g)]);
/** The onion line of `list`, marked as the device would send it. */
const onionMark = (list: GroceryList, state: "ticked" | "removed" = "ticked"): GroceryMarkRow =>
  mark(list, lineOf(list, key("onion")), state);

describe("a tick against one recipe (c.7, cases 5 and 9)", () => {
  const before = build({ recipes: [chili({ 7: 4 })] });
  const ticked = onionMark(before);

  it("case 5: ticked at Chili 300 g, Lohikeitto adds 150 g: not ticked, 150 g more · 450 g in all", () => {
    const line = lineOf(build({ recipes: [chili({ 7: 4 }), lohikeitto(150)], marks: [ticked] }), key("onion"));
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("150 g more · 450 g in all");
    expect(reads(line)).not.toContain("450 g more");
    expect(line.more).toEqual({ amounts: [{ unit: "g", steps: 1500 }] });
  });

  it("Lohikeitto goes again: ticked, and the amount reads plain", () => {
    const line = lineOf(build({ recipes: [chili({ 7: 4 })], marks: [ticked] }), key("onion"));
    expect(line).toMatchObject({ ticked: true, more: null });
    expect(reads(line)).toBe("300 g");
  });

  it("case 9: Chili falls to 200 g: still ticked", () => {
    const line = lineOf(build({ recipes: [chili({ 7: 4 }, 200)], marks: [ticked] }), key("onion"));
    expect(line).toMatchObject({ ticked: true, more: null });
    expect(reads(line)).toBe("200 g");
  });

  it("a serving moved from Tuesday to Thursday inside the days seen: still ticked, never 300 g more", () => {
    const tue = build({ recipes: [chili({ 8: 4 })] });
    const line = lineOf(build({ recipes: [chili({ 10: 4 })], marks: [onionMark(tue)] }), key("onion"));
    expect(line).toMatchObject({ ticked: true, more: null });
  });
});

describe("eat, then fill (c.7, case 6)", () => {
  it("ticked at Chili 600 g, Chili falls to 300 g, Sipulikeitto adds 150 g: not ticked, 150 g more · 450 g in all", () => {
    const two = build({ recipes: [chili({ 7: 2, 8: 2, 9: 2, 10: 2 })] });
    expect(reads(lineOf(two, key("onion")))).toBe("600 g");
    const ticked = onionMark(two);
    const line = lineOf(
      build({
        recipes: [chili({ 9: 2, 10: 2 }), recipe("Sipulikeitto", 4, { 10: 4 }, [grams("onion", 150)])],
        marks: [ticked],
      }),
      key("onion"),
    );
    // The totals rule would keep the tick here: 450 g is under the 600 g seen.
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("150 g more · 450 g in all");
  });
});

describe("what a tick saw, as it arrives", () => {
  it("a seen recipe id in upper case still counts that recipe as seen", () => {
    const before = build({ recipes: [chili({ 7: 4 })] });
    const ticked = onionMark(before);
    const upper = {
      ...ticked,
      seen: {
        ...ticked.seen!,
        recipes: ticked.seen!.recipes.map((r) => ({ ...r, recipeId: r.recipeId.toUpperCase() })),
      },
    };
    expect(upper.seen.recipes[0].recipeId).not.toBe(ticked.seen!.recipes[0].recipeId);
    expect(lineOf(build({ recipes: [chili({ 7: 4 })], marks: [upper] }), key("onion"))).toMatchObject({
      ticked: true,
      more: null,
    });
  });
});

describe("a known gap: eaten, then planned again inside the days seen", () => {
  it("ticked with Chili on Mon 7; Monday eaten, Chili planned again on Thu 10: the tick still holds (known gap)", () => {
    // A known miss, kept as the design has it. Without history per entry,
    // a serving eaten and the recipe planned again inside the days seen looks
    // the same as a serving moved within them, so nothing more is asked
    // though what was bought is eaten. See "A tick misses a serving eaten
    // and planned again" in TODO.md, under "Needs a decision from Artur".
    const ticked = onionMark(build({ recipes: [chili({ 7: 4 })] }));
    const line = lineOf(build({ recipes: [chili({ 10: 4 })], marks: [ticked] }), key("onion"));
    expect(line).toMatchObject({ ticked: true, more: null });
  });
});

describe("days moved from one week to the next (c.7, cases 7 and 24)", () => {
  it("case 7: ticked over 7 to 13 at Chili and Keitto 300 g each, moved to 11 to 17 with Chili again on 14 to 16: 300 g more · 600 g in all", () => {
    const keitto = (planned: Record<number, number>) => recipe("Keitto", 4, planned, [grams("onion", 300)]);
    const week = build({ recipes: [chili({ 7: 1, 8: 1, 9: 1 }), keitto({ 11: 1, 12: 1, 13: 1 })] });
    const ticked = onionMark(week);
    const line = lineOf(
      build({
        days: [11, 17],
        recipes: [chili({ 14: 1, 15: 1, 16: 1 }), keitto({ 11: 1, 12: 1, 13: 1 })],
        marks: [ticked],
      }),
      key("onion"),
    );
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("300 g more · 600 g in all");
  });

  it("case 24: Chili's Friday 12 serving moved to Monday 15, outside the days seen: 300 g more · 300 g in all, and back on Friday: ticked", () => {
    // A known false lapse, kept on purpose. Telling a moved serving from a
    // new one needs history the design does not keep, and the rule errs
    // toward buying more.
    const ticked = onionMark(build({ recipes: [chili({ 12: 4 })] }));
    const moved = lineOf(build({ days: [11, 17], recipes: [chili({ 15: 4 })], marks: [ticked] }), key("onion"));
    expect(moved.ticked).toBe(false);
    expect(reads(moved)).toBe("300 g more · 300 g in all");
    const back = lineOf(build({ days: [11, 17], recipes: [chili({ 12: 4 })], marks: [ticked] }), key("onion"));
    expect(back).toMatchObject({ ticked: true, more: null });
  });
});

describe("whole units and their surplus (c.7, cases 10, 11 and 23)", () => {
  const tomato = (name: string, cans: number) => recipe(name, 4, { 7: 4 }, [words("tomato", cans * 400, cans, "can")]);
  const before = build({ recipes: [tomato("Chili con carne", 0.5)] });
  const ticked = mark(before, lineOf(before, key("tomato")));

  it("the list says 1 can for a 0.5 can", () => {
    expect(reads(lineOf(before, key("tomato")))).toBe("1 can · 200 g in all");
  });

  it("case 10: a recipe new to the line adds 0.3 can: not ticked, 1 can more · 1 can in all, never still ticked", () => {
    const line = lineOf(
      build({ recipes: [tomato("Chili con carne", 0.5), tomato("Pasta", 0.3)], marks: [ticked] }),
      key("tomato"),
    );
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("1 can more · 1 can in all");
  });

  it("case 11: it adds 0.8 can instead: 1 can more · 2 cans in all", () => {
    const line = lineOf(
      build({ recipes: [tomato("Chili con carne", 0.5), tomato("Pasta", 0.8)], marks: [ticked] }),
      key("tomato"),
    );
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("1 can more · 2 cans in all");
  });

  it("case 23: the same recipe grows to 0.8 can: still ticked, the can bought covers it", () => {
    const line = lineOf(build({ recipes: [tomato("Chili con carne", 0.8)], marks: [ticked] }), key("tomato"));
    expect(line).toMatchObject({ ticked: true, more: null });
  });
});

describe("the surplus and servings outside the days seen (c.7, case 25)", () => {
  const chiliCans = (planned: Record<number, number>) =>
    recipe("Chili con carne", 4, planned, [words("tomato", 200, 0.5, "can")]);
  const before = build({ recipes: [chiliCans({ 12: 4 })] });
  const ticked = mark(before, lineOf(before, key("tomato")));

  it("case 25: ticked over 7 to 13 at 0.5 can on Friday 12, moved to 11 to 17 with Chili again on Monday 15: not ticked, 1 can more", () => {
    // The surplus of the can bought is the opened half can, which the app
    // cannot know is still there. It covers growth inside the days seen,
    // never servings outside them.
    expect(reads(lineOf(before, key("tomato")))).toBe("1 can · 200 g in all");
    const line = lineOf(
      build({ days: [11, 17], recipes: [chiliCans({ 12: 4, 15: 4 })], marks: [ticked] }),
      key("tomato"),
    );
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("1 can more · 1 can in all");
  });

  it("a can-unit serving moved from Friday 12 to Monday 15 lapses too: 1 can more", () => {
    // A known false lapse, the same as case 24's, kept on purpose. A moved
    // serving reads as a new one outside the days seen, and the rule errs
    // toward buying more.
    const line = lineOf(build({ days: [11, 17], recipes: [chiliCans({ 15: 4 })], marks: [ticked] }), key("tomato"));
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("1 can more · 1 can in all");
  });
});

describe("a removal (c.7, case 12)", () => {
  const before = build({ recipes: [chili({ 7: 4 })] });
  const removed = onionMark(before, "removed");

  it("stays out of every aisle and out of leftOff while the plan asks no more", () => {
    const list = build({ recipes: [chili({ 7: 4 })], marks: [removed] });
    expect(inAisle(list, key("onion"))).toBeUndefined();
    expect(list.leftOff).toEqual([]);
  });

  it("case 12: Lohikeitto adds 1 kg: back in Fruit and vegetables, not ticked, 1 kg more · 1.3 kg in all", () => {
    const line = lineOf(build({ recipes: [chili({ 7: 4 }), lohikeitto(1000)], marks: [removed] }), key("onion"));
    expect(line).toMatchObject({ aisle: "produce", ticked: false });
    expect(reads(line)).toBe("1 kg more · 1.3 kg in all");
  });

  it("a line left off stays in leftOff even when it was removed", () => {
    const list = build({
      recipes: [chili({ 7: 4 })],
      marks: [removed],
      choices: [{ key: key("onion"), choice: "off" }],
    });
    expect(list.leftOff.map((l) => l.key)).toEqual([key("onion")]);
  });
});

describe("a batch raised after a tick (c.7, case 21)", () => {
  it("ticked at 1 batch, Chili set to 2: not ticked, 300 g more · 600 g in all", () => {
    const ticked = onionMark(build({ recipes: [chili({ 7: 4 })] }));
    const line = lineOf(
      build({ recipes: [chili({ 7: 4 })], batches: [batchRow("Chili con carne", 2, 4, [7, 13])], marks: [ticked] }),
      key("onion"),
    );
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("300 g more · 600 g in all");
  });
});

describe("lines with and without amounts", () => {
  it("a line with no amounts stays ticked whatever recipe joins it", () => {
    const before = build({ recipes: [recipe("Chili con carne", 4, { 7: 4 }, [named("Salt")])] });
    const ticked = mark(before, lineOf(before, "n:salt"));
    const line = lineOf(
      build({
        recipes: [
          recipe("Chili con carne", 4, { 7: 4 }, [named("Salt")]),
          recipe("Lohikeitto", 4, { 8: 4 }, [named("salt")]),
        ],
        marks: [ticked],
      }),
      "n:salt",
    );
    expect(line).toMatchObject({ ticked: true, more: null });
  });

  it("a line with amounts lapses whenever a recipe new to it adds any amount", () => {
    const before = build({ recipes: [recipe("Salaatti", 4, { 7: 4 }, [grams("oil", 15)])] });
    const ticked = mark(before, lineOf(before, key("oil")));
    const line = lineOf(
      build({
        recipes: [
          recipe("Salaatti", 4, { 7: 4 }, [grams("oil", 15)]),
          recipe("Kastike", 4, { 8: 4 }, [grams("oil", 0.1)]),
        ],
        marks: [ticked],
      }),
      key("oil"),
    );
    expect(line.ticked).toBe(false);
    expect(reads(line)).toBe("0.1 g more · 15.1 g in all");
  });
});

describe("dormant marks and items", () => {
  it("a tick on a line the plan does not hold shows nothing, and judges the line by its seen when it returns", () => {
    const before = build({ recipes: [chili({ 7: 4 })] });
    const ticked = onionMark(before);
    const gone = build({ recipes: [], marks: [ticked] });
    expect(inAisle(gone, key("onion"))).toBeUndefined();
    expect(lineOf(build({ recipes: [chili({ 7: 4 })], marks: [ticked] }), key("onion")).ticked).toBe(true);
    expect(lineOf(build({ recipes: [chili({ 7: 4 }, 600)], marks: [ticked] }), key("onion")).ticked).toBe(false);
  });

  // Removing an item deletes the item, so an item's mark is only ever a tick.
  it("an item ticks by its mark, whatever the plan does", () => {
    const id = idOf("item:paper");
    const item = { id, name: "Talouspaperi", amount: null, aisle: "other" as const };
    const at = (state: "ticked"): GroceryMarkRow => ({
      key: `h:${id}`,
      state,
      seen: { from: "2026-12-07", to: "2026-12-13", recipes: [] },
      ownName: null,
      ownAmount: null,
    });
    expect(lineOf(build({ items: [item], marks: [at("ticked")], recipes: [chili({ 7: 4 })] }), `h:${id}`).ticked).toBe(
      true,
    );
    expect(lineOf(build({ items: [item], marks: [at("ticked")], recipes: [] }), `h:${id}`).ticked).toBe(true);
    expect(lineOf(build({ items: [item] }), `h:${id}`).ticked).toBe(false);
  });

  it("a mark's own name and amount show on the line, and the plan's need stays beside them", () => {
    const before = build({ recipes: [chili({ 7: 4 })] });
    const own = {
      ...onionMark(before),
      state: null,
      seen: null,
      ownName: "Punasipuli",
      ownAmount: "2 pcs",
    } as unknown as GroceryMarkRow;
    const line = lineOf(build({ recipes: [chili({ 7: 4 })], marks: [own] }), key("onion"));
    expect(line).toMatchObject({ name: "Punasipuli", own: { name: "Punasipuli", amount: "2 pcs" }, ticked: false });
    expect(line.searchWords).toBe("Punasipuli");
    expect(reads(line)).toBe("300 g");
  });
});
