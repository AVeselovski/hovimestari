import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import {
  buildGroceryList,
  type GroceryInput,
  type GroceryInputFood,
  type GroceryInputRecipe,
  type GroceryLine,
  type GroceryList,
  type GroceryMarkRow,
  type GroceryRecipeLine,
  type IngredientUnit,
} from "@hovimestari/types";

// Grocery lists for the screen's suites, always built by the server's own
// `buildGroceryList` from a plan described in words, never written by hand,
// so a fixture is a list the server could answer.

/** A day of December 2026: Monday 7 December is day(7). */
export const day = (n: number): string => `2026-12-${String(n).padStart(2, "0")}`;
export const TODAY = day(5);
/** The moment a suite pins the clock to: the morning of TODAY in Helsinki. */
export const NOW = `${TODAY}T08:00:00.000Z`;
export const LIST_ID = "6a1d0c3e-0000-4000-8000-000000000001";
export const OTHER_LIST_ID = "6a1d0c3e-0000-4000-8000-000000000002";

const ids = new Map<string, string>();
/** A fixed id per name, so a suite names recipes and foods by word. */
export const idOf = (name: string): string => {
  if (!ids.has(name)) ids.set(name, `6a1d0c3e-0000-4000-8000-${String(ids.size + 100).padStart(12, "0")}`);
  return ids.get(name)!;
};

const fineli = (name: string, igClass: string, process = "RAW"): GroceryInputFood => ({
  name,
  nameEn: null,
  source: "fineli",
  igClass,
  fuClass: null,
  type: "FOOD",
  process,
});

/** The foods the suites use, by a short word. */
export const FOODS = {
  oil: fineli("Oliiviöljy", "OIL", "IND"),
  onion: fineli("Sipuli", "VEGONI"),
  redOnion: fineli("Sipuli, punainen", "VEGONI"),
  garlic: fineli("Valkosipuli", "VEGONI"),
  parsley: fineli("Persilja", "VEGLEAF"),
  egg: fineli("Kananmuna", "EGG"),
  potato: fineli("Peruna", "POTATO"),
  salt: fineli("Suola", "SALT", "IND"),
  tomato: fineli("Tomaattimurska", "VEGCANN", "CANN"),
} satisfies Record<string, GroceryInputFood>;
export type FoodWord = keyof typeof FOODS;

export const food = (word: FoodWord): string => idOf(`food:${word}`);
export const keyOf = (word: FoodWord): string => `f:${food(word)}`;

/** A line of `g` grams of a food, written as `amount unit` when given. */
export const grams = (word: FoodWord, g: number, amount?: number, unit?: IngredientUnit): GroceryRecipeLine => ({
  foodId: food(word),
  name: null,
  grams: g,
  portion: null,
  written: amount === undefined ? null : { amount, unit: unit! },
});

/** A line entered as `count` of a Fineli portion. */
export const portion = (word: FoodWord, g: number, count: number, unit: "KPL_M" | "RKL" | "TL"): GroceryRecipeLine => ({
  ...grams(word, g),
  portion: { count, unit, name: null },
});

/** A line not counted, with or without words. */
export const named = (name: string, amount?: number, unit?: IngredientUnit): GroceryRecipeLine => ({
  foodId: null,
  name,
  grams: null,
  portion: null,
  written: amount === undefined ? null : { amount, unit: unit! },
});

/** A recipe of `servings`, with servings planned per day of December. */
export const recipe = (
  name: string,
  servings: number,
  planned: Record<number, number>,
  lines: GroceryRecipeLine[],
): GroceryInputRecipe => ({
  id: idOf(`recipe:${name}`),
  name,
  deleted: false,
  servings,
  plannedByDay: Object.fromEntries(Object.entries(planned).map(([d, s]) => [day(Number(d)), s])),
  lines,
});

/** The list over December `from` to `to`, with the parts a suite gives. `days: null` builds no list. */
export function build(
  parts: Partial<Omit<GroceryInput, "list">> & { days?: [number, number] | null; id?: string } = {},
): GroceryList {
  const { days = [7, 13], id = LIST_ID, ...rest } = parts;
  return buildGroceryList({
    today: TODAY,
    list: days === null ? null : { id, from: day(days[0]), to: day(days[1]) },
    store: "s_kaupat",
    language: "fi",
    recipes: [],
    foods: new Map(Object.entries(FOODS).map(([w, f]) => [food(w as FoodWord), f])),
    batches: [],
    marks: [],
    items: [],
    choices: [],
    ...rest,
  });
}

/** Every line in the list's aisles, in order. */
export const aisleLines = (list: GroceryList): GroceryLine[] => list.aisles.flatMap((a) => a.lines);

/** The line `key` in an aisle, which must be there. */
export function lineOf(list: GroceryList, key: string): GroceryLine {
  const line = aisleLines(list).find((l) => l.key === key);
  if (!line) throw new Error(`No line ${key} in an aisle`);
  return line;
}

/** A tick as the device sends it, as `list` showed `line`. */
export const tickMark = (list: GroceryList, line: GroceryLine): GroceryMarkRow => ({
  key: line.key,
  state: "ticked",
  seen: {
    from: list.list!.from,
    to: list.list!.to,
    recipes: line.sources.map((s) => ({ recipeId: s.id, amounts: s.amounts })),
  },
  ownName: null,
  ownAmount: null,
});

/** The week the suites shop for: three recipes across four aisles, Mon 7 to Sun 13 December. */
export const WEEK_RECIPES = [
  recipe("Chili con carne", 4, { 7: 2, 8: 2 }, [
    grams("onion", 150),
    grams("garlic", 15, 3, "clove"),
    grams("oil", 15),
    portion("oil", 13.5, 1, "RKL"),
    grams("tomato", 400, 1, "can"),
  ]),
  recipe("Shakshuka", 2, { 9: 2 }, [portion("egg", 240, 4, "KPL_M"), grams("parsley", 20, 1, "bunch")]),
  recipe("Lohikeitto", 4, { 10: 4 }, [grams("potato", 600), named("Suola", 1, "tsp")]),
];

/** The week's list. */
export const week = (parts: Partial<Omit<GroceryInput, "list">> = {}): GroceryList =>
  build({ recipes: WEEK_RECIPES, ...parts });

/** Every write of the list, each a mock that answers done. A suite overrides the ones it drives. */
export function fakeActions(): GroceryActions {
  const done = () => jest.fn().mockResolvedValue({ ok: true });
  return {
    setDays: done(),
    putBack: done(),
    setBatches: done(),
    changeLine: done(),
    addItem: done(),
    removeLine: done(),
    leaveOff: done(),
    clear: done(),
  };
}
