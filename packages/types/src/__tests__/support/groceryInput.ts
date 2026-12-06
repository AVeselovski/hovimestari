import {
  buildGroceryList,
  type GroceryAmount,
  type GroceryBatchRow,
  type GroceryInput,
  type GroceryInputFood,
  type GroceryInputRecipe,
  type GroceryLine,
  type GroceryList,
  type GroceryMarkRow,
  type GroceryRecipeLine,
  type IngredientUnit,
} from "../../index.js";

// Builders for the grocery list's pure suites. A test describes a plan in
// the design's own words (recipes, servings per day, lines) and reads the
// list the way the screen will: `reads` renders a line by the table of the
// design's section c.3, so an example reads as the owner reads it.

/** A day of the list's weeks: Monday 7 December 2026 is day(7). */
export const day = (n: number) => `2026-12-${String(n).padStart(2, "0")}`;
export const TODAY = day(5);
export const LIST_ID = "6a1d0c3e-0000-4000-8000-000000000001";
/** A fixed id per name, so a test names recipes and foods by word. */
const ids = new Map<string, string>();
export const idOf = (name: string): string => {
  if (!ids.has(name)) ids.set(name, `6a1d0c3e-0000-4000-8000-${String(ids.size + 100).padStart(12, "0")}`);
  return ids.get(name)!;
};

const fineli = (name: string, igClass: string, process = "RAW", nameEn: string | null = null): GroceryInputFood => ({
  name,
  nameEn,
  source: "fineli",
  igClass,
  fuClass: null,
  type: "FOOD",
  process,
});

/** The foods the examples use, by a short word. */
export const FOODS: Record<string, GroceryInputFood> = {
  oil: fineli("Oliiviöljy", "OIL", "IND", "Olive oil"),
  onion: fineli("Sipuli, keltasipuli", "VEGONI", "RAW", "Onion, yellow"),
  garlic: fineli("Valkosipuli", "VEGONI"),
  tomato: fineli("Tomaattimurska", "VEGCANN", "CANN"),
  potato: fineli("Peruna, kuorittu", "POTATO"),
  milk: fineli("Maito, kevytmaito, d-vitamiinia 1 ug", "MILK", "IND", "Milk, low fat"),
  egg: fineli("Kananmuna, kuoreton", "EGG"),
  tahini: {
    name: "Tahini Oy:n seesamitahna",
    nameEn: null,
    source: "user",
    igClass: null,
    fuClass: null,
    type: null,
    process: null,
  },
};
export const food = (word: keyof typeof FOODS & string) => idOf(`food:${word}`);
export const key = (word: keyof typeof FOODS & string) => `f:${food(word)}`;

/** A counted line of `grams`. */
export const grams = (word: string, g: number): GroceryRecipeLine => ({
  foodId: food(word),
  name: null,
  grams: g,
  portion: null,
  written: null,
});
/** A counted line of `g` written as `amount unit`. */
export const words = (word: string, g: number, amount: number, unit: IngredientUnit): GroceryRecipeLine => ({
  ...grams(word, g),
  written: { amount, unit },
});
/** A counted line entered as `count` of a Fineli portion. */
export const portion = (
  word: string,
  g: number,
  count: number,
  unit: "DL" | "RKL" | "TL" | "KPL_M",
): GroceryRecipeLine => ({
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

/** A recipe of `servings` with its servings planned per day of the month. */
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

/** The list over days `from` to `to` of December 2026, with the parts a test gives. */
export function build(parts: Partial<Omit<GroceryInput, "list">> & { days?: [number, number] }): GroceryList {
  const [from, to] = parts.days ?? [7, 13];
  return buildGroceryList({
    today: TODAY,
    list: { id: LIST_ID, from: day(from), to: day(to) },
    store: "s_kaupat",
    language: "fi",
    recipes: [],
    foods: new Map(Object.keys(FOODS).map((w) => [food(w), FOODS[w]])),
    batches: [],
    marks: [],
    items: [],
    choices: [],
    ...parts,
  });
}

/** Every line of a list, in its aisles and left off. */
export const linesOf = (list: GroceryList): GroceryLine[] => [...list.aisles.flatMap((a) => a.lines), ...list.leftOff];
/** The line `k` in an aisle, or undefined. */
export const inAisle = (list: GroceryList, k: string) => list.aisles.flatMap((a) => a.lines).find((l) => l.key === k);
/** The line `k` in an aisle, which must be there. */
export function lineOf(list: GroceryList, k: string): GroceryLine {
  const line = inAisle(list, k);
  if (!line) throw new Error(`No line ${k} in an aisle`);
  return line;
}
export const recipeOf = (list: GroceryList, name: string) => list.recipes.find((r) => r.recipe.name === name)!;

/** A batch count the person set, against the servings and days of the month they saw. */
export const batchRow = (
  name: string,
  batches: number,
  seenPlanned: number,
  seen: [number, number],
): GroceryBatchRow => ({
  recipeId: idOf(`recipe:${name}`),
  batches,
  seenPlanned,
  seenFrom: day(seen[0]),
  seenTo: day(seen[1]),
});

/** A tick or a removal as the device sends it: the line's sources and the list's days, as `list` showed them. */
export const mark = (list: GroceryList, line: GroceryLine, state: "ticked" | "removed" = "ticked"): GroceryMarkRow => ({
  key: line.key,
  state,
  seen: {
    from: list.list!.from,
    to: list.list!.to,
    recipes: line.sources.map((s) => ({ recipeId: s.id, amounts: s.amounts })),
  },
  ownName: null,
  ownAmount: null,
});

// ---------------------------------------------------------------------------
// The line as the owner reads it, by the table in section c.3 of the design.
// ---------------------------------------------------------------------------

const trim = (v: number, decimals: number) => String(Number(v.toFixed(decimals)));
const PLURAL: Record<string, [string, string]> = {
  tbsp: ["tbsp", "tbsp"],
  tsp: ["tsp", "tsp"],
  clove: ["clove", "cloves"],
  can: ["can", "cans"],
};
const PORTION: Record<string, string> = { KPL_M: "Medium piece" };

function readAmount(a: GroceryAmount): string {
  if (a.unit === "g") return a.steps < 10_000 ? `${trim(a.steps / 10, 1)} g` : `${trim(a.steps / 10_000, 2)} kg`;
  if (a.unit === "ml") {
    const ml = a.steps / 100;
    return ml < 100 ? `${trim(ml, 2)} ml` : ml < 1000 ? `${trim(ml / 100, 2)} dl` : `${trim(ml / 1000, 2)} l`;
  }
  const n = a.steps / 100;
  if (typeof a.unit === "object")
    return "fineliUnit" in a.unit
      ? `${trim(n, 2)} × ${PORTION[a.unit.fineliUnit]}`
      : `${trim(n, 2)} × ${a.unit.ownPortion}`;
  const [one, many] = PLURAL[a.unit] ?? [a.unit, a.unit];
  return `${trim(n, 2)} ${n === 1 ? one : many}`;
}
const readAmounts = (amounts: GroceryAmount[]) => amounts.map(readAmount).join(" + ");

/** A line's amount as it reads: "15 g + 1 tbsp · 28.5 g in all", or "150 g more · 450 g in all" when a tick lapsed. */
export function reads(line: GroceryLine): string {
  const need = readAmounts(line.need.amounts);
  if (line.more) return `${readAmounts(line.more.amounts)} more · ${need} in all`;
  const grams = line.need.gramsTenths;
  if (grams !== null && line.need.amounts.some((a) => a.unit !== "g"))
    return `${need} · ${readAmount({ unit: "g", steps: grams })} in all`;
  return need;
}
