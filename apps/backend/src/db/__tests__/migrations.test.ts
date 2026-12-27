import { ASSISTANT_CHANGE_ACTIONS } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { journal, readMigration } from "./support/throwawayDb.js";

// The order of the migrations, read from the journal with no database. A
// custom migration that hands new tables to schema_admin must run right after
// the migration that creates them, and name every one of them.

const OWNED = [
  {
    created: "_grocery_list",
    owner: /^\d{4}_grocery_owner$/,
    tables: ["grocery_lists", "grocery_batches", "grocery_marks", "grocery_items", "grocery_choices"],
  },
  { created: "_untracked_days", owner: /^\d{4}_untracked_days_owner$/, tables: ["untracked_days"] },
];

describe.each(OWNED)("the owner migration after $created", ({ created, owner: name, tables }) => {
  const at = journal.entries.findIndex((e) => e.tag.endsWith(created));

  it("sits right after the migration that creates the tables", () => {
    expect(at).toBeGreaterThanOrEqual(0);
    expect(journal.entries[at + 1]?.tag).toMatch(name);
    for (const table of tables) expect(readMigration(journal.entries[at].tag)).toContain(`CREATE TABLE "${table}"`);
  });

  it("hands each table to schema_admin, and only inside the guarded block", () => {
    const owner = readMigration(journal.entries[at + 1].tag);
    const guard =
      /IF EXISTS \(SELECT 1 FROM pg_roles WHERE rolname = 'schema_admin'\) AND pg_has_role\('schema_admin', 'MEMBER'\) THEN\n([\s\S]*?)\n\s*END IF;/;
    const block = guard.exec(owner);
    expect(block).not.toBeNull();
    const inside = block![1];
    for (const table of tables) expect(inside).toContain(`ALTER TABLE ${table} OWNER TO schema_admin;`);
    // Nothing changes an owner outside the block.
    expect(owner.replace(block![0], "")).not.toMatch(/OWNER TO/i);
  });
});

// The record's CHECK is regenerated whenever an action is added. The last
// migration that writes it must name every action the API names, and no other.
describe("the record of changes' action CHECK", () => {
  const latest = [...journal.entries]
    .reverse()
    .map((e) => readMigration(e.tag))
    .find((sql) => sql.includes('ADD CONSTRAINT "assistant_changes_action"'));

  it("names exactly the actions in ASSISTANT_CHANGE_ACTIONS, in the last migration that writes it", () => {
    expect(latest).toBeDefined();
    const check = /ADD CONSTRAINT "assistant_changes_action" CHECK \(.*? IN \(([^)]*)\)\)/.exec(latest!);
    expect(check).not.toBeNull();
    const named = check![1].split(",").map((v) => v.trim().replace(/^'|'$/g, ""));
    expect([...named].sort()).toEqual([...ASSISTANT_CHANGE_ACTIONS].sort());
  });
});
