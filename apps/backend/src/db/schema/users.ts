import { DEFAULT_TIME_ZONE, GAP_KINDS, MAX_LEFT_OUT_SOURCES, type GapKind } from "@hovimestari/types";
import { sql } from "drizzle-orm";
import { check, pgTable, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    // Always stored trimmed and lower-cased: the Zod schema normalises before any query.
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash"), // null on a Google-only account
    googleId: text("google_id").unique(), // null on a password-only account
    // The language food names are shown in: "fi" or "en".
    foodNameLanguage: text("food_name_language").notNull().default("fi"),
    // An IANA zone name, the one "today" is read in. Checked with Intl before every write, so no CHECK.
    timeZone: text("time_zone").notNull().default(DEFAULT_TIME_ZONE),
    // Set once the first run is behind the user: they went on without targets,
    // or removed a change. Null on a new account. Never cleared.
    firstRunDoneAt: timestamp("first_run_done_at", { withTimezone: true }),
    // The store the grocery list links to: "s_kaupat", or "none" for no store links.
    groceryStore: text("grocery_store").notNull().default("s_kaupat"),
    // What the gap's list and every fill leave out: kinds of item, and saved
    // meals by source. A deny list, so a source added later is listed. Empty
    // arrays leave nothing out. Stored normalised by setListLeftOut.
    listLeftOutKinds: text("list_left_out_kinds")
      .array()
      .$type<GapKind[]>()
      .notNull()
      .default(sql`'{}'::text[]`),
    listLeftOutSources: text("list_left_out_sources")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    // An account always keeps a way in.
    check("users_has_sign_in_method", sql`${t.passwordHash} IS NOT NULL OR ${t.googleId} IS NOT NULL`),
    // Stored lower-case. A mixed-case write fails loudly instead of creating a twin.
    check("users_email_lower", sql`${t.email} = lower(${t.email})`),
    check("users_food_name_language", sql`${t.foodNameLanguage} IN ('fi', 'en')`),
    check("users_grocery_store", sql`${t.groceryStore} IN ('s_kaupat', 'none')`),
    check(
      "users_list_left_out_kinds",
      sql`${t.listLeftOutKinds} <@ ARRAY[${sql.raw(GAP_KINDS.map((k) => `'${k}'`).join(", "))}]::text[]`,
    ),
    check(
      "users_list_left_out_sources",
      sql`cardinality(${t.listLeftOutSources}) <= ${sql.raw(String(MAX_LEFT_OUT_SOURCES))}`,
    ),
  ],
);
