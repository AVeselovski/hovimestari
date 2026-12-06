import { expect } from "@jest/globals";
import request from "supertest";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import type { DbSuite } from "../../db/__tests__/support/throwawayDb.js";

// What the read tool suites share: the names a read key lists, written out
// here rather than read from the registry, so a tool that goes missing or
// appears unasked shows, and the shapes and refusals they read.

export const READ_TOOL_NAMES = [
  "get_context",
  "get_targets",
  "get_day",
  "get_days",
  "get_suggestions",
  "propose_fill",
  "get_fill_alternatives",
  "search_foods",
  "get_food",
  "list_favourite_foods",
  "list_own_foods",
  "list_scanned_foods",
  "list_recent_items",
  "list_saved_meals",
  "get_saved_meal",
  "list_recipes",
  "get_recipe",
  "preview_recipe",
  "get_cook",
  "look_up_barcode",
  "get_grocery_list",
];

export const FOOD_GONE = "This food is no longer available. (food_not_found)";
export const MEAL_GONE = "This saved meal is no longer available. (saved_meal_not_found)";

export type ToolResult = { isError?: boolean; content: { type: string; text: string }[] };

/** Every number anywhere in `value`. */
export function numbersIn(value: unknown): number[] {
  if (typeof value === "number") return [value];
  if (value && typeof value === "object") return Object.values(value).flatMap(numbersIn);
  return [];
}

/** A signed-in user in Helsinki with a read key made through the API. */
export async function withKey(suite: DbSuite): Promise<{ user: ApiUser; key: string }> {
  const u = await signUp(suite.client);
  await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [u.id]);
  const res = await request(suite.app).post("/api/v1/connections").set(u.auth).send({ name: "Claude on my laptop" });
  expect(res.status).toBe(201);
  return { user: u, key: res.body.key as string };
}
