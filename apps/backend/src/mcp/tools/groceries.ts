import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { z } from "zod";
import { getGroceryList } from "../../services/reads/groceries.js";
import { defineTool } from "../result.js";

// The grocery list, through the service GET /groceries calls. It answers the
// route's fields, with what the screen sends back beside a tick or a count
// renamed to `seen`, so an assistant copies it as it is: each line's sources
// as a tick's seen, with the list's days, and each recipe's planned servings
// with the list's days as a batch count's seen. Nothing is computed here: the
// rule is buildGroceryList in packages/types.

/** A line as an assistant reads it: its sources as the `seen` a tick or a removal sends back. */
function lineAsRead({ sources, ...line }: GroceryLine, days: { from: string; to: string }) {
  return { ...line, seen: { ...days, recipes: sources.map((s) => ({ recipeId: s.id, amounts: s.amounts })) } };
}

/** The list as an assistant reads it: the route's answer, with a `seen` on each recipe and each line. */
export function groceryListAsRead(answer: GroceryList) {
  const { list, recipes, aisles, leftOff, ...rest } = answer;
  const days = list ? { from: list.from, to: list.to } : null;
  // With no list, there are no recipes and no lines to carry one.
  if (!days) return answer;
  return {
    ...rest,
    list,
    recipes: recipes.map((r) => ({ ...r, seen: { planned: r.planned, ...days } })),
    aisles: aisles.map(({ aisle, lines }) => ({ aisle, lines: lines.map((l) => lineAsRead(l, days)) })),
    leftOff: leftOff.map((l) => lineAsRead(l, days)),
  };
}

export const getGroceryListTool = defineTool({
  name: "get_grocery_list",
  description:
    "The person's one grocery list: its days, each recipe planned on them with its servings planned and the whole batches bought (batches, and planBatches, what the plan alone needs), " +
    "the lines by aisle in the order of a shop, and leftOff, the lines the person leaves off their lists. A line has its key, its name, need (its amounts side by side, and a food's grams in all), " +
    "more (what is still to buy when a tick or a removal no longer covers the plan), own (the person's own name and amount words), ticked, storeUrl, and seen. " +
    "list is null when there is none, with suggested, the days a new list starts on. Each recipe and each line carries seen: send it back as it is with a batch count, a tick or a removal. " +
    "A line's seen.recipes names the recipes it comes from by recipeId. Each one's name is in recipes, under recipe.name.",
  inputSchema: z.strictObject({}),
  run: async (_args, { service }) => groceryListAsRead(await getGroceryList(service)),
});
