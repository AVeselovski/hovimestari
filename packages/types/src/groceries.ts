import { z } from "zod";
import { IsoDateSchema } from "./dates.js";
import { daysBetween } from "./days.js";
import type { FoodSource } from "./foods.js";
import { hasAtMostDecimals } from "./numbers.js";

// The grocery list's constants, keys and shapes, and the small rules that
// name a line: its name key, its aisle from Fineli's classes, its search
// words and its store link. The rule that builds the list is in
// groceryList.ts.

/** The aisles, in the walking order of an S-kaupat shop. */
export const GROCERY_AISLES = [
  "produce",
  "bakery",
  "meat-fish",
  "dairy",
  "frozen",
  "pantry",
  "drinks",
  "other",
] as const;
/** What a person can choose for a food or a name: an aisle, or to leave it off their lists. */
export const GROCERY_CHOICES = [...GROCERY_AISLES, "off"] as const;
/** The stores a list can link to, or none. */
export const GROCERY_STORES = ["s_kaupat", "none"] as const;
/** The most days a list covers. */
export const MAX_GROCERY_DAYS = 14;
/** The most batches of one recipe. */
export const MAX_GROCERY_BATCHES = 100;
/** The most items of their own a person adds to one list. */
export const MAX_GROCERY_ITEMS = 100;
/** The longest name of a line or an item, in characters. */
export const MAX_GROCERY_NAME_LENGTH = 80;
/** The longest amount words of a line or an item, in characters. */
export const MAX_GROCERY_AMOUNT_LENGTH = 40;
/** The most marks (ticks, removals, own names and amounts) one list holds. */
export const MAX_GROCERY_MARKS = 500;

/** A lower-case UUID in its canonical shape, as Postgres writes one. */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
/**
 * A line's key: `f:<food id>` for a food, `n:<name key>` for a line not
 * counted, `h:<item id>` for an item added by hand. The database's CHECKs use
 * the same pattern. With the flags of `groceryKeyRegex` it means the same in
 * JavaScript as in Postgres: `.` matches any character, and lengths count
 * characters, not UTF-16 units.
 */
export const GROCERY_LINE_KEY_PATTERN = `^(f:${UUID}|h:${UUID}|n:.{1,80})$`;
/** The key of a choice: a food or a name, never an item. */
export const GROCERY_CHOICE_KEY_PATTERN = `^(f:${UUID}|n:.{1,80})$`;
/** A key pattern as JavaScript reads it the way Postgres does. */
export const groceryKeyRegex = (pattern: string): RegExp => new RegExp(pattern, "su");

export const GroceryKeySchema = z.string().regex(groceryKeyRegex(GROCERY_LINE_KEY_PATTERN));
export const GroceryChoiceKeySchema = z.string().regex(groceryKeyRegex(GROCERY_CHOICE_KEY_PATTERN));
export const GroceryNameSchema = z
  .string({ error: "grocery_name_required" })
  .trim()
  .min(1, { error: "grocery_name_required" })
  .max(MAX_GROCERY_NAME_LENGTH, { error: "grocery_name_too_long" });
export const GroceryAmountTextSchema = z
  .string({ error: "invalid_request" })
  .trim()
  .min(1, { error: "invalid_request" })
  .max(MAX_GROCERY_AMOUNT_LENGTH, { error: "grocery_amount_too_long" });

export const GroceryAisleSchema = z.enum(GROCERY_AISLES);
export const GroceryChoiceSchema = z.enum(GROCERY_CHOICES);
export const GroceryStoreSchema = z.enum(GROCERY_STORES);

/** The Fineli portions that keep their own unit on a list. Decilitres and spoons convert to ml, tbsp and tsp. */
export const GROCERY_FINELI_UNITS = ["KPL_S", "KPL_M", "KPL_L", "KPL_VALM", "PORTS", "PORTM", "PORTL"] as const;
/** The units an amount on a list adds in, besides portions, in the order a line lists them. */
export const GROCERY_UNITS = [
  "g",
  "ml",
  "tbsp",
  "tsp",
  "pinch",
  "handful",
  "piece",
  "clove",
  "slice",
  "can",
  "pack",
  "jar",
  "bunch",
] as const;

/** One unit's amount, in the integer step its unit adds in. */
export const GroceryAmountSchema = z.object({
  unit: z.union([
    z.enum(GROCERY_UNITS),
    z.object({ fineliUnit: z.enum(GROCERY_FINELI_UNITS) }),
    z.object({ ownPortion: z.string().min(1).max(80) }),
  ]),
  /** Tenths for g, hundredths for every other unit. In `need` and `more`, a whole unit is already rounded up. In `sources` and `seen`, raw. */
  steps: z.number().int().nonnegative(),
});

/** What a line reads: its amounts side by side and, for a food, its grams in all, in tenths. */
export const GroceryAmountsSchema = z.object({
  amounts: z.array(GroceryAmountSchema).max(20),
  gramsTenths: z.number().int().nonnegative().nullable(),
});

/** Days a list can cover: the last on or after the first, and at most MAX_GROCERY_DAYS of them. */
const isListSpan = (d: { from: string; to: string }) => d.to >= d.from && daysBetween(d.from, d.to) < MAX_GROCERY_DAYS;

/** The most recipes one `seen` holds. Recipes that give a line no amounts are left out of it. */
export const MAX_GROCERY_SEEN_RECIPES = 200;

/**
 * What a tick or a removal saw: the list's days, and each recipe's raw
 * amounts on the line as the device showed them. A recipe with no amounts on
 * the line may be left out: it is judged as new to the line either way.
 */
export const GrocerySeenSchema = z
  .object({
    from: IsoDateSchema,
    to: IsoDateSchema,
    recipes: z
      .array(z.object({ recipeId: z.uuid(), amounts: z.array(GroceryAmountSchema).max(20) }))
      .max(MAX_GROCERY_SEEN_RECIPES),
  })
  .refine(isListSpan, { when: (payload) => payload.issues.length === 0 });

export const GroceryLineSchema = z.object({
  key: GroceryKeySchema,
  kind: z.enum(["food", "named", "item"]),
  name: z.string(),
  foodId: z.uuid().nullable(),
  /** From the plan. Empty for an item. */
  need: GroceryAmountsSchema,
  /** What is still to buy when a tick or a removal lapsed, rounded as the line reads. Null otherwise. */
  more: z.object({ amounts: z.array(GroceryAmountSchema).max(20) }).nullable(),
  own: z.object({ name: z.string().nullable(), amount: z.string().nullable() }),
  aisle: GroceryAisleSchema,
  ticked: z.boolean(),
  /** Each recipe's raw amounts on this line: what the device sends back as `seen`. */
  sources: z.array(z.object({ id: z.uuid(), name: z.string(), amounts: z.array(GroceryAmountSchema).max(20) })),
  searchWords: z.string(),
  storeUrl: z.custom<`https://${string}`>((v) => typeof v === "string" && v.startsWith("https://")).nullable(),
});

export const GroceryRecipeSchema = z.object({
  recipe: z.object({ id: z.uuid(), name: z.string(), deleted: z.boolean() }),
  /** The recipe's own servings. */
  servings: z.number().int(),
  /** Servings planned on the list's days, two decimals. */
  planned: z.number(),
  planBatches: z.number().int(),
  /** The count in use. */
  batches: z.number().int(),
  /** The person's number, when the plan needs more than they saw. */
  setBefore: z.number().int().nullable(),
  buys: z.number().int(),
});

export const GroceryListSchema = z.object({
  today: IsoDateSchema,
  store: GroceryStoreSchema,
  list: z.object({ id: z.uuid(), from: IsoDateSchema, to: IsoDateSchema }).nullable(),
  /** The days a new list starts on: today and the six after it. */
  suggested: z.object({ from: IsoDateSchema, to: IsoDateSchema }),
  recipes: z.array(GroceryRecipeSchema),
  aisles: z.array(z.object({ aisle: GroceryAisleSchema, lines: z.array(GroceryLineSchema) })),
  /** Lines of this list the person left off their lists, by name. */
  leftOff: z.array(GroceryLineSchema),
});

/** `PUT /groceries/list`: the list's days. `ifList` is the list the device showed, or null for none. */
export const GroceryDaysBodySchema = z
  .object({ id: z.uuid(), ifList: z.uuid().nullable(), from: IsoDateSchema, to: IsoDateSchema })
  .refine(isListSpan, {
    error: "grocery_days_invalid",
    when: (payload) => payload.issues.length === 0,
  });

/** The most servings a batch count can have seen: what its column, numeric(7,2), holds. */
const MAX_SEEN_PLANNED = 99999.99;

/** `PUT /groceries/list/:id/batches`: the person's count, with the servings and days they saw. */
export const GroceryBatchesBodySchema = z.object({
  recipeId: z.uuid(),
  batches: z.number().int().min(0).max(MAX_GROCERY_BATCHES),
  seen: z
    .object({
      planned: z.number().refine((v) => v > 0 && v <= MAX_SEEN_PLANNED && hasAtMostDecimals(v, 2)),
      from: IsoDateSchema,
      to: IsoDateSchema,
    })
    .refine(isListSpan, { when: (payload) => payload.issues.length === 0 }),
});

/** The most lines one tick or removal names. */
export const MAX_GROCERY_LINES = 100;

/** The lines of a tick or a removal: 1 to 100, each key once. The assistant's tools build theirs from it too. */
export const groceryLinesSchema = <L extends z.ZodType<{ key: string }>>(line: L) =>
  z
    .array(line)
    .min(1)
    .max(MAX_GROCERY_LINES)
    .refine((lines) => new Set(lines.map((l) => l.key)).size === lines.length, { error: "Give each key once." });

const SeenLines = groceryLinesSchema(z.object({ key: GroceryKeySchema, seen: GrocerySeenSchema.optional() }));

/** `PUT /groceries/list/:id/ticks`. A tick carries what it saw. */
export const GroceryTicksBodySchema = z
  .object({ ticked: z.boolean(), lines: SeenLines })
  .refine((b) => !b.ticked || b.lines.every((l) => l.seen !== undefined));

/** `PUT /groceries/list/:id/removals`. A removal carries what it saw. An item is put back by adding it again. */
export const GroceryRemovalsBodySchema = z
  .object({ removed: z.boolean(), lines: SeenLines })
  .refine((b) =>
    b.removed ? b.lines.every((l) => l.seen !== undefined) : b.lines.every((l) => !l.key.startsWith("h:")),
  );

/** `POST /groceries/list/:id/items`. The client chooses the id, so a repeated add applies once. */
export const GroceryItemBodySchema = z.object({
  id: z.uuid(),
  name: GroceryNameSchema,
  amount: GroceryAmountTextSchema.nullable(),
  aisle: GroceryAisleSchema,
});

/** `PATCH /groceries/list/:id/lines`. Null puts back the plan's name or amount. */
export const GroceryLineChangeBodySchema = z
  .object({
    key: GroceryKeySchema,
    name: GroceryNameSchema.nullable().optional(),
    amount: GroceryAmountTextSchema.nullable().optional(),
    aisle: GroceryAisleSchema.optional(),
    leftOff: z.boolean().optional(),
  })
  .refine(
    (b) =>
      (b.name !== undefined || b.amount !== undefined || b.aisle !== undefined || b.leftOff !== undefined) &&
      !(b.aisle !== undefined && b.leftOff === true) &&
      !(b.leftOff !== undefined && b.key.startsWith("h:")),
    { when: (payload) => payload.issues.length === 0 },
  );

/**
 * What makes a name the same line: Unicode NFC, trimmed, runs of white space
 * as one space, lower case in Finnish. Accents stay: "Häät" and "Haat" are
 * two lines.
 */
export const groceryNameKey = (name: string): string =>
  name.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("fi");

// ---------------------------------------------------------------------------
// Aisles from Fineli's classes. A FOOD takes its aisle from its ingredient
// class (IGCLASS), a DISH from its use class (FUCLASS).
// ---------------------------------------------------------------------------

type Aisle = (typeof GROCERY_AISLES)[number];

/** Fineli's ingredient classes, by aisle. A class not listed is Other. */
export const FINELI_INGREDIENT_AISLES: Readonly<Record<Exclude<Aisle, "other">, readonly string[]>> = {
  produce: [
    "APPLE",
    "CITRUS",
    "FRUITOTH",
    "BERRY",
    "VEGLEAF",
    "VEGFRU",
    "CABBAGE",
    "VEGONI",
    "ROOT",
    "MUSHRO",
    "POTATO",
  ],
  bakery: ["BRHARD"],
  "meat-fish": [
    "FISH",
    "FISHPROD",
    "SHELLFIS",
    "BEEF",
    "PORK",
    "LAMM",
    "POULTRY",
    "SAUSAGE",
    "MEATPROD",
    "GAME",
    "OFFAL",
  ],
  dairy: ["MILK", "SMILK", "CHEESE", "CREAM", "MILKOTH", "BUTTMIX", "FATVEG", "FATLVEG", "EGG", "EGGOTH", "SOYAPROD"],
  frozen: ["ICECREAM"],
  pantry: [
    "FRUITCAN",
    "VEGCANN",
    "PEABEAN",
    "NUTSEED",
    "POTAPROD",
    "WHEAT",
    "RYE",
    "OATBAR",
    "PASTA",
    "RICE",
    "CEROTH",
    "BISCUIT",
    "STARCH",
    "OIL",
    "FATHARD",
    "FATOTH",
    "FATANIM",
    "SUGARSYR",
    "SWEET",
    "CHOCOLAT",
    "SUGAROTH",
    "HERB",
    "FLAVSEED",
    "FLAVSAUC",
    "SALT",
    "SWEAGE",
    "INGRMIS",
    "SNACK",
  ],
  drinks: ["JUICE", "FBDRINK", "COFFEE", "TEA", "WATER", "SDRINK", "BEER", "WINE", "SPIRIT", "ALCOTH"],
};

/** Fineli's use classes for a DISH, by aisle. A class not listed is Other. */
export const FINELI_USE_AISLES: Readonly<Record<Exclude<Aisle, "other">, readonly string[]>> = {
  produce: ["POTACOOK", "VEGPOT", "VEGFRESH", "FRUFRESH", "BERFRESH"],
  bakery: ["BAKSALT", "BAKSWEET", "BRMIX", "BRRYE", "BRWHITE", "BUN", "CERPR", "PIZZA", "SANDWICH"],
  "meat-fish": ["MSTEAK", "POULTDI", "MINCMED", "SAUSAGE", "OFFALDI", "FISH", "FISHPROD"],
  dairy: ["CHEESHAR", "CHEESOFT", "MILKFF", "MILKHF", "MILKLF", "MILKPUDD", "FATPROD", "FATSAUCE", "EGGMIX"],
  frozen: ["ICECREAM"],
  pantry: [
    "BISCUIT",
    "CERBRKF",
    "PASTAADD",
    "RICEADD",
    "PORR",
    "JAM",
    "SPISAUCE",
    "SNACK",
    "DRESSING",
    "SUGADD",
    "SWEET",
    "MEATSOUP",
    "VEGSOUP",
    "FISHSOUP",
    "VEGCANN",
  ],
  drinks: ["DRJUICE", "FRUBJUIC", "VEGJUICE", "ALCOTH"],
};

const aisleIndex = (table: typeof FINELI_INGREDIENT_AISLES) =>
  new Map(Object.entries(table).flatMap(([aisle, classes]) => classes.map((c) => [c, aisle as Aisle])));
const BY_INGREDIENT_CLASS = aisleIndex(FINELI_INGREDIENT_AISLES);
const BY_USE_CLASS = aisleIndex(FINELI_USE_AISLES);
/** Fineli's processes that keep fruit and vegetables on a shelf: dried, canned, salted and soured. */
const SHELF_PROCESSES: ReadonlySet<string> = new Set(["DRIE", "CANN", "SALT", "SOUR"]);

/**
 * The aisle a Fineli food's classes give. A frozen food is in Frozen. Dried,
 * canned, salted or soured fruit and vegetables are in Pantry. A pulse is in
 * Fruit and vegetables raw, and in Pantry otherwise.
 */
export function fineliAisle(
  type: string | null,
  process: string | null,
  igClass: string | null,
  fuClass: string | null,
): Aisle {
  const base = (type === "DISH" ? BY_USE_CLASS.get(fuClass ?? "") : BY_INGREDIENT_CLASS.get(igClass ?? "")) ?? "other";
  if (process === "FROZ") return "frozen";
  if (type !== "DISH" && igClass === "PEABEAN") return process === "RAW" ? "produce" : "pantry";
  if (base === "produce" && SHELF_PROCESSES.has(process ?? "")) return "pantry";
  return base;
}

// ---------------------------------------------------------------------------
// Search words and the store link.
// ---------------------------------------------------------------------------

/** Fineli's archived mark at the start of a name, with the space after it. */
const ARCHIVED = /^\(arc\)\s*/i;

/**
 * The short word a shop's search finds a Fineli food by, from its Finnish
 * name: the first part before ", " without the word "keskiarvo". When the next
 * part is one word that ends in the first part's last word, that word
 * instead: "Jauho, vehnäjauho" gives "vehnäjauho".
 */
export function fineliSearchWords(name: string): string {
  const parts = name.replace(ARCHIVED, "").split(", ");
  const first = parts[0]
    .split(/\s+/)
    .filter((word) => word.toLocaleLowerCase("fi") !== "keskiarvo")
    .join(" ")
    .trim();
  if (!first) return name.trim();
  const next = parts[1]?.trim();
  const last = first.split(" ").at(-1)!.toLocaleLowerCase("fi");
  if (next && !/\s/.test(next) && next.toLocaleLowerCase("fi").endsWith(last)) return next;
  return first;
}

/** The words a line's store link searches for: the person's own name, a Fineli food's short word, or the name as it is. */
export function searchWordsOf(line: { ownName: string | null; source: FoodSource | null; name: string }): string {
  if (line.ownName) return line.ownName;
  return line.source === "fineli" ? fineliSearchWords(line.name) : line.name;
}

/** The chosen store's own search for `words`, or null when the person chose no store links. */
export function storeSearchUrl(store: GroceryStore, words: string): `https://${string}` | null {
  if (store === "none") return null;
  return `https://www.s-kaupat.fi/hakutulokset?${new URLSearchParams({ queryString: words }).toString()}`;
}

export type GroceryAisle = z.infer<typeof GroceryAisleSchema>;
export type GroceryChoice = z.infer<typeof GroceryChoiceSchema>;
export type GroceryStore = z.infer<typeof GroceryStoreSchema>;
export type GroceryUnit = (typeof GROCERY_UNITS)[number];
export type GroceryFineliUnit = (typeof GROCERY_FINELI_UNITS)[number];
export type GroceryAmount = z.infer<typeof GroceryAmountSchema>;
export type GroceryAmounts = z.infer<typeof GroceryAmountsSchema>;
export type GrocerySeen = z.infer<typeof GrocerySeenSchema>;
export type GroceryLine = z.infer<typeof GroceryLineSchema>;
export type GroceryRecipe = z.infer<typeof GroceryRecipeSchema>;
export type GroceryList = z.infer<typeof GroceryListSchema>;
export type GroceryDaysBody = z.infer<typeof GroceryDaysBodySchema>;
export type GroceryBatchesBody = z.infer<typeof GroceryBatchesBodySchema>;
export type GroceryTicksBody = z.infer<typeof GroceryTicksBodySchema>;
export type GroceryRemovalsBody = z.infer<typeof GroceryRemovalsBodySchema>;
export type GroceryItemBody = z.infer<typeof GroceryItemBodySchema>;
export type GroceryLineChangeBody = z.infer<typeof GroceryLineChangeBodySchema>;
