import {
  GROCERY_AISLES,
  GROCERY_CHOICE_KEY_PATTERN,
  GROCERY_CHOICES,
  GROCERY_LINE_KEY_PATTERN,
  type GrocerySeen,
} from "@hovimestari/types";
import { sql } from "drizzle-orm";
import {
  check,
  date,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import { recipes } from "./recipes.js";
import { users } from "./users.js";

const listOf = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(", "));

// The grocery list stores only what the person did. Its lines, amounts and
// aisles are computed from the plan, the recipes and the foods on every read
// (buildGroceryList in @hovimestari/types). Every child row carries user_id
// in its key to the list, so a list's children are always the user's own.

/** A user's one grocery list: its days. Deleting it (Clear) takes every child row with it. */
export const groceryLists = pgTable(
  "grocery_lists",
  {
    // Chosen by the client, so a retried create is one list.
    id: uuid("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    fromDate: date("from_date", { mode: "string" }).notNull(),
    toDate: date("to_date", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("grocery_lists_user_uq").on(t.userId),
    unique("grocery_lists_id_user_uq").on(t.id, t.userId),
    check("grocery_lists_days", sql`${t.toDate} >= ${t.fromDate} AND ${t.toDate} - ${t.fromDate} <= 13`),
  ],
);

/** A batch count the person set for one recipe, with the planned servings and the list's days they saw. */
export const groceryBatches = pgTable(
  "grocery_batches",
  {
    listId: uuid("list_id").notNull(),
    userId: uuid("user_id").notNull(),
    recipeId: uuid("recipe_id").notNull(),
    batches: integer("batches").notNull(),
    seenPlanned: numeric("seen_planned", { precision: 7, scale: 2, mode: "number" }).notNull(),
    seenFrom: date("seen_from", { mode: "string" }).notNull(),
    seenTo: date("seen_to", { mode: "string" }).notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.recipeId] }),
    foreignKey({
      name: "grocery_batches_list_fk",
      columns: [t.listId, t.userId],
      foreignColumns: [groceryLists.id, groceryLists.userId],
    }).onDelete("cascade"),
    foreignKey({
      name: "grocery_batches_recipe_fk",
      columns: [t.recipeId, t.userId],
      foreignColumns: [recipes.id, recipes.userId],
    }).onDelete("cascade"),
    check(
      "grocery_batches_range",
      sql`${t.batches} BETWEEN 0 AND 100 AND ${t.seenPlanned} > 0 AND ${t.seenTo} >= ${t.seenFrom}`,
    ),
  ],
);

/**
 * What the person did to one line of one list: a tick or a removal with what
 * they saw, and their own name or amount words. A row with nothing in it is
 * deleted, never kept.
 */
export const groceryMarks = pgTable(
  "grocery_marks",
  {
    listId: uuid("list_id").notNull(),
    userId: uuid("user_id").notNull(),
    key: text("key").notNull(),
    // 'ticked' or 'removed'.
    state: text("state").$type<"ticked" | "removed">(),
    // The list's days and each recipe's amounts on the line, when ticked or removed.
    seen: jsonb("seen").$type<GrocerySeen>(),
    stateAt: timestamp("state_at", { withTimezone: true }),
    ownName: text("own_name"),
    ownAmount: text("own_amount"),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.listId, t.key] }),
    foreignKey({
      name: "grocery_marks_list_fk",
      columns: [t.listId, t.userId],
      foreignColumns: [groceryLists.id, groceryLists.userId],
    }).onDelete("cascade"),
    check("grocery_marks_key", sql`${t.key} ~ ${sql.raw(`'${GROCERY_LINE_KEY_PATTERN}'`)}`),
    check("grocery_marks_state", sql`${t.state} IS NULL OR ${t.state} IN ('ticked', 'removed')`),
    check(
      "grocery_marks_state_seen",
      sql`(${t.state} IS NULL) = (${t.seen} IS NULL) AND (${t.state} IS NULL) = (${t.stateAt} IS NULL)`,
    ),
    check("grocery_marks_item_not_removed", sql`${t.state} IS DISTINCT FROM 'removed' OR ${t.key} NOT LIKE 'h:%'`),
    check("grocery_marks_own_name", sql`${t.ownName} IS NULL OR char_length(${t.ownName}) BETWEEN 1 AND 80`),
    check("grocery_marks_own_amount", sql`${t.ownAmount} IS NULL OR char_length(${t.ownAmount}) BETWEEN 1 AND 40`),
  ],
);

/** An item the person added by hand. Its tick lives in grocery_marks under h:<id>. */
export const groceryItems = pgTable(
  "grocery_items",
  {
    // Chosen by the client.
    id: uuid("id").primaryKey(),
    listId: uuid("list_id").notNull(),
    userId: uuid("user_id").notNull(),
    name: text("name").notNull(),
    amount: text("amount"),
    aisle: text("aisle").$type<(typeof GROCERY_AISLES)[number]>().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    foreignKey({
      name: "grocery_items_list_fk",
      columns: [t.listId, t.userId],
      foreignColumns: [groceryLists.id, groceryLists.userId],
    }).onDelete("cascade"),
    index("grocery_items_list_idx").on(t.listId),
    check("grocery_items_name", sql`char_length(${t.name}) BETWEEN 1 AND 80`),
    check("grocery_items_amount", sql`${t.amount} IS NULL OR char_length(${t.amount}) BETWEEN 1 AND 40`),
    check("grocery_items_aisle", sql`${t.aisle} IN (${listOf(GROCERY_AISLES)})`),
  ],
);

/** The person's choice for a food or a name: an aisle, or "off" to leave it off their lists. Kept across lists: Clear leaves it. */
export const groceryChoices = pgTable(
  "grocery_choices",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    // f:<food id> or n:<name key>. No key to foods: a choice that outlives an own food is harmless.
    key: text("key").notNull(),
    choice: text("choice").$type<(typeof GROCERY_CHOICES)[number]>().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    primaryKey({ columns: [t.userId, t.key] }),
    check("grocery_choices_key", sql`${t.key} ~ ${sql.raw(`'${GROCERY_CHOICE_KEY_PATTERN}'`)}`),
    check("grocery_choices_choice", sql`${t.choice} IN (${listOf(GROCERY_CHOICES)})`),
  ],
);
