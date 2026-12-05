import { describe, expect, it } from "@jest/globals";
import {
  foodGapItem,
  mealGapItem,
  rankCandidates,
  recipeGapItem,
  SuggestionListSchema,
  type DayReading,
  type GapItem,
  type ItemUse,
  type RankInput,
  type Suggestion,
} from "../index.js";
import {
  BAR_PORTION,
  EGG_PORTION,
  fig,
  food,
  idOf,
  LIBRARY,
  LIBRARY_TARGETS,
  meal,
  recipe,
} from "./fixtures/gapLibrary.js";

// The gap's rule on the worked example of the design: targets of 1900 to
// 2200 kcal and a 150 g floor, and a planned 1030 kcal and 72 g. The day
// lacks 78 g of protein and 870 kcal to the lower bound, with 1170 kcal of
// room to the upper bound. Every expected order below is worked out by hand
// from the rule as the feature doc states it.

const DATE = "2026-12-03";
const reading = (energyKcal: number, proteinG: number, includesEstimate = false): DayReading => ({
  figures: fig(energyKcal, proteinG),
  energy: null,
  protein: null,
  includesEstimate,
});
const WORKED = reading(1030, 72);

/** A recipe item at one serving of `kcal` and `protein`, named `name`, with id `n`. */
const item = (n: number, name: string, kcal: number, protein: number): GapItem =>
  recipeGapItem(recipe(n, name, fig(kcal, protein)))!;

const rank = (input: Partial<RankInput> & { candidates: readonly GapItem[] }) =>
  rankCandidates({
    date: DATE,
    planned: WORKED,
    targets: LIBRARY_TARGETS,
    uses: [],
    includeOver: false,
    limit: 50,
    ...input,
  });

const nameOf = (s: Suggestion): string =>
  s.kind === "recipe" ? s.recipe.name : s.kind === "saved_meal" ? s.meal.name : s.food.name;
const names = (input: Partial<RankInput> & { candidates: readonly GapItem[] }) => rank(input).suggestions.map(nameOf);

/** `n` items in a fixed shuffle: reversed, then every other one first. */
const shuffled = <T>(list: readonly T[]): T[] => {
  const reversed = [...list].reverse();
  return [...reversed.filter((_, i) => i % 2 === 0), ...reversed.filter((_, i) => i % 2 === 1)];
};

const use = (kind: ItemUse["kind"], id: string, date: string): ItemUse => ({ kind, id, date });

describe("rankCandidates: the bands", () => {
  it("puts a 690 kcal, 45 g item in band 2 for protein and band 3 for calories", () => {
    // Names in reverse of the rule's order, so only the rule can give this order.
    const candidates = [
      item(1, "A band 1", 400, 38.9), // 38.9 of 78 g: 1.99 quarters, band 1
      item(2, "B band 2, calorie band 0", 200, 39), // 39 of 78 g: exactly 2 quarters
      item(3, "C salmon pasta", 690, 45), // band 2, and 690 of 870 kcal: 3.17 quarters, calorie band 3
      item(4, "D band 2, calorie band 2", 600, 45), // band 2, and 600 of 870 kcal: 2.76 quarters, calorie band 2
      item(5, "E band 3", 300, 58.5), // 58.5 of 78 g: exactly 3 quarters
    ];
    expect(names({ candidates })).toEqual([
      "E band 3",
      "C salmon pasta",
      "D band 2, calorie band 2",
      "B band 2, calorie band 0",
      "A band 1",
    ]);
  });

  it("puts each item on the right side of every band edge", () => {
    const edges = [
      item(1, "a", 100, 19.4), // 0.99 quarters
      item(2, "b", 100, 19.5), // exactly 1
      item(3, "c", 100, 58.4), // 2.99
      item(4, "d", 100, 58.5), // exactly 3
      item(5, "e", 100, 77.9), // 3.99
      item(6, "f", 100, 78), // exactly 4: meets the need
      item(7, "g", 100, 120), // past the need is still 4
    ];
    // f and g tie on every step down to the name.
    expect(names({ candidates: shuffled(edges) })).toEqual(["f", "g", "d", "e", "c", "b", "a"]);
  });

  it("ranks by the calories to the lower bound once the protein floor is met", () => {
    const met = reading(1300, 150); // 600 kcal to the lower bound, 900 to the upper
    const candidates = [
      item(1, "a lots of protein", 140, 60), // 140 of 600: band 0
      item(2, "b half the calories", 300, 5), // exactly 2 quarters
      item(3, "c all of them", 600, 0), // band 4
      item(4, "d past the bound", 901, 50),
    ];
    // c was used yesterday, so only its band can put it first.
    const uses = [use("recipe", idOf(3), "2026-12-02")];
    const { suggestions, overCount } = rank({ planned: met, candidates, uses });
    expect(suggestions.map(nameOf)).toEqual(["c all of them", "b half the calories", "a lots of protein"]);
    expect(overCount).toBe(1);
  });

  it("ranks by protein while the floor is open, even with the calories already within the range", () => {
    const within = reading(2000, 100); // 50 g to the floor, 200 kcal of room
    const candidates = [
      item(1, "a no protein", 150, 0), // band 0 for protein, though it covers the most calories
      item(2, "b all the protein", 190, 50), // band 4
      item(3, "c past the bound", 201, 50),
    ];
    const { suggestions, overCount } = rank({ planned: within, candidates });
    expect(suggestions.map(nameOf)).toEqual(["b all the protein", "a no protein"]);
    expect(overCount).toBe(1);
  });
});

describe("rankCandidates: the upper bound", () => {
  const candidates = [
    item(1, "a fits", 600, 40),
    item(2, "b exactly at the bound", 1170, 10), // 1030 + 1170 = 2200
    item(3, "c 1 past, most protein", 1171, 90), // an entry's kcal is whole, so 1 kcal is the least past
    item(4, "d 1 past", 1171, 60),
    item(5, "e far past", 1500, 70),
    item(6, "f 1 past too", 1171, 20),
  ];

  it("never lists an item past the upper bound without includeOver", () => {
    const { suggestions, overCount } = rank({ candidates });
    expect(suggestions.map(nameOf)).toEqual(["a fits", "b exactly at the bound"]);
    expect(suggestions.every((s) => s.fits)).toBe(true);
    expect(overCount).toBe(4);
  });

  it("lists them after every fitting item with includeOver, the least past first, then by the rule", () => {
    const { suggestions, overCount } = rank({ candidates: shuffled(candidates), includeOver: true });
    expect(suggestions.map(nameOf)).toEqual([
      "a fits",
      "b exactly at the bound",
      "c 1 past, most protein",
      // c, d and f are as far past: c covers the most protein, then d.
      "d 1 past",
      "f 1 past too",
      "e far past",
    ]);
    expect(suggestions.map((s) => s.fits)).toEqual([true, true, false, false, false, false]);
    expect(overCount).toBe(4);
  });

  it("caps the fitting rows and the rows past the bound separately", () => {
    const { suggestions, overCount } = rank({ candidates, includeOver: true, limit: 1 });
    expect(suggestions.map(nameOf)).toEqual(["a fits", "c 1 past, most protein"]);
    expect(overCount).toBe(4);
  });

  it("lists nothing as fitting on a day already past the upper bound", () => {
    const past = reading(2250, 120);
    expect(rank({ planned: past, candidates }).suggestions).toEqual([]);
    // Every item is past the bound now, the least past first: a by 650 kcal, e by 1550.
    const all = rank({ planned: past, candidates, includeOver: true });
    expect(all.overCount).toBe(candidates.length);
    expect(all.suggestions.map(nameOf)).toEqual([
      "a fits",
      "b exactly at the bound",
      "c 1 past, most protein",
      "d 1 past",
      "f 1 past too",
      "e far past",
    ]);
    expect(all.suggestions.some((s) => s.fits)).toBe(false);
  });
});

describe("rankCandidates: recency", () => {
  // Five items alike in every step but the uses, so recency alone orders them.
  const alike = (n: number, name: string) => item(n, name, 500, 30);
  const candidates = [
    alike(1, "a on the day"),
    alike(2, "b planned tomorrow"),
    alike(3, "c eaten 3 days ago"),
    alike(4, "d never used"),
    alike(5, "e used 57 days ago"),
    alike(6, "f used 56 days after"),
  ];
  const uses = [
    use("recipe", idOf(1), DATE),
    use("recipe", idOf(1), "2026-11-20"),
    use("recipe", idOf(2), "2026-12-04"),
    use("recipe", idOf(2), "2026-10-01"),
    use("recipe", idOf(3), "2026-11-30"),
    use("recipe", idOf(5), "2026-10-07"),
    use("recipe", idOf(6), "2027-01-28"),
  ];

  it("puts the never used first, then the furthest use either side, and an item on the day last", () => {
    // e's only use is past the 56 days, so it reads as never used and ties with d down to the name.
    expect(names({ candidates: shuffled(candidates), uses })).toEqual([
      "d never used",
      "e used 57 days ago",
      "f used 56 days after",
      "c eaten 3 days ago",
      "b planned tomorrow",
      "a on the day",
    ]);
  });

  it("answers the nearest use within the window, the earlier of two as near", () => {
    const nearest = Object.fromEntries(rank({ candidates, uses }).suggestions.map((s) => [nameOf(s), s.nearestUse]));
    expect(nearest).toEqual({
      "a on the day": DATE,
      "b planned tomorrow": "2026-12-04",
      "c eaten 3 days ago": "2026-11-30",
      "d never used": null,
      "e used 57 days ago": null,
      "f used 56 days after": "2027-01-28",
    });
    const tie = rank({
      candidates: [alike(1, "a")],
      uses: [use("recipe", idOf(1), "2026-12-05"), use("recipe", idOf(1), "2026-12-01")],
    });
    expect(tie.suggestions[0].nearestUse).toBe("2026-12-01");
  });

  it("only counts a use of the same kind and id", () => {
    const other = [use("saved_meal", idOf(1), DATE), use("food", idOf(1), DATE)];
    expect(rank({ candidates: [alike(1, "a")], uses: other }).suggestions[0].nearestUse).toBeNull();
  });

  it("orders within a band by recency before calories", () => {
    const sameBand = [
      item(1, "a more calories, used yesterday", 800, 30),
      item(2, "b fewer calories, never used", 100, 30),
    ];
    expect(names({ candidates: sameBand, uses: [use("recipe", idOf(1), "2026-12-02")] })).toEqual([
      "b fewer calories, never used",
      "a more calories, used yesterday",
    ]);
  });

  it("puts the higher calorie band first among items as recent", () => {
    const sameBand = [item(1, "a calorie band 0", 100, 30), item(2, "b calorie band 3", 700, 30)];
    expect(names({ candidates: sameBand })).toEqual(["b calorie band 3", "a calorie band 0"]);
  });
});

describe("rankCandidates: what it reads and what it answers", () => {
  it("answers the planned reading with the item added, placed against the targets", () => {
    const [first] = rank({ candidates: [item(1, "a", 690, 45.25)] }).suggestions;
    expect(first.after).toEqual({
      // 45.25 g rounds once to 45.3, as an entry stores it.
      figures: fig(1720, 117.3),
      energy: { position: "below", distance: 180 },
      protein: { position: "below", distance: 32.7 },
      includesEstimate: false,
    });
    expect(first.figures).toEqual(fig(690, 45.3));
  });

  it("reads only the planned reading: a day of an estimate gives the same order as any day of those figures", () => {
    const plain = rank({ candidates: LIBRARY }).suggestions;
    const withEstimate = rank({ candidates: LIBRARY, planned: reading(1030, 72, true) }).suggestions;
    expect(withEstimate.map(nameOf)).toEqual(plain.map(nameOf));
    expect(withEstimate.map((s) => s.after.figures)).toEqual(plain.map((s) => s.after.figures));
    expect(withEstimate.every((s) => s.after.includesEstimate)).toBe(true);
    // A use of a food that is not in the library changes nothing either.
    const notFavourite = use("food", idOf(999), DATE);
    expect(rank({ candidates: LIBRARY, uses: [notFavourite] }).suggestions).toEqual(plain);
  });

  it("leaves out an item of 0 kcal and 0 g protein, and every excluded item", () => {
    const candidates = [item(1, "a water", 0, 0), item(2, "b little", 5, 0), item(3, "c", 300, 20)];
    expect(names({ candidates })).toEqual(["c", "b little"]);
    expect(names({ candidates, exclude: [{ kind: "recipe", id: idOf(3) }] })).toEqual(["b little"]);
    // An exclusion names a kind as well as an id.
    expect(names({ candidates, exclude: [{ kind: "saved_meal", id: idOf(3) }] })).toEqual(["c", "b little"]);
  });

  it("breaks a tie on every step by name, then by id", () => {
    const twins = [item(3, "Same", 400, 30), item(1, "Same", 400, 30), item(2, "Same", 400, 30)];
    expect(rank({ candidates: twins }).suggestions.map((s) => (s.kind === "recipe" ? s.recipe.id : ""))).toEqual([
      idOf(1),
      idOf(2),
      idOf(3),
    ]);
  });

  it("gives the same answer for the library in any order", () => {
    const once = rank({ candidates: LIBRARY, includeOver: true });
    expect(rank({ candidates: shuffled(LIBRARY), includeOver: true })).toEqual(once);
    expect(rank({ candidates: [...LIBRARY].reverse(), includeOver: true })).toEqual(once);
  });

  it("answers a list the API schema reads", () => {
    const { suggestions, overCount } = rank({ candidates: LIBRARY, includeOver: true });
    expect(() => SuggestionListSchema.parse({ date: DATE, gap: null, suggestions, overCount })).not.toThrow();
  });

  it("orders the fixture library on the worked example (a fixture assertion)", () => {
    expect(names({ candidates: LIBRARY })).toEqual([
      "Burrito plate",
      "Salmon pasta",
      "Beef stew",
      "Chicken bowl",
      "Chicken curry",
      "Turkey chili",
      "Protein salad",
      "Poke bowl",
      "Salmon soup",
      "Tofu stir fry",
      "Lentil soup",
      "Overnight oats",
      "Shakshuka",
      "Chicken fillet",
      "Cottage cheese",
      "Rahka",
      "Egg",
      "Protein bar",
    ]);
  });
});

describe("the candidates at their last amounts", () => {
  it("weighs a food's last portion count at the portion's grams now", () => {
    const egg = food(1, "Egg", fig(140, 12.5), {
      grams: 100, // two eggs of 50 g when they were eaten
      portion: { id: EGG_PORTION.id, unit: "KPL_M", name: null, count: 2 },
    });
    const now = foodGapItem(egg, { ...EGG_PORTION, grams: 57.5 });
    expect(now).toMatchObject({
      amount: { grams: 115, portion: { id: EGG_PORTION.id, unit: "KPL_M", name: null, count: 2 } },
      add: { kind: "food", foodId: idOf(1), amount: { portionId: EGG_PORTION.id, count: 2 } },
      figures: fig(161, 14.4), // 140 x 1.15 and 12.5 x 1.15 = 14.375, rounded once
    });
  });

  it("takes the grams when the portion is gone", () => {
    const bar = food(2, "Protein bar", fig(380, 33), {
      grams: 55,
      portion: { id: null, unit: null, name: "bar", count: 1 },
    });
    expect(foodGapItem(bar, null)).toMatchObject({
      amount: { grams: 55, portion: null },
      add: { amount: { grams: 55 } },
    });
    // A portion that is not the one last eaten is not used either.
    const stale = food(3, "Protein bar", fig(380, 33), {
      grams: 55,
      portion: { id: BAR_PORTION.id, unit: null, name: "bar", count: 1 },
    });
    expect(foodGapItem(stale, EGG_PORTION)).toMatchObject({ amount: { grams: 55, portion: null } });
  });

  it("leaves out a food never eaten, and a count that weighs more than an entry holds", () => {
    expect(foodGapItem(food(4, "Rahka", fig(59, 10), null), null)).toBeNull();
    const heavy = food(5, "Sack", fig(100, 1), {
      grams: 4000,
      portion: { id: BAR_PORTION.id, unit: null, name: "sack", count: 2 },
    });
    expect(foodGapItem(heavy, { ...BAR_PORTION, grams: 2500.1 })).toBeNull();
    expect(foodGapItem(heavy, { ...BAR_PORTION, grams: 2500 })).toMatchObject({ amount: { grams: 5000 } });
  });

  it("gives a saved meal and a recipe their last count, or one when never eaten", () => {
    const lunch = meal(6, "Lunch", fig(640, 48));
    expect(mealGapItem({ ...lunch, lastCount: 1.5 })).toMatchObject({
      add: { kind: "saved_meal", savedMealId: idOf(6), count: 1.5 },
      figures: fig(960, 72),
    });
    expect(mealGapItem({ ...lunch, lastCount: null }).add).toMatchObject({ count: 1 });
    const curry = recipe(7, "Curry", fig(620, 48), { basis: fig(620.25, 48.125), lastServings: 2 });
    expect(recipeGapItem(curry)).toMatchObject({
      add: { kind: "recipe", recipeId: idOf(7), servings: 2 },
      figures: fig(1241, 96.3), // from the basis an entry stores, rounded once
    });
    expect(recipeGapItem({ ...curry, lastServings: null })?.add).toMatchObject({ servings: 1 });
  });

  it("leaves out a recipe whose serving is past what an entry holds", () => {
    const at = (basis: ReturnType<typeof fig>) => recipeGapItem(recipe(8, "Pot", fig(1, 1), { basis }));
    expect(at(fig(10000, 1000, 1000, 1000))).not.toBeNull();
    expect(at(fig(10000.1, 10))).toBeNull();
    expect(at(fig(100, 1000.1))).toBeNull();
    expect(at(fig(100, 10, 1000.1))).toBeNull();
    expect(at(fig(100, 10, 10, 1000.1))).toBeNull();
  });
});
