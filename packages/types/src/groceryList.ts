import { addDays, type IsoDate } from "./dates.js";
import type { FineliPortionUnit, FoodNameLanguage, FoodSource } from "./foods.js";
import {
  fineliAisle,
  GROCERY_AISLES,
  GROCERY_FINELI_UNITS,
  GROCERY_UNITS,
  groceryNameKey,
  searchWordsOf,
  storeSearchUrl,
  type GroceryAisle,
  type GroceryAmount,
  type GroceryChoice,
  type GroceryLine,
  type GroceryList,
  type GroceryRecipe,
  type GrocerySeen,
  type GroceryStore,
} from "./groceries.js";
import { COUNTABLE_UNITS, type IngredientUnit } from "./recipes.js";

// The one rule that turns a plan and what the person did into a grocery list.
// The server calls it on every read, and the web's fakes call it, so neither
// keeps its own copy. All arithmetic is in integers: grams in tenths, every
// other unit and every serving in hundredths.
//
// The principle behind ticks, removals and batch counts: when the app cannot
// know whether what was bought is still there, it asks again.

/** One line of a recipe, as the list reads it. */
export interface GroceryRecipeLine {
  /** The food of a counted line. Null on a line not counted. */
  foodId: string | null;
  /** The name of a line not counted. */
  name: string | null;
  grams: number | null;
  /** A count of a portion: a Fineli unit, or a name of the person's own. */
  portion: { count: number; unit: FineliPortionUnit | null; name: string | null } | null;
  written: { amount: number; unit: IngredientUnit } | null;
}

export interface GroceryInputRecipe {
  id: string;
  name: string;
  deleted: boolean;
  servings: number;
  /** Servings planned per day of the list. */
  plannedByDay: Record<IsoDate, number>;
  lines: GroceryRecipeLine[];
}

export interface GroceryInputFood {
  name: string;
  nameEn: string | null;
  source: FoodSource;
  igClass: string | null;
  fuClass: string | null;
  type: string | null;
  process: string | null;
}

export interface GroceryBatchRow {
  recipeId: string;
  batches: number;
  seenPlanned: number;
  seenFrom: IsoDate;
  seenTo: IsoDate;
}

export interface GroceryMarkRow {
  key: string;
  state: "ticked" | "removed" | null;
  seen: GrocerySeen | null;
  ownName: string | null;
  ownAmount: string | null;
}

export interface GroceryItemRow {
  id: string;
  name: string;
  amount: string | null;
  aisle: GroceryAisle;
}

export interface GroceryInput {
  /** The person's today, from which a new list's days are suggested. */
  today: IsoDate;
  list: { id: string; from: IsoDate; to: IsoDate } | null;
  store: GroceryStore;
  language: FoodNameLanguage;
  /** Each recipe with planned servings on the list's days: its servings per day, and the recipe as it is now. */
  recipes: GroceryInputRecipe[];
  foods: Map<string, GroceryInputFood>;
  batches: GroceryBatchRow[];
  marks: GroceryMarkRow[];
  items: GroceryItemRow[];
  choices: { key: string; choice: GroceryChoice }[];
}

/** A unit key: one of GROCERY_UNITS, `portion:<Fineli unit>` or `portion:own:<name key>`. */
type UnitKey = string;
/** Amounts by unit key, in steps. */
type Steps = Map<UnitKey, number>;

const COUNTED: ReadonlySet<string> = new Set(COUNTABLE_UNITS);
const ROUNDED_PORTIONS: ReadonlySet<string> = new Set(["KPL_S", "KPL_M", "KPL_L", "KPL_VALM"]);
const hundredths = (v: number) => Math.round(v * 100);

/** Whether a unit is counted in whole things, and so rounded up: counted units, pieces and own portions. */
const isWhole = (u: UnitKey) =>
  COUNTED.has(u) || u.startsWith("portion:own:") || (u.startsWith("portion:") && ROUNDED_PORTIONS.has(u.slice(8)));
/** Up to the next whole unit, in hundredths. */
const wholeUp = (steps: number) => Math.ceil(steps / 100) * 100;

/** The order a line lists its units in: the table's units, then Fineli's portions, then the person's own. */
function unitRank(u: UnitKey): [number, string] {
  const at = (GROCERY_UNITS as readonly string[]).indexOf(u);
  if (at >= 0) return [at, ""];
  if (u.startsWith("portion:own:")) return [GROCERY_UNITS.length + GROCERY_FINELI_UNITS.length, u];
  return [GROCERY_UNITS.length + (GROCERY_FINELI_UNITS as readonly string[]).indexOf(u.slice(8)), ""];
}
const byUnit = (a: UnitKey, b: UnitKey) => {
  const [ra, sa] = unitRank(a);
  const [rb, sb] = unitRank(b);
  return ra - rb || sa.localeCompare(sb, "fi");
};

/** A written amount in its unit key and steps. Grams in tenths, millilitres and the rest in hundredths. */
function writtenSteps(w: { amount: number; unit: IngredientUnit }): [UnitKey, number] {
  switch (w.unit) {
    case "g":
      return ["g", Math.round(w.amount * 10)];
    case "kg":
      return ["g", Math.round(w.amount * 10_000)];
    case "ml":
      return ["ml", hundredths(w.amount)];
    case "dl":
      return ["ml", hundredths(w.amount) * 100];
    case "l":
      return ["ml", hundredths(w.amount) * 1000];
    default:
      return [w.unit, hundredths(w.amount)];
  }
}

/** A count of a portion in its unit key and steps. Fineli's decilitre and spoons convert. */
function portionSteps(p: NonNullable<GroceryRecipeLine["portion"]>): [UnitKey, number] {
  const count = hundredths(p.count);
  if (p.unit === "DL") return ["ml", count * 100];
  if (p.unit === "RKL") return ["tbsp", count];
  if (p.unit === "TL") return ["tsp", count];
  if (p.unit) return [`portion:${p.unit}`, count];
  return [`portion:own:${groceryNameKey(p.name ?? "")}`, count];
}

/** What one batch of a line asks to buy, by unit, and its grams in tenths for a counted line. */
function shoppingOf(line: GroceryRecipeLine): { key: string; steps: Steps; gramsTenths: number | null } | null {
  const steps: Steps = new Map();
  if (line.foodId === null) {
    if (!line.name) return null;
    if (line.written) steps.set(...writtenSteps(line.written));
    return { key: `n:${groceryNameKey(line.name)}`, steps, gramsTenths: null };
  }
  const gramsTenths = Math.round((line.grams ?? 0) * 10);
  if (line.written && line.written.unit !== "g" && line.written.unit !== "kg") steps.set(...writtenSteps(line.written));
  else if (line.portion) steps.set(...portionSteps(line.portion));
  else steps.set("g", gramsTenths);
  return { key: `f:${line.foodId}`, steps, gramsTenths };
}

const add = (into: Steps, from: Steps, times = 1) => {
  for (const [u, s] of from) into.set(u, (into.get(u) ?? 0) + s * times);
};

/** Steps as the API lists them, in the line's unit order. */
function amountsOf(steps: Steps, labels: Map<UnitKey, string>): GroceryAmount[] {
  return [...steps.keys()].sort(byUnit).map((u) => ({ unit: unitOf(u, labels), steps: steps.get(u)! }));
}
function unitOf(u: UnitKey, labels: Map<UnitKey, string>): GroceryAmount["unit"] {
  if (u.startsWith("portion:own:")) return { ownPortion: labels.get(u) ?? u.slice(12) };
  if (u.startsWith("portion:")) return { fineliUnit: u.slice(8) as (typeof GROCERY_FINELI_UNITS)[number] };
  return u as (typeof GROCERY_UNITS)[number];
}
/** The unit key of an amount as the API lists it. */
function keyOf(unit: GroceryAmount["unit"]): UnitKey {
  if (typeof unit === "string") return unit;
  if ("fineliUnit" in unit) return `portion:${unit.fineliUnit}`;
  return `portion:own:${groceryNameKey(unit.ownPortion)}`;
}

/** Servings in hundredths on every day of `byDay`. */
const totalServings = (byDay: Record<string, number>) =>
  Object.values(byDay).reduce((sum, servings) => sum + hundredths(servings), 0);

/** Servings in hundredths on the days of `byDay` from `from` to `to`, or outside them. */
function servingsIn(byDay: Record<string, number>, from: string, to: string, inside: boolean): number {
  let sum = 0;
  for (const [day, servings] of Object.entries(byDay)) {
    if (day >= from && day <= to ? inside : !inside) sum += hundredths(servings);
  }
  return sum;
}

/** The whole batches the plan's servings need: `ceil(planned / servings)`, so 4.00 / 4 is exactly 1. */
export const planBatchesOf = (plannedByDay: Record<string, number>, servings: number): number =>
  Math.ceil(totalServings(plannedByDay) / (servings * 100));

/**
 * Whether the person's batch count holds: the plan needs no more servings
 * than they saw, and none on a day of the list outside the days they saw.
 */
export function batchHolds(row: GroceryBatchRow, recipe: Pick<GroceryInputRecipe, "plannedByDay">): boolean {
  return (
    totalServings(recipe.plannedByDay) <= hundredths(row.seenPlanned) &&
    servingsIn(recipe.plannedByDay, row.seenFrom, row.seenTo, false) === 0
  );
}

/** A recipe on a line now: its raw amounts, one batch's amounts, and its planned servings. */
export interface LineSource {
  recipeId: string;
  steps: Steps;
  perBatch: Steps;
  servings: number;
  plannedByDay: Record<string, number>;
}

/**
 * What a tick or a removal keeps of what it saw: recipe ids in lower case, as
 * the list names them, and no recipe that gave the line no amounts. Such a
 * recipe cannot lapse a mark, and is judged as new to the line once it gives one.
 */
export const seenToKeep = (seen: GrocerySeen): GrocerySeen => ({
  ...seen,
  recipes: seen.recipes.filter((r) => r.amounts.length > 0).map((r) => ({ ...r, recipeId: r.recipeId.toLowerCase() })),
});

/**
 * What a line needs beyond what a tick or a removal saw, by unit, rounded as
 * the line reads. Empty when the mark holds. A recipe new to the line gives
 * its full need. A recipe with servings outside the days seen counts those
 * servings as their own whole batches. A drop never counts. For a whole unit,
 * the rounding surplus of what was seen is set only against the growth,
 * inside the days seen, of recipes already seen: never against a new recipe
 * or servings outside the days seen. A recipe seen with no amounts on the
 * line counts as not seen.
 */
export function moreToBuy(sources: LineSource[], seen: GrocerySeen): Steps {
  const seenBy = new Map(
    seenToKeep(seen).recipes.map((r) => [r.recipeId, new Map(r.amounts.map((a) => [keyOf(a.unit), a.steps]))]),
  );
  /** Needs the surplus never covers: c.3's x_new (recipes new to the line) plus x_outside (servings outside the days seen). */
  const uncovered: Steps = new Map();
  /** Growth inside the days seen of recipes already seen. */
  const growth: Steps = new Map();
  const put = (into: Steps, u: UnitKey, v: number) => into.set(u, (into.get(u) ?? 0) + v);
  for (const r of sources) {
    const s = seenBy.get(r.recipeId);
    const outside = s ? servingsIn(r.plannedByDay, seen.from, seen.to, false) : 0;
    const outsideBatches = Math.ceil(outside / (r.servings * 100));
    for (const [u, c] of r.steps) {
      if (!s) {
        put(uncovered, u, c);
        continue;
      }
      const forOutside = Math.min(c, outsideBatches * (r.perBatch.get(u) ?? 0));
      put(uncovered, u, forOutside);
      put(growth, u, Math.max(0, c - forOutside - (s.get(u) ?? 0)));
    }
  }
  const more: Steps = new Map();
  for (const u of new Set([...uncovered.keys(), ...growth.keys()])) {
    const n = uncovered.get(u) ?? 0;
    const g = growth.get(u) ?? 0;
    let m: number;
    if (isWhole(u)) {
      let seenSum = 0;
      for (const r of seenBy.values()) seenSum += r.get(u) ?? 0;
      const slack = wholeUp(seenSum) - seenSum;
      m = wholeUp(n + Math.max(0, g - slack));
    } else m = n + g;
    if (m > 0) more.set(u, m);
  }
  return more;
}

interface WorkLine {
  key: string;
  foodId: string | null;
  /** The plan's name: the food's in the person's language, or the first spelling of a name. */
  name: string;
  sources: (LineSource & { name: string })[];
  gramsTenths: number | null;
  labels: Map<UnitKey, string>;
}

/** Name in Finnish order, then a tie broken by `tie`. */
const byNameThen =
  <T extends { name: string }>(tie: (t: T) => string) =>
  (a: T, b: T) =>
    a.name.localeCompare(b.name, "fi") || (tie(a) < tie(b) ? -1 : tie(a) > tie(b) ? 1 : 0);
const byShownName = byNameThen<GroceryLine>((l) => l.key);

/** The grocery list the plan and what the person did come to. */
export function buildGroceryList(input: GroceryInput): GroceryList {
  const suggested = { from: input.today, to: addDays(input.today, 6) };
  const empty = { today: input.today, store: input.store, suggested, recipes: [], aisles: [], leftOff: [] };
  if (!input.list) return { ...empty, list: null };
  const { from, to } = input.list;

  const rows = new Map(input.batches.map((b) => [b.recipeId, b]));
  const recipes: GroceryRecipe[] = [];
  const lines = new Map<string, WorkLine>();
  const ordered = input.recipes
    .map((r) => ({
      ...r,
      plannedByDay: Object.fromEntries(
        Object.entries(r.plannedByDay).filter(([d, s]) => d >= from && d <= to && s > 0),
      ),
    }))
    .filter((r) => Object.keys(r.plannedByDay).length > 0)
    .sort(byNameThen((r) => r.id));

  for (const r of ordered) {
    const planned = totalServings(r.plannedByDay);
    const planBatches = planBatchesOf(r.plannedByDay, r.servings);
    const row = rows.get(r.id);
    const holds = row !== undefined && batchHolds(row, r);
    const batches = holds ? row.batches : planBatches;
    recipes.push({
      recipe: { id: r.id, name: r.name, deleted: r.deleted },
      servings: r.servings,
      planned: planned / 100,
      planBatches,
      batches,
      // The person's number, when it lapsed and differs from the plan's.
      setBefore: row && !holds && row.batches !== planBatches ? row.batches : null,
      buys: batches * r.servings,
    });
    if (batches === 0) continue;

    const mine = new Map<string, LineSource & { name: string }>();
    for (const l of r.lines) {
      const shop = shoppingOf(l);
      if (!shop) continue;
      const food = l.foodId === null ? null : input.foods.get(l.foodId);
      if (l.foodId !== null && !food) continue;
      let line = lines.get(shop.key);
      if (!line) {
        const name = food ? (input.language === "en" ? (food.nameEn ?? food.name) : food.name) : (l.name as string);
        line = { key: shop.key, foodId: l.foodId, name, sources: [], gramsTenths: null, labels: new Map() };
        lines.set(shop.key, line);
      }
      if (shop.gramsTenths !== null) line.gramsTenths = (line.gramsTenths ?? 0) + shop.gramsTenths * batches;
      if (l.portion && !l.portion.unit && l.portion.name) {
        const u = `portion:own:${groceryNameKey(l.portion.name)}`;
        if (!line.labels.has(u)) line.labels.set(u, l.portion.name);
      }
      let source = mine.get(shop.key);
      if (!source) {
        source = {
          recipeId: r.id,
          name: r.name,
          steps: new Map(),
          perBatch: new Map(),
          servings: r.servings,
          plannedByDay: r.plannedByDay,
        };
        mine.set(shop.key, source);
        line.sources.push(source);
      }
      add(source.perBatch, shop.steps);
      add(source.steps, shop.steps, batches);
    }
  }

  const choices = new Map(input.choices.map((c) => [c.key, c.choice]));
  const marks = new Map(input.marks.map((m) => [m.key, m]));
  const aisles = new Map<GroceryAisle, GroceryLine[]>();
  const leftOff: GroceryLine[] = [];
  const place = (line: GroceryLine) => {
    const held = aisles.get(line.aisle);
    if (held) held.push(line);
    else aisles.set(line.aisle, [line]);
  };

  for (const w of lines.values()) {
    const mark = marks.get(w.key);
    const need: Steps = new Map();
    for (const s of w.sources) add(need, s.steps);
    for (const [u, s] of need) if (isWhole(u)) need.set(u, wholeUp(s));
    const more = mark?.state && mark.seen ? moreToBuy(w.sources, mark.seen) : new Map<UnitKey, number>();
    const lapsed = more.size > 0;
    const food = w.foodId === null ? null : input.foods.get(w.foodId)!;
    const choice = choices.get(w.key);
    const aisle: GroceryAisle =
      choice && choice !== "off"
        ? choice
        : food
          ? food.source === "fineli"
            ? fineliAisle(food.type, food.process, food.igClass, food.fuClass)
            : "other"
          : "pantry";
    const searchWords = searchWordsOf({
      ownName: mark?.ownName ?? null,
      source: food?.source ?? null,
      name: food ? food.name : w.name,
    });
    const line: GroceryLine = {
      key: w.key,
      kind: food ? "food" : "named",
      name: mark?.ownName ?? w.name,
      foodId: w.foodId,
      need: { amounts: amountsOf(need, w.labels), gramsTenths: w.gramsTenths },
      more: lapsed ? { amounts: amountsOf(more, w.labels) } : null,
      own: { name: mark?.ownName ?? null, amount: mark?.ownAmount ?? null },
      aisle,
      ticked: mark?.state === "ticked" && !lapsed,
      sources: w.sources.map((s) => ({ id: s.recipeId, name: s.name, amounts: amountsOf(s.steps, w.labels) })),
      searchWords,
      storeUrl: storeSearchUrl(input.store, searchWords),
    };
    if (choice === "off") leftOff.push(line);
    else if (mark?.state === "removed" && !lapsed) continue;
    else place(line);
  }

  for (const item of input.items) {
    const key = `h:${item.id}`;
    const mark = marks.get(key);
    place({
      key,
      kind: "item",
      name: item.name,
      foodId: null,
      need: { amounts: [], gramsTenths: null },
      more: null,
      own: { name: null, amount: item.amount },
      aisle: item.aisle,
      ticked: mark?.state === "ticked",
      sources: [],
      searchWords: item.name,
      storeUrl: storeSearchUrl(input.store, item.name),
    });
  }

  return {
    ...empty,
    list: { id: input.list.id, from, to },
    recipes,
    aisles: GROCERY_AISLES.filter((a) => aisles.has(a)).map((a) => ({
      aisle: a,
      lines: aisles.get(a)!.sort(byShownName),
    })),
    leftOff: leftOff.sort(byShownName),
  };
}
