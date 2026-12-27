import { describe, expect, it } from "@jest/globals";
import { READ_TOOLS } from "../tools/index.js";
import { WRITE_TOOLS } from "../tools/writes/index.js";

// Every key lists READ_TOOLS, and only a key that can write while writing is
// on lists WRITE_TOOLS (server.ts). So a write tool in READ_TOOLS would reach
// a read key. importBoundary.test.ts keeps the read registry's file from
// importing anything under tools/writes/. This checks the registries themselves.

/** A write tool carries what a read tool never does: its destructive mark and its replay reader. */
const isWriteTool = (tool: object) => "destructive" in tool || "replay" in tool;

describe("the tool registries", () => {
  it("hold the 21 read tools and the 37 write tools", () => {
    expect(READ_TOOLS).toHaveLength(21);
    expect(WRITE_TOOLS.map((tool) => tool.name)).toEqual([
      "log_food",
      "log_saved_meal",
      "log_estimate",
      "log_recipe",
      "update_entry",
      "set_entries_status",
      "copy_entries",
      "plan_entries",
      "remove_entries",
      "restore_entry",
      "create_own_food",
      "update_own_food",
      "add_portion",
      "update_portion",
      "set_favourite",
      "create_saved_meal",
      "update_saved_meal",
      "set_saved_meal_archived",
      "set_saved_meal_favourite",
      "create_recipe",
      "update_recipe",
      "set_recipe_archived",
      "set_recipe_favourite",
      "log_cook",
      "update_cook",
      "save_cook_as_recipe",
      "set_targets",
      "remove_targets",
      "set_list_left_out",
      "set_days_untracked",
      "set_grocery_days",
      "set_grocery_batches",
      "tick_grocery_lines",
      "add_grocery_item",
      "change_grocery_line",
      "remove_grocery_lines",
      "clear_grocery_list",
    ]);
  });

  it("keep every write tool out of READ_TOOLS, by name and by kind", () => {
    const writeNames = new Set(WRITE_TOOLS.map((tool) => tool.name));
    expect(READ_TOOLS.filter((tool) => writeNames.has(tool.name)).map((tool) => tool.name)).toEqual([]);
    expect(READ_TOOLS.filter(isWriteTool).map((tool) => tool.name)).toEqual([]);
    expect(READ_TOOLS.filter((tool) => (WRITE_TOOLS as readonly object[]).includes(tool))).toEqual([]);
  });

  it("make every write tool a write tool, with a request key", () => {
    for (const tool of WRITE_TOOLS) {
      expect(isWriteTool(tool)).toBe(true);
      expect(Object.keys(tool.inputSchema.shape)).toContain("requestKey");
    }
  });

  it("give each tool one name across both", () => {
    const names = [...READ_TOOLS, ...WRITE_TOOLS].map((tool) => tool.name);
    expect(new Set(names).size).toBe(names.length);
  });
});
