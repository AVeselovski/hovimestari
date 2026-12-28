import { MealFilterSchema } from "@hovimestari/types";
import { z } from "zod";
import { getSavedMeal, listSavedMeals } from "../../services/reads/savedMeals.js";
import { defineTool } from "../result.js";

// Saved meals (design d.3), through the services GET /saved-meals and
// GET /saved-meals/:id call. Each answers the route's own fields.
// The filter takes JSON booleans and numbers here, where the route's query
// takes strings, and both parse to one filter for the one service.

const { archived, q, source, minProteinG, maxProteinG, minEnergyKcal, maxEnergyKcal, favourites, sort } =
  MealFilterSchema.shape;

export const listSavedMealsTool = defineTool({
  name: "list_saved_meals",
  description:
    "The person's saved meals, each with its source, its description, its figures for one meal, whether it is a favourite and the count last eaten. Active meals, or archived ones with archived true. Every filter is optional.",
  inputSchema: z.strictObject({
    archived: archived.describe("true lists the archived meals instead of the active ones."),
    q: q.describe("Words that must each be in the meal's name or its source, case and accents ignored."),
    source: source.describe(
      "Meals from this source alone, such as a delivery service, written as the meal has it. Spaces at either end are ignored.",
    ),
    minProteinG: minProteinG.describe("At least this much protein in one meal, rounded to one decimal."),
    maxProteinG: maxProteinG.describe("At most this much protein in one meal, rounded to one decimal."),
    minEnergyKcal: minEnergyKcal.describe("At least this many kcal in one meal, rounded to one decimal."),
    maxEnergyKcal: maxEnergyKcal.describe("At most this many kcal in one meal, rounded to one decimal."),
    favourites: favourites.describe("true lists the favourites only."),
    sort: sort.describe("name (alphabetical), protein (most per meal first) or energy (fewest kcal per meal first)."),
  }),
  async run(args, { service }) {
    return { meals: await listSavedMeals(service, args) };
  },
});

export const getSavedMealTool = defineTool({
  name: "get_saved_meal",
  description:
    "One saved meal, archived or not: its name, its source, its description, its figures for one meal, whether it is a favourite and the count last eaten.",
  inputSchema: z.strictObject({
    savedMealId: z.uuid().describe("The meal's id, from list_saved_meals or list_recent_items."),
  }),
  run: ({ savedMealId }, { service }) => getSavedMeal(service, savedMealId),
});
