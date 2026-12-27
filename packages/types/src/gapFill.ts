import { z } from "zod";
import { IsoDateSchema } from "./dates.js";
import { DayGapSchema, gapOf, type DayGap } from "./dayGap.js";
import { DayReadingSchema, daysBetween, MAX_DAY_RANGE, type DayReading } from "./days.js";
import { MAX_ENTRY_BATCH, uniqueIds } from "./entries.js";
import { positionOf, scaled, totalOf } from "./figures.js";
import {
  foodGapItem,
  GapItemSchema,
  itemName,
  mealGapItem,
  rankCandidates,
  recipeGapItem,
  refKey,
  refOf,
  SuggestionAddSchema,
  SuggestionSchema,
  type GapItem,
  type GapItemRef,
  type ItemUse,
  type Suggestion,
  type SuggestionAdd,
} from "./gap.js";
import { ListLeftOutSchema, NOTHING_LEFT_OUT } from "./listLeftOut.js";
import { TargetRangesSchema, type TargetRanges } from "./targets.js";

// ---------------------------------------------------------------------------
// Filling days: the gap's rule taken again and again. For each chosen day in
// date order, the fill adds the first fitting item of the ranked list that
// covers some of an open need, ranks again with it added, and stops when the
// day reaches the floor and the lower bound, when nothing fits and helps, or
// at six items. A proposal is never stored. The server answers it, and the
// fill sheet recomputes a day after a swap or a removal with fillOutcome.
//
// This file imports gap.ts, days.ts, dayGap.ts and listLeftOut.ts. None imports it back.
// ---------------------------------------------------------------------------

/** How many dates one fill takes at most. */
export const MAX_FILL_DATES = 14;
/** How many items a fill proposes for one day at most. */
export const MAX_FILL_ITEMS = 6;
/** How many items of earlier proposals a fill counts as used at most. */
export const MAX_SHOWN_BEFORE = 200;
/** How many alternatives a swap answers at most. */
export const MAX_FILL_ALTERNATIVES = 5;

const GapItemRefSchema = z.object({ kind: z.enum(["recipe", "saved_meal", "food"]), id: z.uuid() });

/** One day of a proposal. */
export const FillDaySchema = z.object({
  date: IsoDateSchema,
  /** The withPlan reading the proposal started from. */
  before: DayReadingSchema,
  /** The targets in force on the date. Null on a day without targets, which gets no items. */
  targets: TargetRangesSchema.nullable(),
  /** The day is marked untracked, so it gets no items and no gap. False, from a server without it. */
  untracked: z.boolean().default(false),
  /** The gap of `before`. */
  gap: DayGapSchema.nullable(),
  /** In the order the rule added them. */
  items: z.array(GapItemSchema),
  /** The planned reading with the items added: fillOutcome(before, targets, items). */
  after: DayReadingSchema,
  afterGap: DayGapSchema.nullable(),
  /** afterGap.closed: the planned reading with the items is at the floor and the lower bound, or past them. */
  closes: z.boolean(),
});

/** An item of a proposal on two days or more: its kind, id and name, and those dates in order. */
export const FillRepeatSchema = GapItemRefSchema.extend({ name: z.string(), dates: z.array(IsoDateSchema) });

/** `POST /fills/propose`. */
export const FillProposalSchema = z.object({
  days: z.array(FillDaySchema),
  /** Each recipe proposed on two days or more, with those dates in order. The recipes of `repeatedItems`. */
  repeats: z.array(z.object({ recipeId: z.uuid(), name: z.string(), dates: z.array(IsoDateSchema) })),
  /** Each recipe, saved meal or food proposed on two days or more. Nothing, from a server without it. */
  repeatedItems: z.array(FillRepeatSchema).default([]),
  /** What the person leaves out of the list, which the proposal was made without. Nothing, from a server without it. */
  leftOut: ListLeftOutSchema.default(NOTHING_LEFT_OUT),
});

/** Whether no date of `dates` is given twice. */
export const uniqueDates = (dates: readonly string[]): boolean => new Set(dates).size === dates.length;

/** The first and the last of `dates`, which holds one date or more. */
export function spanOf(dates: readonly string[]): { first: string; last: string } {
  const sorted = [...dates].sort();
  return { first: sorted[0], last: sorted.at(-1)! };
}

/** Whether `dates` lie within 42 days, both ends counted. */
export function withinDayRange(dates: readonly string[]): boolean {
  const { first, last } = spanOf(dates);
  return daysBetween(first, last) < MAX_DAY_RANGE;
}

/** The body of `POST /fills/propose`: 1 to 14 distinct dates within 42 days, and the items already shown. */
export const FillProposeBodySchema = z.object({
  dates: z
    .array(IsoDateSchema)
    .min(1)
    .max(MAX_FILL_DATES)
    .refine(uniqueDates, { error: "invalid_request" })
    .refine(withinDayRange, { error: "invalid_request" }),
  /** The items of the proposals already shown, each counted as used on its date. */
  shownBefore: z
    .array(GapItemRefSchema.extend({ date: IsoDateSchema }))
    .max(MAX_SHOWN_BEFORE)
    .default([]),
});

/** The body of `POST /fills/alternatives`: the whole proposal shown, and the item to replace on `date`. */
export const FillAlternativesBodySchema = z
  .object({
    date: IsoDateSchema,
    proposal: z
      .array(z.object({ date: IsoDateSchema, add: SuggestionAddSchema }))
      .min(1)
      .max(MAX_ENTRY_BATCH),
    replace: GapItemRefSchema,
  })
  .refine((body) => body.proposal.some((p) => p.date === body.date && sameRef(addRef(p.add), body.replace)), {
    error: "invalid_request",
  });

const [FoodAdd, MealAdd, RecipeAdd] = SuggestionAddSchema.options;
const planned = { id: z.uuid(), date: IsoDateSchema };

/**
 * One planned add of `POST /entries/plan`: an item's add as a proposal gives
 * it, with the id the entry takes and its date. Built from SuggestionAddSchema,
 * so every field a proposal answers is one a plan takes. Strict, so a status
 * or a cook, which a plan never takes, is refused rather than dropped.
 */
export const PlanEntrySchema = z.discriminatedUnion("kind", [
  FoodAdd.extend(planned).strict(),
  MealAdd.extend(planned).strict(),
  RecipeAdd.extend(planned).strict(),
]);

/** `POST /entries/plan`: 1 to 100 planned adds, each id once, taking positions in this order. */
export const PlanEntriesBodySchema = z.object({
  entries: z
    .array(PlanEntrySchema)
    .min(1)
    .max(MAX_ENTRY_BATCH)
    .refine((list) => uniqueIds(list.map((e) => e.id)), { error: "invalid_request" }),
});

/** What `POST /fills/alternatives` answers: the fitting items for the day, ranked with the rest of its proposal added. */
export const FillAlternativesSchema = z.object({
  alternatives: z.array(SuggestionSchema),
  /** What the person leaves out of the list, which no alternative is. Nothing, from a server without it. */
  leftOut: ListLeftOutSchema.default(NOTHING_LEFT_OUT),
});

export type FillDay = z.infer<typeof FillDaySchema>;
export type FillProposal = z.infer<typeof FillProposalSchema>;
export type FillRepeat = z.infer<typeof FillRepeatSchema>;
/** A proposal as the fill's rule answers it, before the service adds what was left out. */
export type FillProposalDays = Omit<FillProposal, "leftOut">;
export type FillProposeBody = z.infer<typeof FillProposeBodySchema>;
export type FillAlternativesBody = z.infer<typeof FillAlternativesBodySchema>;
export type FillAlternatives = z.infer<typeof FillAlternativesSchema>;
export type PlanEntry = z.infer<typeof PlanEntrySchema>;
export type PlanEntriesBody = z.infer<typeof PlanEntriesBodySchema>;

/** The item an add names. */
export function addRef(add: SuggestionAdd): GapItemRef {
  switch (add.kind) {
    case "recipe":
      return { kind: "recipe", id: add.recipeId };
    case "saved_meal":
      return { kind: "saved_meal", id: add.savedMealId };
    case "food":
      return { kind: "food", id: add.foodId };
  }
}

/** Whether two refs name one item. Ids compare without case, as Postgres compares uuids. */
export const sameRef = (a: GapItemRef, b: GapItemRef): boolean =>
  a.kind === b.kind && a.id.toLowerCase() === b.id.toLowerCase();

/** A suggestion as the library item it ranks, without its ranking against a day. */
export function itemOf(suggestion: Suggestion): GapItem {
  // One case per kind, so the compiler checks each item against GapItem.
  switch (suggestion.kind) {
    case "recipe":
      return unranked(suggestion);
    case "saved_meal":
      return unranked(suggestion);
    case "food":
      return unranked(suggestion);
  }
}

function unranked<T extends Suggestion>(suggestion: T): Omit<T, "after" | "fits" | "nearestUse"> {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars -- the ranking is what is left out.
  const { after, fits, nearestUse, ...item } = suggestion;
  return item;
}

/**
 * `item` at the amount `add` names, with its figures at that amount. Null
 * when the add is of another item, or when it is a count of a portion other
 * than the item's own, or of the same portion at another count, whose
 * figures would need grams the item does not carry.
 */
export function gapItemAt(item: GapItem, add: SuggestionAdd): GapItem | null {
  if (!sameRef(refOf(item), addRef(add))) return null;
  if (item.kind === "recipe" && add.kind === "recipe") {
    return recipeGapItem({ ...item.recipe, lastServings: add.servings });
  }
  if (item.kind === "saved_meal" && add.kind === "saved_meal") {
    return mealGapItem({ ...item.meal, lastCount: add.count });
  }
  if (item.kind !== "food" || add.kind !== "food") return null;
  if ("grams" in add.amount) {
    return foodGapItem({ ...item.food, lastAmount: { grams: add.amount.grams, portion: null } }, null);
  }
  const own = item.amount.portion;
  if (own === null || own.id.toLowerCase() !== add.amount.portionId.toLowerCase()) return null;
  return own.count === add.amount.count ? item : null;
}

/** The planned reading with `items` added, its gap, and whether that gap is closed. */
export function fillOutcome(
  before: DayReading,
  targets: TargetRanges | null,
  items: readonly Pick<GapItem, "figures">[],
): { after: DayReading; afterGap: DayGap | null; closes: boolean } {
  const figures = totalOf([before.figures, ...items.map((i) => i.figures)]);
  const after: DayReading = {
    figures,
    energy: targets ? positionOf(figures.energyKcal, targets.energyKcal) : null,
    protein: targets ? positionOf(figures.proteinG, targets.proteinG) : null,
    includesEstimate: before.includesEstimate,
  };
  // A fill's days are today or later, so the relation only has to be not past.
  const afterGap = gapOf("future", targets, after);
  return { after, afterGap, closes: afterGap?.closed ?? false };
}

/**
 * Each item on two days or more, of every kind, with those dates in order,
 * by its first date, then its name, then its kind and id.
 */
export function repeatedItemsOf(days: readonly Pick<FillDay, "date" | "items">[]): FillRepeat[] {
  const byItem = new Map<string, FillRepeat>();
  for (const day of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    for (const item of day.items) {
      const ref = refOf(item);
      const known = byItem.get(refKey(ref)) ?? { ...ref, name: itemName(item), dates: [] };
      if (!known.dates.includes(day.date)) known.dates.push(day.date);
      byItem.set(refKey(ref), known);
    }
  }
  const byKey = (a: FillRepeat, b: FillRepeat): number => {
    const [ka, kb] = [refKey(a), refKey(b)];
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  };
  return [...byItem.values()]
    .filter((r) => r.dates.length > 1)
    .sort((a, b) => a.dates[0].localeCompare(b.dates[0]) || a.name.localeCompare(b.name, "fi") || byKey(a, b))
    .map(({ kind, id, name, dates }) => ({ kind, id, name, dates }));
}

/** Each recipe on two days or more, with those dates in order: the recipes of `repeatedItemsOf`, in its order. */
export function repeatsOf(days: readonly Pick<FillDay, "date" | "items">[]): FillProposal["repeats"] {
  return recipesOf(repeatedItemsOf(days));
}

/** The recipes of `repeatedItemsOf`'s answer, in its order, as `repeats` names them. */
function recipesOf(repeated: readonly FillRepeat[]): FillProposal["repeats"] {
  return repeated.filter((r) => r.kind === "recipe").map(({ id, name, dates }) => ({ recipeId: id, name, dates }));
}

/** One day a fill starts from: its date, its planned reading and the targets in force on it. */
export interface FillStart {
  date: string;
  before: DayReading;
  targets: TargetRanges | null;
  /** The day is marked untracked. Not, when left out. */
  untracked?: boolean;
}

export interface FillInput {
  /** The chosen days, today or later. */
  days: readonly FillStart[];
  candidates: readonly GapItem[];
  /** The dates that hold each item now. */
  uses: readonly ItemUse[];
  /** The items of the proposals already shown, each counted as used on its date. */
  shownBefore?: readonly ItemUse[];
}

/** Whether `item` covers some of a need still open on `planned`, in tenths. */
function helps(item: GapItem, planned: DayReading, targets: TargetRanges): boolean {
  const proteinNeed = scaled(targets.proteinG.lower, 1) - scaled(planned.figures.proteinG, 1);
  const energyNeed = scaled(targets.energyKcal.lower, 1) - scaled(planned.figures.energyKcal, 1);
  return (
    (proteinNeed > 0 && scaled(item.figures.proteinG, 1) > 0) ||
    (energyNeed > 0 && scaled(item.figures.energyKcal, 1) > 0)
  );
}

/**
 * The fill. Each day in date order takes the first fitting item of the
 * ranked list that covers some of an open need, then the list is ranked
 * again with it added and it left out for that day. An item added counts as
 * used on its date for the later days, as every item in `shownBefore` does.
 * A day stops at the floor and the lower bound, when nothing fits and helps,
 * or at six items. A day without targets gets no items, and neither does an
 * untracked day. The fill only adds.
 */
export function proposeFill({ days, candidates, uses, shownBefore = [] }: FillInput): FillProposalDays {
  const used: ItemUse[] = [...uses, ...shownBefore];
  const proposed: FillDay[] = [];
  for (const start of [...days].sort((a, b) => a.date.localeCompare(b.date))) {
    const { date, before, targets, untracked = false } = start;
    const measuredBy = untracked ? null : targets;
    const items: GapItem[] = [];
    let planned = before;
    // A day at the floor and the lower bound has no open need, so nothing helps and the loop ends.
    while (measuredBy !== null && items.length < MAX_FILL_ITEMS) {
      const { suggestions } = rankCandidates({
        date,
        planned,
        targets: measuredBy,
        candidates,
        uses: used,
        exclude: items.map(refOf),
        includeOver: false,
        limit: candidates.length,
      });
      const next = suggestions.find((s) => helps(s, planned, measuredBy));
      if (!next) break;
      items.push(itemOf(next));
      planned = next.after;
      used.push({ ...refOf(next), date });
    }
    const afterGap = gapOf("future", measuredBy, planned);
    proposed.push({
      date,
      before,
      targets,
      untracked,
      gap: gapOf("future", measuredBy, before),
      items,
      after: planned,
      afterGap,
      closes: afterGap?.closed ?? false,
    });
  }
  const repeatedItems = repeatedItemsOf(proposed);
  return { days: proposed, repeats: recipesOf(repeatedItems), repeatedItems };
}
