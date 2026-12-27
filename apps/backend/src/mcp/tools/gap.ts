import {
  addRef,
  DEFAULT_SUGGESTIONS_LIMIT,
  FillAlternativesBodySchema,
  FillProposeBodySchema,
  IsoDateSchema,
  MAX_DAY_RANGE,
  MAX_ENTRY_BATCH,
  MAX_FILL_ALTERNATIVES,
  MAX_FILL_DATES,
  MAX_FILL_ITEMS,
  MAX_SHOWN_BEFORE,
  MAX_SUGGESTIONS_LIMIT,
  sameRef,
  SuggestionAddSchema,
  uniqueDates,
  withinDayRange,
} from "@hovimestari/types";
import { z } from "zod";
import { parseBody } from "../../lib/parseBody.js";
import { fillAlternatives, getSuggestions, proposeFillFor } from "../../services/reads/gap.js";
import { dateIn, DayDate } from "../inputs.js";
import { defineTool } from "../result.js";

// The gap's ranked list and the fill, through the services
// GET /days/:date/suggestions, POST /fills/propose and POST /fills/alternatives
// call. Each answers the route's own fields and computes nothing: the rule is
// rankCandidates and proposeFill in packages/types. A date may be `today`,
// and the body then goes through the route's own schema.

export const getSuggestionsTool = defineTool({
  name: "get_suggestions",
  description:
    "The gap of a day, today or later, with targets: what its planned reading still lacks to reach the protein floor and the calorie range. " +
    "And the person's own recipes, saved meals and favourite foods they have eaten, in the app's fixed order against that gap, " +
    "each with the amount they had last time, its figures, and after: the day's planned reading with it added. " +
    "Items that would take the planned kcal past the upper bound are left out unless includeOver, and overCount counts them. " +
    "A past day or a day without targets answers gap null and no suggestions. An untracked day gets none. " +
    "Items the person left out of the list, by kind or saved-meal source, are never listed or proposed. leftOut names them, and leftOutCount counts the items it took out.",
  inputSchema: z.strictObject({
    date: DayDate,
    includeOver: z
      .boolean()
      .default(false)
      .describe("Also list the items past the upper calorie bound, after the rest. False when left out."),
    limit: z
      .number()
      .int()
      .min(1)
      .max(MAX_SUGGESTIONS_LIMIT)
      .default(DEFAULT_SUGGESTIONS_LIMIT)
      .describe(
        `At most this many items, 1 to ${MAX_SUGGESTIONS_LIMIT}, ${DEFAULT_SUGGESTIONS_LIMIT} when left out. With includeOver, as many again past the bound.`,
      ),
  }),
  run: ({ date, includeOver, limit }, { service }) =>
    getSuggestions(service, dateIn(date, service.today), { includeOver, limit }),
});

const ItemRef = z
  .strictObject({ kind: z.enum(["recipe", "saved_meal", "food"]), id: z.uuid() })
  .describe("An item of the person's library: its kind, and the recipe's, saved meal's or food's id.");

/**
 * The refusals a fill tool explains in a sentence, as get_days explains its
 * range. They read the dates as given: `today` is resolved only in run, where
 * the route's own schema refuses what is left, such as `today` and today's
 * date together.
 */
export const DATES_TWICE = "Give each date once.";
export const DATES_SPREAD = `Give dates within ${MAX_DAY_RANGE} days, the first and last both counted.`;
export const REPLACE_MISSING =
  "replace is one of the proposal's items on date: give its kind and id as they are there.";

const isoDates = (dates: readonly string[]) => dates.filter((date) => IsoDateSchema.safeParse(date).success);
/** Whether two dates as given can name the same day: equal, or either is today. */
const mayMatch = (a: string, b: string) => a === b || a === "today" || b === "today";

export const proposeFillTool = defineTool({
  name: "propose_fill",
  description:
    "A proposal of planned entries from the person's own library for each chosen day, today or later, by the app's fixed rule: " +
    "for each day in date order, the first item of get_suggestions' order that fits under the upper calorie bound and covers some of the protein to the floor or the calories to the lower bound, then the list again with it added. " +
    `It stops at the floor and the lower bound, when nothing fits and covers anything, or at ${MAX_FILL_ITEMS} items. An untracked day gets none and is not open. Entries already on a day stay. ` +
    "Each day answers before (its withPlan reading now), its items with their add fields and figures, after (withPlan with them added), and closes. " +
    "closes false means the rule's proposal does not reach the floor and the lower bound. repeatedItems lists each item proposed on two days or more, and repeats the recipes among them. " +
    "Items the person left out of the list, by kind or saved-meal source, are never listed or proposed. leftOut names them. " +
    "Nothing is written.",
  inputSchema: z
    .strictObject({
      dates: z
        .array(DayDate)
        .min(1)
        .max(MAX_FILL_DATES)
        .describe(
          `1 to ${MAX_FILL_DATES} different dates, today or later, within ${MAX_DAY_RANGE} days, the first and last both counted.`,
        ),
      shownBefore: z
        .array(ItemRef.extend({ date: DayDate }))
        .max(MAX_SHOWN_BEFORE)
        .optional()
        .describe(
          "For a different proposal: the items of the proposals already shown, each with its date. They count as used on that date, so the order within each band changes.",
        ),
    })
    .superRefine(({ dates }, issues) => {
      if (!uniqueDates(dates)) issues.addIssue({ code: "custom", message: DATES_TWICE });
      const literal = isoDates(dates);
      if (literal.length > 0 && !withinDayRange(literal)) issues.addIssue({ code: "custom", message: DATES_SPREAD });
    }),
  run: ({ dates, shownBefore }, { service }) =>
    proposeFillFor(
      service,
      parseBody(FillProposeBodySchema, {
        dates: dates.map((date) => dateIn(date, service.today)),
        shownBefore: shownBefore?.map((item) => ({ ...item, date: dateIn(item.date, service.today) })),
      }),
    ),
});

export const getFillAlternativesTool = defineTool({
  name: "get_fill_alternatives",
  description:
    `Up to ${MAX_FILL_ALTERNATIVES} items of the person's library that fit a day of a proposal in place of one of its items, in get_suggestions' order, ` +
    "ranked against the day with the rest of its proposal added. Every item of the proposal counts as used on its date, and the day's own items are left out. " +
    "An item the day keeps that is no longer in the library is refused: ask propose_fill for a new proposal. " +
    "Items the person left out of the list, by kind or saved-meal source, are never listed or proposed. leftOut names them.",
  inputSchema: z
    .strictObject({
      date: DayDate.describe("The day of the item to replace, today or later."),
      proposal: z
        .array(z.strictObject({ date: DayDate, add: SuggestionAddSchema }))
        .min(1)
        .max(MAX_ENTRY_BATCH)
        .describe(
          "Every item of the proposal, on every day, as { date, add }: its date, and its add object as propose_fill gave it, nested. plan_entries takes the same fields flat.",
        ),
      replace: ItemRef.describe("The item to replace, one of the proposal's items on date."),
    })
    .superRefine(({ date, proposal, replace }, issues) => {
      const onDate = proposal.filter((p) => mayMatch(p.date, date));
      if (!onDate.some((p) => sameRef(addRef(p.add), replace))) {
        issues.addIssue({ code: "custom", message: REPLACE_MISSING });
      }
    }),
  run: ({ date, proposal, replace }, { service }) =>
    fillAlternatives(
      service,
      parseBody(FillAlternativesBodySchema, {
        date: dateIn(date, service.today),
        proposal: proposal.map((item) => ({ ...item, date: dateIn(item.date, service.today) })),
        replace,
      }),
    ),
});
