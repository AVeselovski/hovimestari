import { GroceryChoiceKeySchema, GroceryKeySchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import pg from "pg";
import { createThrowawayDb, journal, readMigration, realDatabaseAvailable } from "./support/throwawayDb.js";

// What the migrations themselves refuse, on real Postgres: a database that is
// not UTF-8, a server without the fi-x-icu collation, and a Fineli portion
// unit the API does not name. And what a migration does to a database that
// already holds rows. And the grocery tables' CHECKs, which keep the same
// key patterns and lists as the API's schemas.

const run = await realDatabaseAvailable("migrations");
const name = (what: string) => `hovi_migrations_${what}_${process.pid}_${Date.now()}`;

(run ? describe : describe.skip)("migrations", () => {
  it("refuse a database that is not UTF-8", async () => {
    const throwaway = await createThrowawayDb(name("ascii"), "SQL_ASCII");
    try {
      await expect(throwaway.migrateAll()).rejects.toThrow(/needs a UTF8 database/);
    } finally {
      await throwaway.drop();
    }
  });

  it("refuse a server without the fi-x-icu collation", async () => {
    // Every server the tests run on has ICU, so the guard from migration 0001
    // runs here as written and then with a collation name no server has.
    const guard = readMigration("0001_search_functions")
      .split("--> statement-breakpoint")
      .find((statement) => statement.includes("pg_collation"));
    expect(guard).toBeDefined();
    const throwaway = await createThrowawayDb(name("icu"));
    try {
      await expect(throwaway.client.query(guard as string)).resolves.toBeDefined();
      await expect(
        throwaway.client.query((guard as string).replaceAll("fi-x-icu", "zz-no-such-x-icu")),
      ).rejects.toThrow(/needs the ICU collation zz-no-such-x-icu/);
    } finally {
      await throwaway.drop();
    }
  });

  it("add the record of changes on top of a database with connections, empty, and refuse an action it does not name", async () => {
    const at = journal.entries.find((e) => e.tag === "0008_assistant_changes")!.idx;
    const throwaway = await createThrowawayDb(name("changes"));
    try {
      await throwaway.migrateBefore(at);
      const user = await throwaway.client.query(
        "INSERT INTO users (email, google_id) VALUES ('m@example.com', 'g-m') RETURNING id",
      );
      const connection = await throwaway.client.query(
        `INSERT INTO assistant_connections (user_id, name, key_hash, access, expires_at)
         VALUES ($1, 'Before', md5('k'), 'read_write', now() + interval '7 days') RETURNING id`,
        [user.rows[0].id],
      );
      await throwaway.migrateAll();
      const { rows } = await throwaway.client.query("SELECT count(*)::int AS n FROM assistant_changes");
      expect(rows[0].n).toBe(0);
      const add = (action: string, ids: string) =>
        throwaway.client.query(
          `INSERT INTO assistant_changes (user_id, connection_id, connection_name, action, entity_ids, summary, request_key, request_hash)
           VALUES ($1, $2, 'Before', $3, $4::uuid[], '{}', md5(random()::text), 'h')`,
          [user.rows[0].id, connection.rows[0].id, action, ids],
        );
      await expect(add("entry.deleted", "{00000000-0000-4000-8000-000000000001}")).rejects.toMatchObject({
        code: "23514",
        constraint: "assistant_changes_action",
      });
      await expect(add("entry.added", "{}")).rejects.toMatchObject({
        code: "23514",
        constraint: "assistant_changes_entity_ids",
      });
      await expect(add("entry.added", "{00000000-0000-4000-8000-000000000001}")).resolves.toBeDefined();
    } finally {
      await throwaway.drop();
    }
  });

  it("take a planned batch in the record from 0016 on, keep the rows before it, and still refuse an unknown action", async () => {
    const at = journal.entries.find((e) => e.tag === "0016_entries_planned_action")!.idx;
    const throwaway = await createThrowawayDb(name("planned"));
    try {
      await throwaway.migrateBefore(at);
      const user = await throwaway.client.query(
        "INSERT INTO users (email, google_id) VALUES ('p@example.com', 'g-p') RETURNING id",
      );
      const connection = await throwaway.client.query(
        `INSERT INTO assistant_connections (user_id, name, key_hash, access, expires_at)
         VALUES ($1, 'Planner', md5('k'), 'read_write', now() + interval '7 days') RETURNING id`,
        [user.rows[0].id],
      );
      const add = (action: string) =>
        throwaway.client.query(
          `INSERT INTO assistant_changes (user_id, connection_id, connection_name, action, entity_ids, summary, request_key, request_hash)
           VALUES ($1, $2, 'Planner', $3, '{00000000-0000-4000-8000-000000000001}'::uuid[], '{}', md5(random()::text), 'h')`,
          [user.rows[0].id, connection.rows[0].id, action],
        );
      const refused = { code: "23514", constraint: "assistant_changes_action" };
      await add("entries.copied");
      await expect(add("entries.planned")).rejects.toMatchObject(refused);
      await throwaway.migrateAll();
      await expect(add("entries.planned")).resolves.toBeDefined();
      await expect(add("entries.filled")).rejects.toMatchObject(refused);
      const { rows } = await throwaway.client.query("SELECT action FROM assistant_changes ORDER BY created_at, action");
      expect(rows.map((r) => r.action).sort()).toEqual(["entries.copied", "entries.planned"]);
    } finally {
      await throwaway.drop();
    }
  });

  it("add the untracked days while an assistant's change is half way, and neither waits for the other in a ring", async () => {
    const at = journal.entries.find((e) => e.tag === "0021_untracked_days")!.idx;
    const throwaway = await createThrowawayDb(name("untracked"));
    const server = new pg.Client({ connectionString: throwaway.url });
    try {
      await throwaway.migrateBefore(at);
      await server.connect();
      const user = await server.query(
        "INSERT INTO users (email, google_id) VALUES ('u@example.com', 'g-u') RETURNING id",
      );
      const connection = await server.query(
        `INSERT INTO assistant_connections (user_id, name, key_hash, access, expires_at)
         VALUES ($1, 'Halfway', md5('k'), 'read_write', now() + interval '7 days') RETURNING id`,
        [user.rows[0].id],
      );
      // What set_list_left_out does: the user's row first, the record after.
      await server.query("BEGIN");
      await server.query("UPDATE users SET list_left_out_kinds = '{food}' WHERE id = $1", [user.rows[0].id]);
      const migrated = throwaway.migrateAll().then(
        () => "done",
        (err: Error) => err.cause ?? err,
      );
      let waiting = 0;
      for (let polls = 200; polls > 0 && waiting === 0; polls--) {
        await new Promise((resolve) => setTimeout(resolve, 10));
        const { rows } = await server.query(
          `SELECT count(*)::int AS n FROM pg_locks l JOIN pg_stat_activity a ON a.pid = l.pid
            WHERE NOT l.granted AND a.datname = current_database()`,
        );
        waiting = rows[0].n;
      }
      expect(waiting).toBe(1);
      const recorded = await server
        .query(
          `INSERT INTO assistant_changes (user_id, connection_id, connection_name, action, entity_ids, summary, request_key, request_hash)
           VALUES ($1, $2, 'Halfway', 'list_left_out.set', ARRAY[$1]::uuid[], '{}', md5('r'), 'h')`,
          [user.rows[0].id, connection.rows[0].id],
        )
        .then(
          () => "done",
          (err: unknown) => err,
        );
      await server.query("COMMIT");
      expect([recorded, await migrated]).toEqual(["done", "done"]);
    } finally {
      await server.end();
      await throwaway.drop();
    }
  });

  it("add the saved meal favourite from 0017 on, every meal not a favourite, and take its two actions in the record", async () => {
    const at = journal.entries.find((e) => e.tag === "0017_saved_meal_favourites")!.idx;
    const throwaway = await createThrowawayDb(name("mealfav"));
    try {
      await throwaway.migrateBefore(at);
      const user = await throwaway.client.query(
        "INSERT INTO users (email, google_id) VALUES ('f@example.com', 'g-f') RETURNING id",
      );
      const connection = await throwaway.client.query(
        `INSERT INTO assistant_connections (user_id, name, key_hash, access, expires_at)
         VALUES ($1, 'Starrer', md5('k'), 'read_write', now() + interval '7 days') RETURNING id`,
        [user.rows[0].id],
      );
      await throwaway.client.query(
        `INSERT INTO saved_meals (user_id, name, energy_kcal, protein_g, carbs_g, fat_g)
         VALUES ($1, 'Chicken bowl', 640, 42, 60, 20)`,
        [user.rows[0].id],
      );
      const add = (action: string) =>
        throwaway.client.query(
          `INSERT INTO assistant_changes (user_id, connection_id, connection_name, action, entity_ids, summary, request_key, request_hash)
           VALUES ($1, $2, 'Starrer', $3, '{00000000-0000-4000-8000-000000000001}'::uuid[], '{}', md5(random()::text), 'h')`,
          [user.rows[0].id, connection.rows[0].id, action],
        );
      const refused = { code: "23514", constraint: "assistant_changes_action" };
      await add("saved_meal.archived");
      await expect(add("saved_meal.favourite_set")).rejects.toMatchObject(refused);
      await throwaway.migrateAll();
      const meals = await throwaway.client.query("SELECT name, favourite_at FROM saved_meals");
      expect(meals.rows).toEqual([{ name: "Chicken bowl", favourite_at: null }]);
      await expect(add("saved_meal.favourite_set")).resolves.toBeDefined();
      await expect(add("saved_meal.favourite_unset")).resolves.toBeDefined();
      await expect(add("saved_meal.starred")).rejects.toMatchObject(refused);
      const { rows } = await throwaway.client.query("SELECT action FROM assistant_changes");
      expect(rows.map((r) => r.action).sort()).toEqual([
        "saved_meal.archived",
        "saved_meal.favourite_set",
        "saved_meal.favourite_unset",
      ]);
    } finally {
      await throwaway.drop();
    }
  });

  it("add the saved meal description from 0023 on, none on every meal, and take 1 to 500 characters or null", async () => {
    const at = journal.entries.find((e) => e.tag === "0023_saved_meal_description")!.idx;
    const throwaway = await createThrowawayDb(name("mealdesc"));
    const q = (text: string, values: unknown[] = []) => throwaway.client.query(text, values);
    try {
      await throwaway.migrateBefore(at);
      const user = await q("INSERT INTO users (email, google_id) VALUES ('d@example.com', 'g-d') RETURNING id");
      await q(
        `INSERT INTO saved_meals (user_id, name, energy_kcal, protein_g, carbs_g, fat_g)
         VALUES ($1, 'Chicken bowl', 640, 42, 60, 20)`,
        [user.rows[0].id],
      );
      await throwaway.migrateAll();
      const description = async () => (await q("SELECT description FROM saved_meals")).rows[0].description;
      expect(await description()).toBeNull();
      const describe = (text: string | null) => q("UPDATE saved_meals SET description = $1", [text]);
      const refused = { code: "23514", constraint: "saved_meals_description_len" };
      await expect(describe("x".repeat(501))).rejects.toMatchObject(refused);
      await expect(describe("")).rejects.toMatchObject(refused);
      await describe("ä".repeat(500));
      expect(await description()).toHaveLength(500);
      await describe(null);
    } finally {
      await throwaway.drop();
    }
  });

  it("take a change to what the list leaves out in the record from 0019 on, keep the rows before it, and still refuse an unknown action", async () => {
    const at = journal.entries.find((e) => e.tag === "0019_list_left_out_action")!.idx;
    const throwaway = await createThrowawayDb(name("leftout"));
    try {
      await throwaway.migrateBefore(at);
      const user = await throwaway.client.query(
        "INSERT INTO users (email, google_id) VALUES ('l@example.com', 'g-l') RETURNING id",
      );
      const connection = await throwaway.client.query(
        `INSERT INTO assistant_connections (user_id, name, key_hash, access, expires_at)
         VALUES ($1, 'Filterer', md5('k'), 'read_write', now() + interval '7 days') RETURNING id`,
        [user.rows[0].id],
      );
      const add = (action: string) =>
        throwaway.client.query(
          `INSERT INTO assistant_changes (user_id, connection_id, connection_name, action, entity_ids, summary, request_key, request_hash)
           VALUES ($1, $2, 'Filterer', $3, ARRAY[$1]::uuid[], '{}', md5(random()::text), 'h')`,
          [user.rows[0].id, connection.rows[0].id, action],
        );
      const refused = { code: "23514", constraint: "assistant_changes_action" };
      await add("targets.set");
      await expect(add("list_left_out.set")).rejects.toMatchObject(refused);
      await throwaway.migrateAll();
      await expect(add("list_left_out.set")).resolves.toBeDefined();
      await expect(add("list_left_out.cleared")).rejects.toMatchObject(refused);
      const { rows } = await throwaway.client.query("SELECT action FROM assistant_changes");
      expect(rows.map((r) => r.action).sort()).toEqual(["list_left_out.set", "targets.set"]);
    } finally {
      await throwaway.drop();
    }
  });

  it("take a change to a logged batch in the record from 0020 on, keep the rows before it, and still refuse an unknown action", async () => {
    const at = journal.entries.find((e) => e.tag === "0020_cook_changed_action")!.idx;
    const throwaway = await createThrowawayDb(name("cookchanged"));
    try {
      await throwaway.migrateBefore(at);
      const user = await throwaway.client.query(
        "INSERT INTO users (email, google_id) VALUES ('c@example.com', 'g-c') RETURNING id",
      );
      const connection = await throwaway.client.query(
        `INSERT INTO assistant_connections (user_id, name, key_hash, access, expires_at)
         VALUES ($1, 'Cook', md5('k'), 'read_write', now() + interval '7 days') RETURNING id`,
        [user.rows[0].id],
      );
      const add = (action: string) =>
        throwaway.client.query(
          `INSERT INTO assistant_changes (user_id, connection_id, connection_name, action, entity_ids, summary, request_key, request_hash)
           VALUES ($1, $2, 'Cook', $3, ARRAY[$1]::uuid[], '{}', md5(random()::text), 'h')`,
          [user.rows[0].id, connection.rows[0].id, action],
        );
      const refused = { code: "23514", constraint: "assistant_changes_action" };
      await add("cook.logged");
      await expect(add("cook.changed")).rejects.toMatchObject(refused);
      await throwaway.migrateAll();
      await expect(add("cook.changed")).resolves.toBeDefined();
      await expect(add("cook.removed")).rejects.toMatchObject(refused);
      const { rows } = await throwaway.client.query("SELECT action FROM assistant_changes");
      expect(rows.map((r) => r.action).sort()).toEqual(["cook.changed", "cook.logged"]);
    } finally {
      await throwaway.drop();
    }
  });

  it("refuse a Fineli portion unit the API does not name", async () => {
    const throwaway = await createThrowawayDb(name("units"));
    try {
      await throwaway.migrateAll();
      const { rows } = await throwaway.client.query(
        `INSERT INTO foods (source, fineli_id, name, energy_kcal, protein_g, carbs_g, fat_g)
         VALUES ('fineli', 1, 'Kana', 1, 1, 1, 1) RETURNING id`,
      );
      const add = (unit: string) =>
        throwaway.client.query("INSERT INTO food_portions (food_id, fineli_unit, grams) VALUES ($1, $2, 10)", [
          rows[0].id,
          unit,
        ]);
      await expect(add("PORTTBL")).rejects.toMatchObject({
        code: "23514",
        constraint: "food_portions_fineli_unit_known",
      });
      await expect(add("KPL_M")).resolves.toBeDefined();
    } finally {
      await throwaway.drop();
    }
  });

  it("refuse a grocery row the API would refuse: a bad aisle, choice, store, key, a state without seen and a removed item", async () => {
    const throwaway = await createThrowawayDb(name("groceries"));
    const q = (text: string, values: unknown[] = []) => throwaway.client.query(text, values);
    const refused = (constraint: string) => ({ code: "23514", constraint });
    try {
      await throwaway.migrateAll();
      const user = (await q("INSERT INTO users (email, google_id) VALUES ('g@example.com', 'g-g') RETURNING id"))
        .rows[0].id;
      await expect(q("UPDATE users SET grocery_store = 'lidl' WHERE id = $1", [user])).rejects.toMatchObject(
        refused("users_grocery_store"),
      );
      const list = (
        await q(
          "INSERT INTO grocery_lists (id, user_id, from_date, to_date) VALUES (gen_random_uuid(), $1, '2026-12-07', '2026-12-13') RETURNING id",
          [user],
        )
      ).rows[0].id;
      const item = (aisle: string) =>
        q(
          "INSERT INTO grocery_items (id, list_id, user_id, name, aisle) VALUES (gen_random_uuid(), $1, $2, 'Paperi', $3)",
          [list, user, aisle],
        );
      await expect(item("garden")).rejects.toMatchObject(refused("grocery_items_aisle"));
      await expect(item("other")).resolves.toBeDefined();
      const choice = (key: string, value: string) =>
        q("INSERT INTO grocery_choices (user_id, key, choice) VALUES ($1, $2, $3)", [user, key, value]);
      await expect(choice("n:suola", "garden")).rejects.toMatchObject(refused("grocery_choices_choice"));
      const seen = JSON.stringify({ from: "2026-12-07", to: "2026-12-13", recipes: [] });
      const mark = (key: string, state: string | null, withSeen: boolean) =>
        q(
          `INSERT INTO grocery_marks (list_id, user_id, key, state, seen, state_at)
           VALUES ($1, $2, $3, $4, $5::jsonb, CASE WHEN $6 THEN now() END)`,
          [list, user, key, state, withSeen ? seen : null, withSeen],
        );
      await expect(mark("n:suola", "ticked", false)).rejects.toMatchObject(refused("grocery_marks_state_seen"));
      await expect(mark(`h:${list}`, "removed", true)).rejects.toMatchObject(refused("grocery_marks_item_not_removed"));
      await expect(mark("n:suola", "kept", true)).rejects.toMatchObject(refused("grocery_marks_state"));

      // Every key the schemas accept or refuse, Postgres accepts or refuses alike.
      const keys = [
        `f:${list}`,
        `h:${list}`,
        "n:suola",
        `n:${"ä".repeat(80)}`,
        `n:${"🧂".repeat(80)}`,
        "n:a\nb",
        `f:${list.toUpperCase()}`,
        "n:",
        `n:${"a".repeat(81)}`,
        "x:1",
        `h:${list}x`,
        "f:salt",
        `h:${"a".repeat(36)}`,
        `h:${"-".repeat(36)}`,
        `f:${"a".repeat(36)}`,
      ];
      for (const key of keys) {
        const markOk = await mark(key, "ticked", true).then(
          () => true,
          () => false,
        );
        expect([key, markOk]).toEqual([key, GroceryKeySchema.safeParse(key).success]);
        const choiceOk = await choice(key, "frozen").then(
          () => true,
          () => false,
        );
        expect([key, choiceOk]).toEqual([key, GroceryChoiceKeySchema.safeParse(key).success]);
      }
    } finally {
      await throwaway.drop();
    }
  });
});
