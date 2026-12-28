import { z } from "zod";
import { IsoDateSchema } from "./dates.js";
import { ENTRY_KINDS, ENTRY_STATUSES } from "./entries.js";
import { FiguresSchema } from "./figures.js";
import { FINELI_PORTION_UNITS } from "./foods.js";
import { GroceryAisleSchema } from "./groceries.js";
import { ListLeftOutSchema } from "./listLeftOut.js";
import { INGREDIENT_UNITS } from "./recipes.js";
import { TargetRangesSchema } from "./targets.js";

/**
 * Every kind of change an assistant can make, as the record names it. The
 * CHECK on `assistant_changes.action` lists the same values.
 */
export const ASSISTANT_CHANGE_ACTIONS = [
  "entry.added",
  "entry.changed",
  "entries.marked",
  "entries.copied",
  "entries.removed",
  "entry.restored",
  "food.created",
  "food.changed",
  "portion.added",
  "portion.changed",
  "favourite.set",
  "favourite.unset",
  "saved_meal.created",
  "saved_meal.changed",
  "saved_meal.archived",
  "saved_meal.restored",
  "saved_meal.favourite_set",
  "saved_meal.favourite_unset",
  "targets.set",
  "targets.removed",
  "deletion.requested",
  "recipe.created",
  "recipe.changed",
  "recipe.archived",
  "recipe.restored",
  "recipe.favourite_set",
  "recipe.favourite_unset",
  "cook.logged",
  "grocery_list.days_set",
  "grocery_list.cleared",
  "grocery_list.batches_set",
  "grocery_list.ticks_set",
  "grocery_list.item_added",
  "grocery_list.line_changed",
  "grocery_list.lines_removed",
  "entries.planned",
  "list_left_out.set",
  "cook.changed",
  "days.untracked_set",
] as const;

export const AssistantChangeActionSchema = z.enum(ASSISTANT_CHANGE_ACTIONS);

/** The statuses a deletion request can read as. */
export const DELETION_STATUSES = ["pending", "approved", "declined", "gone", "withdrawn", "expired"] as const;

/**
 * An entry in a change's summary, with the values the answer had. A food's
 * amount is its grams, or a count of a portion with the portion's label and
 * the grams it came to. A saved meal's is its count, a recipe's its
 * servings, with `asMade` true when the servings come from a logged batch.
 * Rows recorded before cooks existed have no `asMade`. An estimate has
 * none.
 * The portion form is listed first, because a union takes the first form
 * that fits and would read a portion amount as grams alone.
 *
 * `portionLabel` is the portion's own name, else its Fineli unit's code.
 * `portionUnit` is the Fineli unit's code, or null for a portion of the
 * person's own, so a reader names the portion as the Day tab does. Rows
 * recorded before it was added have no `portionUnit`.
 */
export const AssistantEntryLineSchema = z.object({
  name: z.string(),
  date: IsoDateSchema,
  status: z.enum(ENTRY_STATUSES),
  kind: z.enum(ENTRY_KINDS),
  amount: z
    .union([
      z.object({
        portionLabel: z.string(),
        portionUnit: z.enum(FINELI_PORTION_UNITS).nullable().optional(),
        count: z.number(),
        grams: z.number(),
      }),
      z.object({ grams: z.number() }),
      z.object({ servings: z.number(), asMade: z.boolean().optional() }),
      z.object({ count: z.number() }),
    ])
    .nullable(),
  figures: FiguresSchema,
});

/** One field a change set, from its value before to its value after. */
export const AssistantFieldChangeSchema = z.object({
  field: z.enum([
    "date",
    "status",
    "amount",
    "name",
    "figures",
    "note",
    "per100g",
    "barcode",
    "grams",
    "source",
    "description",
  ]),
  from: z.unknown(),
  to: z.unknown(),
});

/** A recipe line the record names whole: its food's name, or its own when it does not count, and its grams when it counts. */
export const RecipeLineRecordSchema = z.object({ name: z.string(), grams: z.number().nullable() });

/** A value before and after. The record holds one only when the two differ. */
const fromTo = <T extends z.ZodType>(value: T) => z.object({ from: value, to: value });

/** How a piece of text changed, its words left out: notes run long. */
export const TextChangeSchema = z.enum(["added", "changed", "removed"]);

/**
 * A line an edit kept, by its id, and what about it changed. `name` is the
 * line's name after the edit. Each other key is there only when that part
 * changed: `food` the food it points at (its name before), `grams`, the
 * portion and its count, the amount as written, and the note. A line whose
 * change none of them shows, such as another portion of the same name and
 * count, has none.
 */
export const RecipeLineChangeSchema = z.object({
  name: z.string(),
  food: z.object({ from: z.string() }).optional(),
  grams: fromTo(z.number().nullable()).optional(),
  portion: fromTo(
    z
      .object({ count: z.number(), unit: z.enum(FINELI_PORTION_UNITS).nullable(), name: z.string().nullable() })
      .nullable(),
  ).optional(),
  written: fromTo(z.object({ amount: z.number(), unit: z.enum(INGREDIENT_UNITS) }).nullable()).optional(),
  note: TextChangeSchema.optional(),
});

/**
 * One field of a recipe a change set. `from` is null on a create. The lines
 * are the ones added, removed and changed, and whether the kept ones moved:
 * a create adds them all. Lines are matched by id. The method is compared by
 * its steps' text: its count of steps before and after, how many steps
 * were added and how many removed, the numbers, from 1 as in the method
 * after, of the steps reworded in place, and whether the steps both sides
 * hold moved. A create adds every step. The notes say only how they changed.
 */
/** The lines a change set: the ones added, removed and changed, and whether the kept ones moved. */
export const RecipeLinesChangeSchema = z.object({
  field: z.literal("lines"),
  added: z.array(RecipeLineRecordSchema),
  removed: z.array(RecipeLineRecordSchema),
  changed: z.array(RecipeLineChangeSchema),
  reordered: z.boolean(),
});

export const RecipeFieldChangeSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("name"), from: z.string(), to: z.string() }),
  z.object({ field: z.literal("servings"), from: z.number().int().nullable(), to: z.number().int() }),
  z.object({ field: z.literal("time"), from: z.number().int().nullable(), to: z.number().int().nullable() }),
  RecipeLinesChangeSchema,
  z.object({
    field: z.literal("steps"),
    from: z.number().int().nonnegative().nullable(),
    to: z.number().int().nonnegative(),
    added: z.number().int().nonnegative(),
    removed: z.number().int().nonnegative(),
    changed: z.array(z.number().int().positive()),
    reordered: z.boolean(),
  }),
  z.object({ field: z.literal("notes"), change: TextChangeSchema }),
  z.object({ field: z.literal("tags"), from: z.array(z.string()).nullable(), to: z.array(z.string()) }),
]);

/**
 * What a logged batch changed from its recipe, as `cookDiff` counts
 * a change: the servings it gave beside the recipe's, and its lines, a recipe
 * line it left out under `removed`. A line is changed only in its food, its
 * grams, its amount as written or its name. Its parts read as a recipe
 * line's change. A changed line holds no note: a note is never a change of a
 * batch, so the record's type has no place for one.
 */
export const CookLinesChangeSchema = RecipeLinesChangeSchema.extend({
  changed: z.array(RecipeLineChangeSchema.omit({ note: true })),
});

export const CookFieldChangeSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("servings"), from: z.number().int(), to: z.number().int() }),
  CookLinesChangeSchema,
]);

/**
 * What an edit of one entry's batch changed, from the batch as it was: the
 * day it was made, the servings it gave and its lines, matched by the ids the
 * lines were sent with, so a line is the same line when the entry got a batch
 * of its own. A line's note is a change here, since the batch stores it.
 */
export const CookEditFieldChangeSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("date"), from: IsoDateSchema, to: IsoDateSchema }),
  z.object({ field: z.literal("servings"), from: z.number().int(), to: z.number().int() }),
  RecipeLinesChangeSchema,
]);

/** An entry a batch fed: `attached` when it was already on its day and the batch took it, false when the batch added it. */
export const CookEntryLineSchema = AssistantEntryLineSchema.extend({ attached: z.boolean() });

/** A grocery list's days, as the record names them. */
const GroceryDaysRecordSchema = z.object({ from: IsoDateSchema, to: IsoDateSchema });

/**
 * One part of a grocery line a change set, from before to after. A name is
 * the name the line showed. An amount is the person's own words, null for
 * the plan's amount on a line of the plan and for no amount on an item.
 * `leftOff` is whether the food or name is left off the person's lists.
 */
export const GroceryLineFieldChangeSchema = z.discriminatedUnion("field", [
  z.object({ field: z.literal("name"), from: z.string(), to: z.string() }),
  z.object({ field: z.literal("amount"), from: z.string().nullable(), to: z.string().nullable() }),
  z.object({ field: z.literal("aisle"), from: GroceryAisleSchema, to: GroceryAisleSchema }),
  z.object({ field: z.literal("leftOff"), from: z.boolean(), to: z.boolean() }),
]);

const grocery = <C extends string, F extends z.ZodRawShape>(change: C, fields: F) =>
  z.object({ entity: z.literal("grocery_list"), change: z.literal(change), ...fields });

/**
 * A change to the grocery list, one form per action, each read from the
 * list before and after the change. Lines are named as the list showed them.
 */
export const GroceryChangeSummarySchema = z.discriminatedUnion("change", [
  // grocery_list.days_set: the days now and the days before, null when there
  // was no list. `started` when a new list began, in place of the one
  // before when there was one.
  grocery("days", {
    days: GroceryDaysRecordSchema,
    before: GroceryDaysRecordSchema.nullable(),
    started: z.boolean(),
  }),
  // grocery_list.cleared: the days of the list cleared.
  grocery("cleared", { days: GroceryDaysRecordSchema }),
  // grocery_list.batches_set: a recipe's batches in use, before and after.
  grocery("batches", {
    recipeName: z.string(),
    from: z.number().int().nonnegative(),
    to: z.number().int().nonnegative(),
  }),
  // grocery_list.ticks_set: the lines that now read ticked, or unticked.
  grocery("ticks", { ticked: z.boolean(), lines: z.array(z.string()) }),
  // grocery_list.item_added
  grocery("item", { name: z.string(), amount: z.string().nullable(), aisle: GroceryAisleSchema }),
  // grocery_list.line_changed: the line by the name it showed before, and
  // `item` for an item the person added rather than a line of the plan.
  grocery("line", { name: z.string(), item: z.boolean(), changes: z.array(GroceryLineFieldChangeSchema) }),
  // grocery_list.lines_removed: the lines that left the list.
  grocery("removed", { lines: z.array(z.string()) }),
]);

/**
 * What a person needs to read one line of the record. Values as the change's
 * answer had them, never a value the record computes. Names are data.
 */
export const AssistantChangeSummarySchema = z.discriminatedUnion("entity", [
  // entry.added, entry.changed, entry.restored
  z.object({
    entity: z.literal("entry"),
    entry: AssistantEntryLineSchema,
    changes: z.array(AssistantFieldChangeSchema),
  }),
  // entries.marked, entries.copied, entries.removed, entries.planned
  z.object({
    entity: z.literal("entries"),
    entries: z.array(AssistantEntryLineSchema),
    toDate: IsoDateSchema.nullable(),
  }),
  // food, portion, favourite. `portion`, for portion.changed only: the
  // portion's name after the change. Rows recorded before it was added have none.
  z.object({
    entity: z.literal("food"),
    name: z.string(),
    portion: z.string().optional(),
    changes: z.array(AssistantFieldChangeSchema),
  }),
  // saved_meal.created, .changed, .archived, .restored, .favourite_set, .favourite_unset
  z.object({ entity: z.literal("saved_meal"), name: z.string(), changes: z.array(AssistantFieldChangeSchema) }),
  // recipe.created, recipe.changed, recipe.archived, recipe.restored, recipe.favourite_set, recipe.favourite_unset
  // `fromCook`, on a recipe saved from a batch only: the batch's recipe and the day it was made.
  z.object({
    entity: z.literal("recipe"),
    name: z.string(),
    changes: z.array(RecipeFieldChangeSchema),
    fromCook: z.object({ recipeName: z.string(), date: IsoDateSchema }).optional(),
  }),
  // cook.logged: the batch, the day it was made and the servings it gave,
  // what differs from its recipe as the recipe was then, the names of the
  // lines it wrote a note of its own on, and the entries it fed.
  z.object({
    entity: z.literal("cook"),
    recipeName: z.string(),
    date: IsoDateSchema,
    servings: z.number().int(),
    changes: z.array(CookFieldChangeSchema),
    lineNotes: z.array(z.string()),
    entries: z.array(CookEntryLineSchema),
  }),
  // cook.changed: the entry's batch as it is after the change, the day it was
  // made, what changed from the batch as it was, and in `entries` the one
  // entry it changed, with its figures after. A row recorded while a change
  // reached every entry from the batch lists them all.
  z.object({
    entity: z.literal("cook_change"),
    recipeName: z.string(),
    date: IsoDateSchema,
    changes: z.array(CookEditFieldChangeSchema),
    entries: z.array(AssistantEntryLineSchema),
  }),
  z.object({
    entity: z.literal("targets"),
    effectiveFrom: IsoDateSchema,
    before: TargetRangesSchema.nullable(),
    after: TargetRangesSchema.nullable(),
  }),
  z.object({
    entity: z.literal("deletion"),
    requestId: z.uuid(),
    kind: z.enum(["own_food", "saved_meal"]),
    name: z.string(),
  }),
  GroceryChangeSummarySchema,
  // list_left_out.set: what the gap's list left out before the change and after it.
  z.object({ entity: z.literal("list_left_out"), before: ListLeftOutSchema, after: ListLeftOutSchema }),
  // days.untracked_set: the dates whose mark changed, and what it was set to.
  z.object({ entity: z.literal("days"), untracked: z.boolean(), dates: z.array(IsoDateSchema).min(1) }),
]);

/** One change in the record, as a person reads it. The ids it touched stay out: only a replay reads them. */
export const AssistantChangeSchema = z.object({
  id: z.uuid(),
  action: AssistantChangeActionSchema,
  at: z.iso.datetime(),
  connectionName: z.string(),
  summary: AssistantChangeSummarySchema,
  /** For deletion.requested only: the request's status now. */
  deletionStatus: z.enum(DELETION_STATUSES).nullable(),
});

/** The changes a page answers when the request names no limit. */
export const DEFAULT_CHANGE_PAGE_SIZE = 50;

/** The most changes one page answers. */
export const MAX_CHANGE_PAGE_SIZE = 100;

/**
 * `GET /connections/:id/changes`. `cursor` is the `nextCursor` of the page
 * before, or left out for the newest page. It is opaque: a client passes it
 * back as it came.
 */
export const AssistantChangePageQuerySchema = z.object({
  cursor: z.string().optional(),
  limit: z.coerce.number().int().min(1).max(MAX_CHANGE_PAGE_SIZE).default(DEFAULT_CHANGE_PAGE_SIZE),
});

/**
 * One page of a connection's record, newest first. `nextCursor` reads the
 * page after this one, and is null on the last page.
 */
export const AssistantChangePageSchema = z.object({
  changes: z.array(AssistantChangeSchema),
  nextCursor: z.string().nullable(),
});

export type AssistantChangeAction = z.infer<typeof AssistantChangeActionSchema>;
export type AssistantEntryLine = z.infer<typeof AssistantEntryLineSchema>;
export type AssistantFieldChange = z.infer<typeof AssistantFieldChangeSchema>;
export type RecipeLineRecord = z.infer<typeof RecipeLineRecordSchema>;
export type RecipeLineChange = z.infer<typeof RecipeLineChangeSchema>;
export type RecipeFieldChange = z.infer<typeof RecipeFieldChangeSchema>;
export type CookFieldChange = z.infer<typeof CookFieldChangeSchema>;
export type CookEditFieldChange = z.infer<typeof CookEditFieldChangeSchema>;
export type CookEntryLine = z.infer<typeof CookEntryLineSchema>;
export type GroceryLineFieldChange = z.infer<typeof GroceryLineFieldChangeSchema>;
export type GroceryChangeSummary = z.infer<typeof GroceryChangeSummarySchema>;
export type AssistantChangeSummary = z.infer<typeof AssistantChangeSummarySchema>;
export type AssistantChange = z.infer<typeof AssistantChangeSchema>;
export type AssistantChangePageQuery = z.input<typeof AssistantChangePageQuerySchema>;
export type AssistantChangePage = z.infer<typeof AssistantChangePageSchema>;
