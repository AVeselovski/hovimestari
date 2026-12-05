import { describe, expect, it } from "@jest/globals";
import { journal, readMigration } from "./support/throwawayDb.js";

// The order of the migrations, read from the journal with no database. The
// custom migration that hands the grocery tables to schema_admin must run
// right after the migration that creates them, and name every one of them.

const GROCERY_TABLES = ["grocery_lists", "grocery_batches", "grocery_marks", "grocery_items", "grocery_choices"];

describe("the grocery owner migration", () => {
  const at = journal.entries.findIndex((e) => e.tag.endsWith("_grocery_list"));

  it("sits right after the migration that creates the grocery tables", () => {
    expect(at).toBeGreaterThanOrEqual(0);
    expect(journal.entries[at + 1]?.tag).toMatch(/^\d{4}_grocery_owner$/);
    for (const table of GROCERY_TABLES)
      expect(readMigration(journal.entries[at].tag)).toContain(`CREATE TABLE "${table}"`);
  });

  it("hands each of the five tables to schema_admin, and only inside the guarded block", () => {
    const owner = readMigration(journal.entries[at + 1].tag);
    const guard =
      /IF EXISTS \(SELECT 1 FROM pg_roles WHERE rolname = 'schema_admin'\) AND pg_has_role\('schema_admin', 'MEMBER'\) THEN\n([\s\S]*?)\n\s*END IF;/;
    const block = guard.exec(owner);
    expect(block).not.toBeNull();
    const inside = block![1];
    for (const table of GROCERY_TABLES) expect(inside).toContain(`ALTER TABLE ${table} OWNER TO schema_admin;`);
    // Nothing changes an owner outside the block.
    expect(owner.replace(block![0], "")).not.toMatch(/OWNER TO/i);
  });
});
