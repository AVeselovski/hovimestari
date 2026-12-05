import { DEFAULT_SUGGESTIONS_LIMIT, MAX_SUGGESTIONS_LIMIT } from "@hovimestari/types";
import { z } from "zod";
import { getSuggestions } from "../../services/reads/gap.js";
import { dateIn, DayDate } from "../inputs.js";
import { defineTool } from "../result.js";

// The gap's ranked list, through the service GET /days/:date/suggestions
// calls. It answers the route's own fields and computes nothing: the rule is
// rankCandidates in packages/types.

export const getSuggestionsTool = defineTool({
  name: "get_suggestions",
  description:
    "The gap of a day, today or later, with targets: what its planned reading still lacks to reach the protein floor and the calorie range. " +
    "And the person's own recipes, saved meals and favourite foods they have eaten, in the app's fixed order against that gap, " +
    "each with the amount they had last time, its figures, and after: the day's planned reading with it added. " +
    "Items that would take the planned kcal past the upper bound are left out unless includeOver, and overCount counts them. " +
    "A past day or a day without targets answers gap null and no suggestions.",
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
