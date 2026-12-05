import { buildGroceryList, type GroceryList } from "@hovimestari/types";
import { groceryInputOf, listRowOf } from "../groceryRows.js";
import type { ReadContext } from "./context.js";

/**
 * The user's grocery list as it stands: the plan's recipes on its days, in
 * whole batches, with what the person did laid on top. `list` is null when
 * there is none, with the days a new one is suggested for.
 */
export async function getGroceryList(ctx: ReadContext): Promise<GroceryList> {
  const list = await listRowOf(ctx.db, ctx.userId);
  return buildGroceryList(await groceryInputOf(ctx.db, ctx.userId, ctx.today, list));
}
