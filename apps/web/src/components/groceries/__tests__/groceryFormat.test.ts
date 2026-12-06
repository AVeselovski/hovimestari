import { setTestLocale } from "@/__tests__/helpers/locale";
import {
  amountLine,
  groceryText,
  listDays,
  spokenLine,
  useGroceryWords,
  type GroceryWords,
} from "@/components/groceries/groceryFormat";
import { shownTick } from "@/components/groceries/useTick";
import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { renderHook } from "@testing-library/react";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { aisleLines, build, grams, keyOf, lineOf, named, NOW, recipe, tickMark, week } from "./groceryFixtures";

// How a line reads, through the real catalog, on lists the server's own
// `buildGroceryList` answers. A British phone, as the design's examples read.

let words: GroceryWords;
beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  words = renderHook(() => useGroceryWords()).result.current;
});
afterEach(() => jest.restoreAllMocks());

/** A text with each no-break space (between a figure and its unit) read as a space, as the examples write it. */
const plain = (text: string): string => text.replaceAll("\u00a0", " ");
/** Each line's name and amount line, as the server's state shows it. */
const read = (list: GroceryList): [string, string][] =>
  aisleLines(list).map((l) => [l.name, plain(amountLine(l, shownTick(l, undefined), words))]);
const byName = (list: GroceryList, name: string): GroceryLine => aisleLines(list).find((l) => l.name === name)!;
const reads = (line: GroceryLine): string => plain(amountLine(line, shownTick(line, undefined), words));
const speaks = (line: GroceryLine): string => plain(spokenLine(line, shownTick(line, undefined), words));

describe("a line's amount line", () => {
  it("reads grams alone, words and portions with their grams in all, and amounts side by side", () => {
    expect(read(week())).toEqual([
      ["Persilja", "1 bunch · 20 g in all"],
      ["Peruna", "600 g"],
      ["Sipuli", "150 g"],
      ["Valkosipuli", "3 cloves · 15 g in all"],
      ["Kananmuna", "4 × Medium piece · 240 g in all"],
      ["Oliiviöljy", "15 g + 1 tbsp · 28.5 g in all"],
      ["Suola", "1 tsp"],
      ["Tomaattimurska", "1 can · 400 g in all"],
    ]);
  });

  it("reads a kilo and more in kg, and volumes in ml, dl or l by size", () => {
    const list = build({
      recipes: [
        recipe("Muusi", 4, { 7: 4 }, [grams("potato", 2050), named("Maito", 2.5, "dl"), named("Kerma", 50, "ml")]),
        recipe("Liemi", 4, { 8: 4 }, [named("Vesi", 1.5, "l")]),
      ],
    });
    expect(Object.fromEntries(read(list))).toEqual({
      Peruna: "2.05 kg",
      Maito: "2.5 dl",
      Kerma: "50 ml",
      Vesi: "1.5 l",
    });
  });

  it("reads one counted unit in the singular and more in the plural", () => {
    const one = build({ recipes: [recipe("Keitto", 4, { 7: 4 }, [grams("garlic", 5, 1, "clove")])] });
    expect(reads(lineOf(one, keyOf("garlic")))).toBe("1 clove · 5 g in all");
  });

  it("reads a portion of the person's own by its name", () => {
    const list = build({
      recipes: [
        recipe("Aamu", 1, { 7: 1 }, [{ ...grams("egg", 200), portion: { count: 2, unit: null, name: "Tub" } }]),
      ],
    });
    expect(reads(lineOf(list, keyOf("egg")))).toBe("2 × Tub · 200 g in all");
  });

  it("leads with the person's own amount, then the plan's", () => {
    const list = week({
      marks: [{ key: keyOf("potato"), state: null, seen: null, ownName: null, ownAmount: "1 bag" }],
    });
    expect(reads(lineOf(list, keyOf("potato")))).toBe("1 bag · plan 600 g");
  });

  describe("on a tick that lapsed", () => {
    const soup = recipe("Keitto", 4, { 7: 4 }, [grams("onion", 150)]);
    const stew = recipe("Pata", 4, { 8: 4 }, [grams("onion", 150)]);
    const before = build({ recipes: [soup] });
    const ticked = tickMark(before, lineOf(before, keyOf("onion")));

    it("leads with what is still to buy, then the line in all", () => {
      const grown = build({ recipes: [soup, stew], marks: [ticked] });
      const line = lineOf(grown, keyOf("onion"));
      expect(line.ticked).toBe(false);
      expect(reads(line)).toBe("150 g more · 300 g in all");
      expect(speaks(line)).toBe("Sipuli, 150 g more, 300 g in all");
    });

    it("says plan after what is still to buy when the person typed an amount", () => {
      const grown = build({ recipes: [soup, stew], marks: [{ ...ticked, ownAmount: "2 big ones" }] });
      expect(reads(lineOf(grown, keyOf("onion")))).toBe("150 g more · plan 300 g");
    });

    it("reads the line in all once this device ticks it again, before the server answers", () => {
      const grown = build({ recipes: [soup, stew], marks: [ticked] });
      const line = lineOf(grown, keyOf("onion"));
      const pressed = shownTick(line, {
        ticked: true,
        seen: ticked.seen!,
        at: 1,
        name: line.name,
        state: "waiting",
        stalled: false,
        confirmedAt: null,
      });
      expect(plain(amountLine(line, pressed, words))).toBe("300 g");
    });
  });

  it("reads an item by its own amount, and nothing when it has none", () => {
    const list = week({
      items: [
        { id: "6a1d0c3e-0000-4000-8000-000000000900", name: "Tiskiaine", amount: null, aisle: "other" },
        { id: "6a1d0c3e-0000-4000-8000-000000000901", name: "Kahvi", amount: "1 pussi", aisle: "drinks" },
      ],
    });
    expect(reads(byName(list, "Tiskiaine"))).toBe("");
    expect(reads(byName(list, "Kahvi"))).toBe("1 pussi");
    expect(speaks(byName(list, "Tiskiaine"))).toBe("Tiskiaine");
  });

  it("speaks a line with commas where the screen has dots", () => {
    const line = lineOf(week(), keyOf("oil"));
    expect(speaks(line)).toBe("Oliiviöljy, 15 g + 1 tbsp, 28.5 g in all");
  });

  it("keeps a figure and its unit together with a no-break space", () => {
    expect(
      amountLine(lineOf(week(), keyOf("onion")), shownTick(lineOf(week(), keyOf("onion")), undefined), words),
    ).toBe("150\u00a0g");
  });
});

describe("the list's days", () => {
  it("read short, with the year only when it is not today's", () => {
    expect(listDays(week())).toEqual({ from: "Mon 7 Dec", to: "Sun 13 Dec" });
    expect(listDays(build({ days: [28, 31] }))).toEqual({ from: "Mon 28 Dec", to: "Thu 31 Dec" });
    expect(listDays(build({ days: null }))).toBeNull();
  });
});

describe("Copy as text", () => {
  it("copies the lines not ticked, aisle by aisle, with their amount lines uncut", () => {
    const list = week();
    const tickedKey = keyOf("onion");
    const shownOf = (line: GroceryLine) => ({ ...shownTick(line, undefined), ticked: line.key === tickedKey });
    const { text, lines } = groceryText(list, shownOf, words);
    expect(plain(text)).toBe(
      [
        "Groceries, Mon 7 Dec to Sun 13 Dec",
        "",
        "Fruit and vegetables",
        "Persilja: 1 bunch · 20 g in all",
        "Peruna: 600 g",
        "Valkosipuli: 3 cloves · 15 g in all",
        "",
        "Dairy and eggs",
        "Kananmuna: 4 × Medium piece · 240 g in all",
        "",
        "Pantry",
        "Oliiviöljy: 15 g + 1 tbsp · 28.5 g in all",
        "Suola: 1 tsp",
        "Tomaattimurska: 1 can · 400 g in all",
      ].join("\n"),
    );
    expect(lines).toBe(7);
  });

  it("leaves out an aisle whose lines are all ticked, and names an item with no amount alone", () => {
    const list = week({
      items: [{ id: "6a1d0c3e-0000-4000-8000-000000000900", name: "Tiskiaine", amount: null, aisle: "other" }],
    });
    const shownOf = (line: GroceryLine) => ({ ...shownTick(line, undefined), ticked: line.aisle !== "other" });
    const copied = groceryText(list, shownOf, words);
    expect({ ...copied, text: plain(copied.text) }).toEqual({
      text: "Groceries, Mon 7 Dec to Sun 13 Dec\n\nOther\nTiskiaine",
      lines: 1,
    });
  });
});
