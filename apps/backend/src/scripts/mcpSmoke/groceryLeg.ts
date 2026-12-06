import type { Client } from "@modelcontextprotocol/client";
import { randomBytes } from "node:crypto";
import { same, type Json } from "./checks.js";

// The grocery list's part of the smoke check: get_grocery_list against
// GET /groceries, and one write, add_grocery_item, against the list the
// route reads after it, then its retry. The assistant reads the route's list
// with a `seen` written out beside each recipe and each line, which this file
// builds on its own, so it cannot agree with the tool by construction.

/** GET /groceries as an assistant reads it. */
export function groceriesAsRead(body: Json): Json {
  if (!body.list) return body;
  const days = { from: body.list.from, to: body.list.to };
  const line = ({ sources, ...rest }: Json) => ({
    ...rest,
    seen: { ...days, recipes: sources.map((s: Json) => ({ recipeId: s.id, amounts: s.amounts })) },
  });
  return {
    ...body,
    recipes: body.recipes.map((r: Json) => ({ ...r, seen: { planned: r.planned, ...days } })),
    aisles: body.aisles.map((a: Json) => ({ aisle: a.aisle, lines: a.lines.map(line) })),
    leftOff: body.leftOff.map(line),
  };
}

type Rest = (method: string, path: string, body?: unknown) => Promise<Json>;
type Call = (name: string, args?: Record<string, unknown>) => Promise<Json>;

/** The read leg's check: the list through the tool and through the route, with the recipe on it. */
export async function groceryRead(call: Call, rest: Rest, recipeId: string): Promise<void> {
  const list = await call("get_grocery_list");
  same("get_grocery_list = GET /groceries", list, groceriesAsRead(await rest("GET", "/groceries")));
  same(
    "get_grocery_list holds the planned recipe",
    list.recipes.map((r: Json) => r.recipe.id),
    [recipeId],
  );
}

/**
 * The write leg's check: an item added through the tool is on the list the
 * route reads, recorded once with the list's and the item's ids, and a retry
 * replays it without a second item or a second row.
 */
export async function groceryWrite(
  client: Client,
  callOn: (client: Client, name: string, args: Record<string, unknown>) => Promise<Json>,
  rest: Rest,
  recordRows: () => Promise<{ action: string; entityIds: string[] }[]>,
): Promise<void> {
  const before = (await recordRows()).length;
  const listId = (await rest("GET", "/groceries")).list.id as string;
  const args = {
    requestKey: `smoke_${randomBytes(9).toString("base64url")}`,
    listId,
    name: "Smoke tiskiaine",
    amount: "1 pullo",
    aisle: "other",
  };
  const added = await callOn(client, "add_grocery_item", args);
  same("add_grocery_item outcome", added.outcome, "created");
  same("add_grocery_item list = GET /groceries", added.groceries, groceriesAsRead(await rest("GET", "/groceries")));
  const items = (list: Json) =>
    list.aisles.flatMap((a: Json) => a.lines).filter((l: Json) => l.kind === "item" && l.name === args.name);
  const [item] = items(added.groceries);
  same("the item on the list", [item?.own.amount, item?.aisle], ["1 pullo", "other"]);
  const rows = await recordRows();
  same("one record row for the item", rows.slice(before), [
    { action: "grocery_list.item_added", entityIds: [listId, String(item?.key).slice(2)] },
  ]);
  const again = await callOn(client, "add_grocery_item", args);
  same("add_grocery_item retry replays", [again.outcome, items(again.groceries).length], ["replayed", 1]);
  same("a retry records nothing", (await recordRows()).length, before + 1);
}
