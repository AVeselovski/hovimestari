import { RegisterBodySchema } from "@hovimestari/types";
import { beforeEach, expect, it } from "@jest/globals";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  insertFineliFood,
  insertUser,
  SEEDED_TABLES,
  seedOneOfEach,
} from "../../../db/__tests__/support/seedOneOfEach.js";
import { describeWithDb } from "../../../db/__tests__/support/throwawayDb.js";

// The clean-up that runs once on production after the restore
// (scripts/go-live/after-restore.sql), run here without psql: the two
// settings its psql header would set are set directly, then the file's body
// below the marker line runs as it is. The restore proof
// (proof/restoreProof.ts) runs the whole file through psql.

const GO_LIVE = path.resolve("../../scripts/go-live");
const FILE = readFileSync(path.join(GO_LIVE, "after-restore.sql"), "utf8");
const MARKER = "-- go-live: plain SQL below this line\n";
const BODY = FILE.slice(FILE.indexOf(MARKER) + MARKER.length);

/** The tables whose rows go to production as they are: the kept account's rows, the shared foods, the migrations. */
const MOVED = [
  "__drizzle_migrations",
  "cook_ingredients",
  "cooks",
  "entries",
  "food_favourites",
  "food_lookups",
  "food_portions",
  "foods",
  "grocery_batches",
  "grocery_choices",
  "grocery_items",
  "grocery_lists",
  "grocery_marks",
  "recipe_ingredients",
  "recipe_tags",
  "recipes",
  "saved_meals",
  "target_changes",
  "untracked_days",
  "users",
];
/** The tables the clean-up empties. */
const CLEANED = [
  "assistant_changes",
  "assistant_connections",
  "password_reset_tokens",
  "refresh_tokens",
  "removed_entries",
];
/** Columns holding a secret that move on purpose. */
const SECRETS_MOVED = ["__drizzle_migrations.hash", "users.password_hash"];
/** Columns whose name looks like a secret's and holds none: a grocery line's key names a food, a name or an item. */
const NOT_SECRETS = ["grocery_choices.key", "grocery_marks.key"];

const KEPT = "kept@example.com";

await describeWithDb("goLiveAfterRestore", (suite) => {
  let kept: string;
  let other: string;

  /** Runs the clean-up's body as the production database would, and rolls back what a refusal left open. */
  async function cleanUp(keepEmail: string, newEmail: string): Promise<void> {
    await suite.client.query(
      "SELECT set_config('go_live.keep_email', $1, false), set_config('go_live.new_email', $2, false)",
      [keepEmail, newEmail],
    );
    try {
      await suite.client.query(BODY);
    } catch (err) {
      await suite.client.query("ROLLBACK");
      throw err;
    }
  }

  /** Every row of `userId` in every user-owned table, and every shared food and portion. */
  async function rowsOf(userId: string) {
    const out: Record<string, unknown[]> = {};
    for (const table of SEEDED_TABLES) {
      out[table] = (
        await suite.client.query(`SELECT * FROM ${table} t WHERE user_id = $1 ORDER BY t::text`, [userId])
      ).rows;
    }
    out.shared_foods = (await suite.client.query("SELECT * FROM foods WHERE user_id IS NULL ORDER BY id")).rows;
    out.shared_portions = (
      await suite.client.query("SELECT * FROM food_portions WHERE user_id IS NULL ORDER BY id")
    ).rows;
    out.users = (await suite.client.query("SELECT * FROM users ORDER BY id")).rows;
    return out;
  }

  beforeEach(async () => {
    await suite.client.query("TRUNCATE users, foods CASCADE");
    const { rows } = await suite.client.query(
      "INSERT INTO users (email, password_hash) VALUES ($1, 'bcrypt-hash') RETURNING id",
      [KEPT],
    );
    kept = rows[0].id as string;
    other = await insertUser(suite.client);
    await insertFineliFood(suite.client, 900_101);
    await seedOneOfEach(suite.client, kept);
    await seedOneOfEach(suite.client, other);
  });

  it("keeps every moved row of the account, removes the other account whole, empties the cleaned tables and sets the address", async () => {
    const before = await rowsOf(kept);
    const otherProduct = await suite.client.query(
      "SELECT f.id FROM foods f JOIN food_lookups l ON l.food_id = f.id WHERE l.user_id = $1",
      [other],
    );

    await cleanUp(` ${KEPT.toUpperCase()}`, "  Artur.Live@Example.COM ");

    const after = await rowsOf(kept);
    for (const table of MOVED.filter((t) => t !== "users" && t !== "__drizzle_migrations")) {
      expect({ table, rows: after[table] }).toEqual({ table, rows: before[table] });
    }
    for (const table of CLEANED) {
      const { rows } = await suite.client.query(`SELECT count(*)::int AS n FROM ${table}`);
      expect({ table, n: rows[0].n }).toEqual({ table, n: 0 });
    }
    for (const table of SEEDED_TABLES) {
      const { rows } = await suite.client.query(`SELECT count(*)::int AS n FROM ${table} WHERE user_id = $1`, [other]);
      expect({ table, n: rows[0].n }).toEqual({ table, n: 0 });
    }
    // Shared rows stay: the Fineli food and its portion, and the other account's Open Food Facts product.
    expect(after.shared_foods).toEqual(before.shared_foods);
    expect(after.shared_portions).toEqual(before.shared_portions);
    const product = await suite.client.query("SELECT count(*)::int AS n FROM foods WHERE id = $1", [
      otherProduct.rows[0].id,
    ]);
    expect(product.rows[0].n).toBe(1);
    const users = await suite.client.query("SELECT id, email, password_hash FROM users");
    expect(users.rows).toEqual([{ id: kept, email: "artur.live@example.com", password_hash: "bcrypt-hash" }]);
  });

  it("changes nothing when run a second time", async () => {
    await cleanUp(KEPT, "artur.live@example.com");
    const once = await rowsOf(kept);
    await cleanUp("artur.live@example.com", "artur.live@example.com");
    expect(await rowsOf(kept)).toEqual(once);
  });

  it("keeps the address when the same one is given twice", async () => {
    await cleanUp(KEPT, KEPT);
    const { rows } = await suite.client.query("SELECT email FROM users");
    expect(rows).toEqual([{ email: KEPT }]);
  });

  it("refuses an address no account has, and changes nothing", async () => {
    const before = await rowsOf(kept);
    await expect(cleanUp("nobody@example.com", "artur.live@example.com")).rejects.toThrow(
      "No account has the address nobody@example.com. Nothing was changed.",
    );
    expect(await rowsOf(kept)).toEqual(before);
  });

  it("refuses an account without a password, and changes nothing", async () => {
    const before = await rowsOf(other);
    const { rows } = await suite.client.query("SELECT email FROM users WHERE id = $1", [other]);
    await expect(cleanUp(rows[0].email, "artur.live@example.com")).rejects.toThrow("has no password");
    expect(await rowsOf(other)).toEqual(before);
  });

  it.each([
    "artur",
    "artur@",
    "@example.com",
    "artur@example",
    "artur@@example.com",
    "artur live@example.com",
    ".artur@example.com",
    "",
  ])("refuses the new address %p, and changes nothing", async (address) => {
    const before = await rowsOf(kept);
    await expect(cleanUp(KEPT, address)).rejects.toThrow("is not an email address. Nothing was changed.");
    expect(await rowsOf(kept)).toEqual(before);
  });

  it("refuses when deleting the other accounts would take a row of the kept account, and changes nothing", async () => {
    // A row the app never writes: the kept account's favourite on the other account's own food.
    await suite.client.query(
      "INSERT INTO food_favourites (user_id, food_id) SELECT $1, id FROM foods WHERE user_id = $2 LIMIT 1",
      [kept, other],
    );
    const before = await rowsOf(kept);
    await expect(cleanUp(KEPT, KEPT)).rejects.toThrow(
      "Deleting the other accounts would also remove 1 rows of the account you keep and 0 shared foods or portions. Nothing was changed.",
    );
    expect(await rowsOf(kept)).toEqual(before);
  });

  it("accepts exactly the addresses the app's sign-up accepts", async () => {
    const rule = /new_email !~ '((?:[^']|'')+)'/.exec(BODY)![1].replaceAll("''", "'");
    const samples = [
      "a@b.fi",
      "Artur.Live@Example.COM",
      " artur@example.com ",
      "o'brien@example.com",
      "first.last+tag@sub.example.co.uk",
      "x_y-z@a-b.example.org",
      "a..b@example.com",
      ".a@example.com",
      "a.@example.com",
      "a@-example.com",
      "a@example.c",
      "a@example.123",
      "a@example",
      "ä@example.com",
      "a@exämple.com",
      "a b@example.com",
      "a@b@example.com",
      "",
    ];
    for (const sample of samples) {
      const { rows } = await suite.client.query("SELECT lower(btrim($1)) ~ $2 AS accepted", [sample, rule]);
      const app = RegisterBodySchema.shape.email.safeParse(sample).success;
      expect({ sample, accepted: rows[0].accepted }).toEqual({ sample, accepted: app });
    }
  });

  it("names every table as moved or cleaned, so a new table cannot be forgotten", async () => {
    const { rows } = await suite.client.query<{ table: string }>(
      "SELECT tablename AS table FROM pg_tables WHERE schemaname IN ('public', 'drizzle') ORDER BY 1",
    );
    expect(rows.map((r) => r.table)).toEqual([...MOVED, ...CLEANED].sort());
    // What the body deletes outright, beside the other accounts. assistant_changes go by cascade.
    const deleted = [...BODY.matchAll(/DELETE FROM public\.(\w+);/g)].map((m) => m[1]);
    expect([...deleted, "assistant_changes"].sort()).toEqual([...CLEANED].sort());
  });

  it("gives every moved table but users and the migrations a user_id, which the clean-up's recount relies on", async () => {
    const { rows } = await suite.client.query<{ table: string }>(
      "SELECT table_name AS table FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'",
    );
    const withUserId = new Set(rows.map((r) => r.table));
    const without = MOVED.filter((t) => t !== "users" && t !== "__drizzle_migrations" && !withUserId.has(t));
    expect(without).toEqual([]);
  });

  it("cleans every table holding a secret, except the two that move on purpose", async () => {
    const { rows } = await suite.client.query<{ col: string; table: string }>(`
      SELECT table_name || '.' || column_name AS col, table_name AS table FROM information_schema.columns
      WHERE table_schema IN ('public', 'drizzle') AND column_name ~ '(hash|token|secret|key)'`);
    const moved = rows.filter((r) => !CLEANED.includes(r.table) && !NOT_SECRETS.includes(r.col)).map((r) => r.col);
    expect(moved.sort()).toEqual(SECRETS_MOVED);
  });

  it("counts every table that holds an account's rows in counts.sql", async () => {
    const counts = readFileSync(path.join(GO_LIVE, "counts.sql"), "utf8");
    const { rows } = await suite.client.query<{ table: string }>(
      "SELECT table_name AS table FROM information_schema.columns WHERE table_schema = 'public' AND column_name = 'user_id'",
    );
    for (const { table } of rows) {
      const counted = CLEANED.includes(table) ? `FROM public.${table})` : `FROM public.${table} WHERE user_id`;
      expect({ table, counted: counts.includes(counted) }).toEqual({ table, counted: true });
    }
  });
});
