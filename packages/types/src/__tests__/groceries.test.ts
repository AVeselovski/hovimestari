import { describe, expect, it } from "@jest/globals";
import {
  buildGroceryList,
  fineliAisle,
  fineliSearchWords,
  GROCERY_CHOICE_KEY_PATTERN,
  GROCERY_LINE_KEY_PATTERN,
  GroceryBatchesBodySchema,
  GroceryChoiceKeySchema,
  GroceryDaysBodySchema,
  GroceryKeySchema,
  groceryNameKey,
  GroceryRemovalsBodySchema,
  GroceryTicksBodySchema,
  MAX_GROCERY_LINES,
  searchWordsOf,
  storeSearchUrl,
} from "../index.js";
import {
  batchRow,
  build,
  day,
  food,
  grams,
  idOf,
  inAisle,
  key,
  lineOf,
  linesOf,
  LIST_ID,
  mark,
  named,
  portion,
  reads,
  recipe,
  recipeOf,
  TODAY,
  words,
} from "./support/groceryInput.js";

// The owner-facing examples of the grocery list design (section j, slice G1),
// each with the values it must never show. The expected values are the
// design's own numbers. A line is read with `reads`, the design's table of
// how each unit shows, so an example reads as it will on screen.

describe("amounts on a line", () => {
  it("olive oil 15 g and 13.5 g written 1 tbsp reads 15 g + 1 tbsp · 28.5 g in all, never 28.5 g alone", () => {
    const list = build({
      recipes: [recipe("Salaatti", 4, { 7: 4 }, [grams("oil", 15), words("oil", 13.5, 1, "tbsp")])],
    });
    const line = lineOf(list, key("oil"));
    expect(reads(line)).toBe("15 g + 1 tbsp · 28.5 g in all");
    expect(line.need).toEqual({
      amounts: [
        { unit: "g", steps: 150 },
        { unit: "tbsp", steps: 100 },
      ],
      gramsTenths: 285,
    });
    expect(reads(line)).not.toContain("16 g");
    expect(reads(line)).not.toContain("15 g + 13.5 g");
  });

  it("Chili for 4 planned 2 + 2 + 1.5 servings is 2 batches buying 8, and its 300 g of onion reads 600 g", () => {
    const chili = recipe("Chili con carne", 4, { 7: 2, 8: 2, 9: 1.5 }, [grams("onion", 300)]);
    const list = build({ recipes: [chili] });
    expect(recipeOf(list, "Chili con carne")).toMatchObject({ planned: 5.5, planBatches: 2, batches: 2, buys: 8 });
    expect(reads(lineOf(list, key("onion")))).toBe("600 g");
    expect(lineOf(list, key("onion")).need.amounts).toEqual([{ unit: "g", steps: 6000 }]);
  });

  it("garlic 2 cloves in Chili at 2 batches and 3 cloves in Lohikeitto at 1 reads 7 cloves · 35 g in all", () => {
    const list = build({
      recipes: [
        recipe("Chili con carne", 4, { 7: 2, 8: 2, 9: 1.5 }, [words("garlic", 10, 2, "clove")]),
        recipe("Lohikeitto", 4, { 10: 4 }, [words("garlic", 15, 3, "clove")]),
      ],
    });
    expect(reads(lineOf(list, key("garlic")))).toBe("7 cloves · 35 g in all");
  });

  it("crushed tomato 0.5 can and 1 can reads 2 cans · 600 g in all, never 1.5 cans", () => {
    const list = build({
      recipes: [
        recipe("Chili con carne", 4, { 7: 4 }, [words("tomato", 200, 0.5, "can")]),
        recipe("Pasta", 2, { 8: 2 }, [words("tomato", 400, 1, "can")]),
      ],
    });
    const line = lineOf(list, key("tomato"));
    expect(reads(line)).toBe("2 cans · 600 g in all");
    expect(reads(line)).not.toContain("1.5 cans");
    // The sources stay raw, so a tick can tell what each recipe asked.
    expect(line.sources.map((s) => s.amounts)).toEqual([[{ unit: "can", steps: 50 }], [{ unit: "can", steps: 100 }]]);
  });

  it("potato 800 g at 2 batches and 450 g reads 2.05 kg, and 1234.5 g reads 1.23 kg, never 1234.5 g", () => {
    const list = build({
      recipes: [
        recipe("Uunijuurekset", 2, { 7: 3 }, [grams("potato", 800)]),
        recipe("Perunasalaatti", 2, { 8: 2 }, [grams("potato", 450)]),
      ],
    });
    expect(reads(lineOf(list, key("potato")))).toBe("2.05 kg");
    const one = build({ recipes: [recipe("Muusi", 2, { 7: 2 }, [grams("potato", 1234.5)])] });
    expect(reads(lineOf(one, key("potato")))).toBe("1.23 kg");
    expect(lineOf(one, key("potato")).need.amounts).toEqual([{ unit: "g", steps: 12345 }]);
  });

  it("milk 2 dl and 150 ml reads 3.5 dl · 360.5 g in all", () => {
    const list = build({
      recipes: [
        recipe("Pannukakku", 4, { 7: 4 }, [words("milk", 206, 2, "dl")]),
        recipe("Kastike", 4, { 8: 4 }, [words("milk", 154.5, 150, "ml")]),
      ],
    });
    expect(reads(lineOf(list, key("milk")))).toBe("3.5 dl · 360.5 g in all");
  });

  it("Fineli's 2 × Decilitre and a written 150 ml add into 3.5 dl, and 1 × Tablespoon and a written 1 tbsp into 2 tbsp", () => {
    const milk = build({
      recipes: [
        recipe("Pannukakku", 4, { 7: 4 }, [portion("milk", 206, 2, "DL")]),
        recipe("Kastike", 4, { 8: 4 }, [words("milk", 154.5, 150, "ml")]),
      ],
    });
    expect(reads(lineOf(milk, key("milk")))).toBe("3.5 dl · 360.5 g in all");
    expect(lineOf(milk, key("milk")).need.amounts).toHaveLength(1);
    const oil = build({
      recipes: [
        recipe("Salaatti", 4, { 7: 4 }, [portion("oil", 13.5, 1, "RKL")]),
        recipe("Kastike", 4, { 8: 4 }, [words("oil", 13.5, 1, "tbsp")]),
      ],
    });
    expect(reads(lineOf(oil, key("oil")))).toBe("2 tbsp · 27 g in all");
  });

  it("eggs as 4 and 2 × Medium piece read 6 × Medium piece · 360 g in all", () => {
    const list = build({
      recipes: [
        recipe("Munakas", 2, { 7: 2 }, [portion("egg", 240, 4, "KPL_M")]),
        recipe("Leivos", 4, { 8: 4 }, [portion("egg", 120, 2, "KPL_M")]),
      ],
    });
    expect(reads(lineOf(list, key("egg")))).toBe("6 × Medium piece · 360 g in all");
  });

  it("Salt with 1 tsp and salt with no words are one line, Salt, 1 tsp", () => {
    const list = build({
      recipes: [
        recipe("Chili con carne", 4, { 7: 4 }, [named("Salt", 1, "tsp")]),
        recipe("Lohikeitto", 4, { 8: 4 }, [named("salt")]),
      ],
    });
    const salts = linesOf(list).filter((l) => l.kind === "named");
    expect(salts).toHaveLength(1);
    expect(salts[0]).toMatchObject({ key: "n:salt", name: "Salt", aisle: "pantry" });
    expect(reads(salts[0])).toBe("1 tsp");
  });

  it("a written 400 g on a line whose grams say 410 reads 410 g", () => {
    const list = build({ recipes: [recipe("Muusi", 2, { 7: 2 }, [words("potato", 410, 400, "g")])] });
    expect(reads(lineOf(list, key("potato")))).toBe("410 g");
  });
});

describe("whole batches", () => {
  it("a recipe at 0 batches contributes nothing, and a food only it needs leaves the list", () => {
    const list = build({
      recipes: [
        recipe("Chili con carne", 4, { 7: 4 }, [grams("onion", 300), words("tomato", 400, 1, "can")]),
        recipe("Lohikeitto", 4, { 8: 4 }, [grams("onion", 150)]),
      ],
      batches: [batchRow("Chili con carne", 0, 4, [7, 13])],
    });
    expect(recipeOf(list, "Chili con carne")).toMatchObject({ batches: 0, buys: 0, setBefore: null });
    expect(inAisle(list, key("tomato"))).toBeUndefined();
    expect(reads(lineOf(list, key("onion")))).toBe("150 g");
  });

  it("a 1-serving recipe planned twice a day for 14 days asks 28 batches, and the stepper takes 27 and 100 but not 101", () => {
    const planned = Object.fromEntries(Array.from({ length: 14 }, (_, i) => [7 + i, 2]));
    const list = build({ days: [7, 20], recipes: [recipe("Puuro", 1, planned, [grams("milk", 200)])] });
    expect(recipeOf(list, "Puuro").planBatches).toBe(28);
    const body = (batches: number) => ({
      recipeId: idOf("recipe:Puuro"),
      batches,
      seen: { planned: 28, from: day(7), to: day(20) },
    });
    expect(GroceryBatchesBodySchema.safeParse(body(27)).success).toBe(true);
    expect(GroceryBatchesBodySchema.safeParse(body(100)).success).toBe(true);
    expect(GroceryBatchesBodySchema.safeParse(body(101)).success).toBe(false);
  });

  it("a deleted recipe still planned counts", () => {
    const list = build({ recipes: [{ ...recipe("Vanha", 2, { 7: 2 }, [grams("onion", 100)]), deleted: true }] });
    expect(recipeOf(list, "Vanha").recipe.deleted).toBe(true);
    expect(reads(lineOf(list, key("onion")))).toBe("100 g");
  });

  describe("a batch count, then the plan (c.7, cases 1 to 4)", () => {
    const chili = (planned: Record<number, number>) => recipe("Chili con carne", 4, planned, [grams("onion", 300)]);
    const set3 = [batchRow("Chili con carne", 3, 5.5, [7, 13])];

    it("case 1: set to 0 for a frozen pot, then Monday's serving eaten: no chili lines come back", () => {
      const list = build({
        recipes: [chili({ 8: 1, 9: 1, 10: 1 })],
        batches: [batchRow("Chili con carne", 0, 4, [7, 13])],
      });
      expect(recipeOf(list, "Chili con carne")).toMatchObject({ batches: 0, setBefore: null });
      expect(inAisle(list, key("onion"))).toBeUndefined();
    });

    it("case 2: planned 5.5, set to 3, Thursday's 1.5 eaten: still 3, never 1", () => {
      expect(
        recipeOf(build({ recipes: [chili({ 7: 2, 8: 2, 9: 1.5 })], batches: set3 }), "Chili con carne"),
      ).toMatchObject({
        planBatches: 2,
        batches: 3,
        buys: 12,
        setBefore: null,
      });
      const eaten = recipeOf(build({ recipes: [chili({ 7: 2, 8: 2 })], batches: set3 }), "Chili con carne");
      expect(eaten).toMatchObject({ batches: 3, setBefore: null });
    });

    it("case 3: 2.5 more planned inside the days: the plan's 2, setBefore 3, never 3; planned back to 5.5: 3 again", () => {
      const grown = recipeOf(build({ recipes: [chili({ 7: 2, 8: 2, 10: 2.5 })], batches: set3 }), "Chili con carne");
      expect(grown).toMatchObject({ planned: 6.5, planBatches: 2, batches: 2, setBefore: 3 });
      const back = recipeOf(build({ recipes: [chili({ 7: 2, 8: 2, 9: 1.5 })], batches: set3 }), "Chili con carne");
      expect(back).toMatchObject({ batches: 3, setBefore: null });
    });

    it("a lapsed count equal to the plan's own count answers setBefore null, never the same number twice", () => {
      // Set to 2 against 5.5 servings over 7 to 13; the plan grows to 6.5, which also needs 2.
      const list = build({
        recipes: [chili({ 7: 2, 8: 2, 10: 2.5 })],
        batches: [batchRow("Chili con carne", 2, 5.5, [7, 13])],
      });
      expect(recipeOf(list, "Chili con carne")).toMatchObject({ planBatches: 2, batches: 2, setBefore: null });
    });

    it("case 4: set to 0 over 7 to 13, days moved to 11 to 17 with chili planned 14 to 17: the plan's 1, setBefore 0, never 0", () => {
      const moved = recipeOf(
        build({
          days: [11, 17],
          recipes: [chili({ 14: 1, 15: 1, 16: 1, 17: 1 })],
          batches: [batchRow("Chili con carne", 0, 4, [7, 13])],
        }),
        "Chili con carne",
      );
      expect(moved).toMatchObject({ batches: 1, setBefore: 0 });
    });
  });
});

describe("aisles", () => {
  const plan = [
    recipe("Chili con carne", 4, { 7: 4 }, [grams("onion", 300), grams("tahini", 30), named("Öljy"), named("Zeta")]),
    recipe("Lohikeitto", 4, { 8: 4 }, [named("Äyriäiset"), named("Åkerbär"), grams("milk", 200)]),
  ];

  it("a Fineli class gives the aisle, an own food is Other, a name not counted is Pantry, and empty aisles are absent", () => {
    const list = build({ recipes: plan });
    expect(list.aisles.map((a) => a.aisle)).toEqual(["produce", "dairy", "pantry", "other"]);
    expect(lineOf(list, key("onion")).aisle).toBe("produce");
    expect(lineOf(list, key("tahini")).aisle).toBe("other");
  });

  it("a choice beats the class", () => {
    const list = build({ recipes: plan, choices: [{ key: key("onion"), choice: "frozen" }] });
    expect(lineOf(list, key("onion")).aisle).toBe("frozen");
    expect(list.aisles.map((a) => a.aisle)).toEqual(["dairy", "frozen", "pantry", "other"]);
  });

  it("off moves a line to leftOff and out of every aisle", () => {
    const list = build({ recipes: plan, choices: [{ key: key("milk"), choice: "off" }] });
    expect(inAisle(list, key("milk"))).toBeUndefined();
    expect(list.leftOff.map((l) => l.key)).toEqual([key("milk")]);
    expect(list.aisles.map((a) => a.aisle)).not.toContain("dairy");
  });

  it("names sort in Finnish order, with å, ä and ö after z", () => {
    const pantry = build({ recipes: plan }).aisles.find((a) => a.aisle === "pantry")!;
    expect(pantry.lines.map((l) => l.name)).toEqual(["Zeta", "Åkerbär", "Äyriäiset", "Öljy"]);
  });

  it("a food line reads in the person's food-name language, English falling back to Finnish", () => {
    const list = build({ recipes: plan, language: "en" });
    expect(lineOf(list, key("onion")).name).toBe("Onion, yellow");
    expect(lineOf(list, key("tahini")).name).toBe("Tahini Oy:n seesamitahna");
  });

  it("an item keeps its own aisle, name and words", () => {
    const list = build({
      items: [{ id: idOf("item:paper"), name: "Talouspaperi", amount: "2 rolls", aisle: "other" }],
    });
    expect(lineOf(list, `h:${idOf("item:paper")}`)).toMatchObject({
      kind: "item",
      name: "Talouspaperi",
      own: { name: null, amount: "2 rolls" },
      need: { amounts: [], gramsTenths: null },
      aisle: "other",
      ticked: false,
    });
  });
});

describe("fineliAisle", () => {
  it("puts the ten foods Fineli's recipes use most where a shop keeps them, by their measured classes", () => {
    // Release 18's classes of RECIPE_COUNTS_R18.mostUsed, with each food's type and process.
    const top: [string, string, string, string | null, string | null, string][] = [
      ["Ruokasuola, jodioitu", "FOOD", "IND", "SALT", "SPICES", "pantry"],
      ["Vesi, vesijohtovesi", "FOOD", "X", "WATER", "DRWATER", "drinks"],
      ["Ruoanvalmistusrasva, keskiarvo", "DISH", "X", "DISH", "FATPROD", "dairy"],
      ["Jauho, vehnäjauho, puolikarkea", "FOOD", "RAW", "WHEAT", "CERBRKF", "pantry"],
      ["Sipuli, keltasipuli", "FOOD", "RAW", "VEGONI", "VEGFRESH", "produce"],
      ["Kananmuna, kuoreton", "FOOD", "RAW", "EGG", "EGGS", "dairy"],
      ["Sokeri", "FOOD", "IND", "SUGARSYR", "SUGADD", "pantry"],
      ["Maito, kevytmaito, d-vitamiinia 1 ug", "FOOD", "IND", "MILK", "MILKLF", "dairy"],
      ["Ruokaöljy keskiarvo", "FOOD", "IND", "OIL", "DRESSING", "pantry"],
      ["Hiiva, tuore", "FOOD", "X", "INGRMIS", "INGRMISC", "pantry"],
    ];
    expect(top.map(([name, type, process, ig, fu]) => [name, fineliAisle(type, process, ig, fu)])).toEqual(
      top.map(([name, , , , , aisle]) => [name, aisle]),
    );
  });

  it("puts a frozen food in Frozen, shelf-kept vegetables in Pantry, and a pulse in Fruit and vegetables only raw", () => {
    expect(fineliAisle("FOOD", "FROZ", "VEGONI", null)).toBe("frozen");
    expect(fineliAisle("FOOD", "FROZ", "FISH", null)).toBe("frozen");
    expect(fineliAisle("FOOD", "DRIE", "BERRY", null)).toBe("pantry");
    expect(fineliAisle("FOOD", "CANN", "VEGLEAF", null)).toBe("pantry");
    expect(fineliAisle("FOOD", "SALT", "CABBAGE", null)).toBe("pantry");
    expect(fineliAisle("FOOD", "SOUR", "CABBAGE", null)).toBe("pantry");
    expect(fineliAisle("FOOD", "RAW", "PEABEAN", null)).toBe("produce");
    expect(fineliAisle("FOOD", "BOIL", "PEABEAN", null)).toBe("pantry");
    expect(fineliAisle("FOOD", "DRIE", "FISH", null)).toBe("meat-fish");
  });

  it("reads a DISH by its use class, and gives Other to a class it does not know or a food without one", () => {
    expect(fineliAisle("DISH", "BAK", "DISH", "BRRYE")).toBe("bakery");
    expect(fineliAisle("DISH", "BOIL", "DISH", "VEGSOUP")).toBe("pantry");
    expect(fineliAisle("FOOD", "IND", "SPECFOOD", null)).toBe("other");
    expect(fineliAisle("FOOD", "RAW", null, null)).toBe("other");
  });
});

describe("search words and the store link", () => {
  it("gives each of the ten most used Fineli foods its pinned word", () => {
    const pinned: [string, string][] = [
      ["Ruokasuola, jodioitu", "Ruokasuola"],
      ["Vesi, vesijohtovesi", "vesijohtovesi"],
      ["Ruoanvalmistusrasva, keskiarvo", "Ruoanvalmistusrasva"],
      ["Jauho, vehnäjauho, puolikarkea", "vehnäjauho"],
      ["Sipuli, keltasipuli", "keltasipuli"],
      ["Kananmuna, kuoreton", "Kananmuna"],
      ["Sokeri", "Sokeri"],
      ["Maito, kevytmaito, d-vitamiinia 1 ug", "kevytmaito"],
      ["Ruokaöljy keskiarvo, 87 % rypsi- 8 % auringonkukka- ja 5% oliiviöljy", "Ruokaöljy"],
      ["Hiiva, tuore", "Hiiva"],
    ];
    expect(pinned.map(([name]) => fineliSearchWords(name))).toEqual(pinned.map(([, word]) => word));
    for (const never of ["Jauho", "Maito", "Ruokaöljy keskiarvo", "Ruokaöljy "]) {
      expect(pinned.map(([name]) => fineliSearchWords(name))).not.toContain(never);
    }
  });

  it("takes off (arc), and keeps the first part when the next is not one word ending in it", () => {
    expect(fineliSearchWords("(arc)rahka, maustettu")).toBe("rahka");
    expect(fineliSearchWords("Juusto, edam, 24 % rasvaa")).toBe("Juusto");
    expect(fineliSearchWords("Sokeri")).toBe("Sokeri");
  });

  it("sends an own food's whole name, and a name the person changed as changed", () => {
    expect(searchWordsOf({ ownName: null, source: "user", name: "Tahini, luomu" })).toBe("Tahini, luomu");
    expect(searchWordsOf({ ownName: "Punasipuli", source: "fineli", name: "Sipuli, keltasipuli" })).toBe("Punasipuli");
    const list = build({ recipes: [recipe("Chili", 4, { 7: 4 }, [grams("onion", 300)])] });
    expect(lineOf(list, key("onion")).searchWords).toBe("keltasipuli");
  });

  it("links to S-kaupat's own search with ä and & encoded, and to nothing with no store", () => {
    expect(storeSearchUrl("s_kaupat", "vehnäjauho")).toBe(
      "https://www.s-kaupat.fi/hakutulokset?queryString=vehn%C3%A4jauho",
    );
    expect(storeSearchUrl("s_kaupat", "Maito & kerma")).toBe(
      "https://www.s-kaupat.fi/hakutulokset?queryString=Maito+%26+kerma",
    );
    expect(storeSearchUrl("none", "Maito")).toBeNull();
    const list = build({ store: "none", recipes: [recipe("Chili", 4, { 7: 4 }, [grams("onion", 300)])] });
    expect(lineOf(list, key("onion")).storeUrl).toBeNull();
  });
});

describe("names and keys", () => {
  it("folds case and spaces in a name key, and keeps accents", () => {
    expect(groceryNameKey(" Suola ")).toBe(groceryNameKey("suola"));
    expect(groceryNameKey("Musta \t pippuri")).toBe("musta pippuri");
    expect(groceryNameKey("Häät")).not.toBe(groceryNameKey("Haat"));
  });

  it("accepts and refuses keys by the shared patterns", () => {
    const uuid = food("onion");
    for (const ok of [`f:${uuid}`, `h:${uuid}`, "n:suola", `n:${"ä".repeat(80)}`, `n:${"🧂".repeat(80)}`, "n:a\nb"]) {
      expect(GroceryKeySchema.safeParse(ok).success).toBe(true);
    }
    for (const bad of [
      `f:${uuid.toUpperCase()}`,
      "n:",
      `n:${"a".repeat(81)}`,
      "x:1",
      `h:${uuid}x`,
      "f:salt",
      `h:${"a".repeat(36)}`,
      `h:${"-".repeat(36)}`,
      `f:${"a".repeat(36)}`,
    ]) {
      expect(GroceryKeySchema.safeParse(bad).success).toBe(false);
    }
    expect(GroceryChoiceKeySchema.safeParse(`h:${uuid}`).success).toBe(false);
    expect(GroceryChoiceKeySchema.safeParse(`f:${uuid}`).success).toBe(true);
    expect(GROCERY_LINE_KEY_PATTERN).toContain("h:");
    expect(GROCERY_CHOICE_KEY_PATTERN).not.toContain("h:");
  });
});

describe("bodies a write takes", () => {
  const recipeId = idOf("recipe:Chili con carne");
  const batches = (seen: { planned: number; from: string; to: string }) =>
    GroceryBatchesBodySchema.safeParse({ recipeId, batches: 2, seen }).success;

  it("a batch count's seen takes up to 14 days, the last on or after the first", () => {
    expect(batches({ planned: 4, from: day(7), to: day(20) })).toBe(true);
    expect(batches({ planned: 4, from: day(7), to: day(7) })).toBe(true);
    expect(batches({ planned: 4, from: day(7), to: day(21) })).toBe(false);
    expect(batches({ planned: 4, from: day(13), to: day(7) })).toBe(false);
  });

  it("a batch count's seen servings have at most two decimals and fit their column", () => {
    expect(batches({ planned: 5.25, from: day(7), to: day(13) })).toBe(true);
    expect(batches({ planned: 99999.99, from: day(7), to: day(13) })).toBe(true);
    expect(batches({ planned: 0.001, from: day(7), to: day(13) })).toBe(false);
    expect(batches({ planned: 99999.995, from: day(7), to: day(13) })).toBe(false);
    expect(batches({ planned: 0, from: day(7), to: day(13) })).toBe(false);
  });

  it("a tick's seen takes up to 14 days, the last on or after the first", () => {
    const tick = (from: string, to: string) =>
      GroceryTicksBodySchema.safeParse({
        ticked: true,
        lines: [{ key: key("onion"), seen: { from, to, recipes: [] } }],
      }).success;
    expect(tick(day(7), day(20))).toBe(true);
    expect(tick(day(7), day(21))).toBe(false);
    expect(tick(day(13), day(7))).toBe(false);
  });

  it("a tick or a removal names 1 to MAX_GROCERY_LINES lines, each key once", () => {
    const lines = (n: number) => Array.from({ length: n }, (_, i) => ({ key: `n:asia ${i}` }));
    for (const parse of [
      (l: { key: string }[]) => GroceryTicksBodySchema.safeParse({ ticked: false, lines: l }).success,
      (l: { key: string }[]) => GroceryRemovalsBodySchema.safeParse({ removed: false, lines: l }).success,
    ]) {
      expect([0, 1, MAX_GROCERY_LINES, MAX_GROCERY_LINES + 1].map((n) => parse(lines(n)))).toEqual([
        false,
        true,
        true,
        false,
      ]);
      expect(parse([{ key: "n:salt" }, { key: "n:pepper" }])).toBe(true);
      expect(parse([{ key: "n:salt" }, { key: "n:salt" }])).toBe(false);
    }
    expect(MAX_GROCERY_LINES).toBe(100);
  });

  it("the list's days are 1 to 14, the last on or after the first", () => {
    const days = (from: string, to: string) => GroceryDaysBodySchema.safeParse({ id: LIST_ID, ifList: null, from, to });
    expect(days(day(7), day(7)).success).toBe(true);
    expect(days(day(7), day(20)).success).toBe(true);
    expect(days(day(7), day(21)).error?.issues[0].message).toBe("grocery_days_invalid");
    expect(days(day(13), day(7)).error?.issues[0].message).toBe("grocery_days_invalid");
  });

  it("a Salt line with 51 recipes, most with no amounts, can be ticked and holds", () => {
    const plan = Array.from({ length: 51 }, (_, i) =>
      recipe(`Ruoka ${String(i).padStart(2, "0")}`, 4, { 7: 4 }, [i < 2 ? named("Salt", 1, "tsp") : named("salt")]),
    );
    const before = build({ recipes: plan });
    const salt = lineOf(before, "n:salt");
    expect(salt.sources).toHaveLength(51);
    const seen = mark(before, salt).seen!;
    const body = GroceryTicksBodySchema.safeParse({ ticked: true, lines: [{ key: "n:salt", seen }] });
    expect(body.success).toBe(true);
    expect(lineOf(build({ recipes: plan, marks: [mark(before, salt)] }), "n:salt")).toMatchObject({
      ticked: true,
      more: null,
    });
  });

  it("a recipe on a line with no amounts that later gains one lapses the tick, whether or not seen held it", () => {
    // The 0.5 can bought as 1 can leaves a surplus, which never covers a recipe new to the line's amounts.
    const plan = (pastaAmount: boolean) => [
      recipe("Chili con carne", 4, { 7: 4 }, [named("Tomato", 0.5, "can")]),
      recipe("Pasta", 4, { 8: 4 }, [pastaAmount ? named("tomato", 0.3, "can") : named("tomato")]),
    ];
    const before = build({ recipes: plan(false) });
    const held = mark(before, lineOf(before, "n:tomato"));
    expect(held.seen!.recipes.map((r) => r.amounts.length)).toEqual([1, 0]);
    const left = { ...held, seen: { ...held.seen!, recipes: held.seen!.recipes.filter((r) => r.amounts.length > 0) } };
    for (const m of [held, left]) {
      const line = lineOf(build({ recipes: plan(true), marks: [m] }), "n:tomato");
      expect(line.ticked).toBe(false);
      expect(reads(line)).toBe("1 can more · 1 can in all");
    }
  });
});

describe("the list's frame", () => {
  it("suggests today and the six days after it", () => {
    const list = build({});
    expect(list).toMatchObject({ today: TODAY, list: { id: LIST_ID, from: day(7), to: day(13) } });
    expect(list.suggested).toEqual({ from: day(5), to: day(11) });
  });

  it("answers no list with nothing else, whatever the plan holds", () => {
    const list = buildGroceryList({
      today: TODAY,
      list: null,
      store: "s_kaupat",
      language: "fi",
      recipes: [recipe("Chili con carne", 4, { 7: 4 }, [grams("onion", 300)])],
      foods: new Map(),
      batches: [],
      marks: [],
      items: [],
      choices: [],
    });
    expect(list).toEqual({
      today: TODAY,
      store: "s_kaupat",
      list: null,
      suggested: { from: day(5), to: day(11) },
      recipes: [],
      aisles: [],
      leftOff: [],
    });
  });

  it("leaves out a recipe planned only outside the list's days", () => {
    const list = build({ recipes: [recipe("Chili", 4, { 14: 4 }, [grams("onion", 300)])] });
    expect(list.recipes).toEqual([]);
    expect(linesOf(list)).toEqual([]);
  });
});
