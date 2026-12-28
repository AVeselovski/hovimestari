import { z } from "zod";
import { IsoDateSchema } from "./dates.js";
import { ENTRY_STATUSES, EntryCountSchema, NameSchema, TypedFiguresSchema } from "./entries.js";
import { FiguresSchema } from "./figures.js";
import { FigureBoundsSchema, MAX_FILTER_QUERY_LENGTH } from "./listFilter.js";
import { queryFlag } from "./query.js";

/** The longest source tag, in characters. */
export const MAX_MEAL_SOURCE_LENGTH = 40;
/** The longest saved meal description, in characters. */
export const MAX_MEAL_DESCRIPTION_LENGTH = 500;

/** Where a meal comes from, such as a delivery service: one free-text tag, trimmed. Blank is none. */
const SourceSchema = z
  .string({ error: "invalid_request" })
  .trim()
  .max(MAX_MEAL_SOURCE_LENGTH, { error: "meal_source_too_long" })
  .transform((s) => s || null);

/** What a meal is, in the person's own words, trimmed with its line breaks kept. Blank is none. */
const DescriptionSchema = z
  .string({ error: "invalid_request" })
  .trim()
  .max(MAX_MEAL_DESCRIPTION_LENGTH, { error: "meal_description_too_long" })
  .transform((s) => s || null);

const mealFields = {
  name: NameSchema,
  source: SourceSchema.nullable().default(null),
  /** Total figures for one meal, as read from a label or a menu. */
  figures: TypedFiguresSchema,
};

/** `POST /saved-meals`. The client chooses the id, so a repeated create applies once. */
export const SavedMealBodySchema = z.object({
  id: z.uuid(),
  ...mealFields,
  description: DescriptionSchema.nullable().default(null),
});
/**
 * `PUT /saved-meals/:id`. A description left out is left as it is, so a client that does not know the field
 * never removes one. Null or blank removes it.
 */
export const SavedMealEditBodySchema = z.object({
  ...mealFields,
  description: DescriptionSchema.nullable().optional(),
});

export const SavedMealSchema = z.object({
  id: z.uuid(),
  name: z.string(),
  source: z.string().nullable(),
  /** Defaulted for any reader that parses an answer from a server without descriptions. */
  description: z.string().nullable().default(null),
  /** Per meal. */
  figures: FiguresSchema,
  archived: z.boolean(),
  /** Marked by the user. Defaulted for any reader that parses an answer from a server without favourites. */
  favourite: z.boolean().default(false),
  /** The count of the user's latest eaten entry of this meal, or null. */
  lastCount: z.number().nullable(),
});

export const SavedMealListSchema = z.object({ meals: z.array(SavedMealSchema) });

export const MEAL_SORTS = ["name", "protein", "energy"] as const;

/** One saved-meal source as a filter or a choice names it: trimmed as a stored source is, and never blank. */
export const FilterSourceSchema = z.string().trim().min(1).max(MAX_MEAL_SOURCE_LENGTH);

/**
 * Sources once each, in the order every list of them takes: Finnish order, and two sources that compare as
 * equal in it, such as "Café" typed with one character or with two, by code point. So the order never
 * depends on the order they came in.
 */
export function sortedSources(sources: readonly string[]): string[] {
  return [...new Set(sources)].sort((a, b) => a.localeCompare(b, "fi") || (a < b ? -1 : a > b ? 1 : 0));
}

/** A saved meal filter as JSON: what `filterMeals`, `listSavedMeals` and the `list_saved_meals` tool take. */
export const MealFilterSchema = FigureBoundsSchema.extend({
  archived: z.boolean().default(false),
  /** Every word in the name or the source, case and accents folded. */
  q: z.string().max(MAX_FILTER_QUERY_LENGTH).optional(),
  /** Meals from this source alone, compared exactly once trimmed. */
  source: FilterSourceSchema.optional(),
  favourites: z.boolean().optional(),
  sort: z.enum(MEAL_SORTS).default("name"),
});

/**
 * The query of `GET /saved-meals`, as Express hands it over: the active
 * meals, or with `archived=true` the archived ones, and the meal filter's
 * other fields as strings. Parses to a MealFilter. With none of them it lists
 * every meal by name.
 */
export const SavedMealsQuerySchema = z.object({
  archived: queryFlag.default(false),
  q: z.string().max(MAX_FILTER_QUERY_LENGTH).optional(),
  source: FilterSourceSchema.optional(),
  minProteinG: z.coerce.number().min(0).optional(),
  maxProteinG: z.coerce.number().min(0).optional(),
  minEnergyKcal: z.coerce.number().min(0).optional(),
  maxEnergyKcal: z.coerce.number().min(0).optional(),
  favourites: queryFlag.optional(),
  sort: z.enum(MEAL_SORTS).default("name"),
});

/** `POST /saved-meals/log`: create a meal and log it in one request. */
export const SaveAndLogBodySchema = z.object({
  meal: SavedMealBodySchema,
  entry: z.object({ id: z.uuid(), date: IsoDateSchema, status: z.enum(ENTRY_STATUSES), count: EntryCountSchema }),
});

export type SavedMealBody = z.infer<typeof SavedMealBodySchema>;
export type SavedMealEditBody = z.infer<typeof SavedMealEditBodySchema>;
export type SavedMeal = z.infer<typeof SavedMealSchema>;
export type SavedMealList = z.infer<typeof SavedMealListSchema>;
export type SavedMealsQuery = z.output<typeof SavedMealsQuerySchema>;
export type MealSort = (typeof MEAL_SORTS)[number];
export type MealFilter = z.output<typeof MealFilterSchema>;
export type SaveAndLogBody = z.infer<typeof SaveAndLogBodySchema>;
