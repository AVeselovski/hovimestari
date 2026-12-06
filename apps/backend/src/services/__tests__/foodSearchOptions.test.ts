import { describe, expect, it } from "@jest/globals";
import { sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../../db/schema/index.js";
import { nearQuery, searchQuery } from "../foodSearch.js";

// Builds statements only. No query runs, so the pool never connects.
const db = drizzle(new pg.Pool(), { schema });
const USER = "00000000-0000-0000-0000-000000000001";
const words = ["nauta", "jauheliha"];
const marker = sql`${schema.foods.proteinG} > ${"marker-value"}`;

describe("the ranked queries' options", () => {
  it("search: `where` joins the WHERE, before the limit", () => {
    const plain = searchQuery(db, USER, words, { limit: 7 }).toSQL();
    const narrowed = searchQuery(db, USER, words, { limit: 7, where: marker }).toSQL();
    expect(plain.params).not.toContain("marker-value");
    expect(narrowed.params).toContain("marker-value");
    const where = narrowed.sql.slice(narrowed.sql.indexOf(" where "), narrowed.sql.indexOf(" order by "));
    expect(where).toContain('"protein_g" >');
    expect(narrowed.params.at(-1)).toBe(7);
  });

  it("near: `where` joins the WHERE, and the limit stays the near list's own", () => {
    const plain = nearQuery(db, USER, words).toSQL();
    const narrowed = nearQuery(db, USER, words, { where: marker }).toSQL();
    expect(narrowed.params).toContain("marker-value");
    expect(narrowed.params.at(-1)).toBe(plain.params.at(-1));
  });

  it("an absent `where` adds nothing to the statement", () => {
    expect(searchQuery(db, USER, words, { limit: 7, where: undefined }).toSQL()).toEqual(
      searchQuery(db, USER, words, { limit: 7 }).toSQL(),
    );
  });
});
