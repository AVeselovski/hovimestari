import { beforeEach, describe, expect, it } from "@jest/globals";
import path from "node:path";
import { describeWithDb } from "../../../db/__tests__/support/throwawayDb.js";

// Fineli's ingredient and use classes through the import, on a real
// database. A catalogue imported before the import kept the classes has them
// as null. Re-importing the same release fills them, and the report counts
// the foods per grocery aisle.

const A = path.resolve("src/scripts/fineliImport/__tests__/fixtures/release-a");
const T1 = new Date("2026-11-01T10:00:00Z");
const T2 = new Date("2026-11-02T10:00:00Z");
const T3 = new Date("2026-11-03T10:00:00Z");

type Mod = typeof import("../cli.js") & typeof import("../report.js");

await describeWithDb("fineliImportClasses", (suite) => {
  const mod = {} as Mod;
  const args = { dir: A, dryRun: false, allowRetire: false, allowRename: false };
  const classes = async () =>
    (
      await suite.client.query(
        "SELECT fineli_id, fineli_ig_class AS ig, fineli_fu_class AS fu FROM foods WHERE source = 'fineli' ORDER BY fineli_id",
      )
    ).rows as { fineli_id: number; ig: string | null; fu: string | null }[];

  beforeEach(async () => {
    Object.assign(mod, await import("../cli.js"), await import("../report.js"));
    await suite.client.query("TRUNCATE foods CASCADE");
  });

  it("stores each food's classes", async () => {
    await mod.runImport(suite.db, args, T1);
    expect((await classes()).find((r) => r.fineli_id === 858)).toEqual({ fineli_id: 858, ig: "EGG", fu: "EGGS" });
  });

  it("fills the classes of a catalogue without them, counting every food changed, and a second run changes nothing", async () => {
    await mod.runImport(suite.db, args, T1);
    await suite.client.query("UPDATE foods SET fineli_ig_class = NULL, fineli_fu_class = NULL");
    const filled = await mod.runImport(suite.db, args, T2);
    expect(filled.result.foods).toEqual({ inserted: 0, updated: 16, unchanged: 0, revived: 0, archived: 0 });
    expect((await classes()).every((r) => r.ig !== null && r.fu !== null)).toBe(true);
    const again = await mod.runImport(suite.db, args, T3);
    expect(again.result.foods).toEqual({ inserted: 0, updated: 0, unchanged: 16, revived: 0, archived: 0 });
  });

  it.each(["fineli_ig_class", "fineli_fu_class"])("fills %s alone when only it is missing", async (column) => {
    await mod.runImport(suite.db, args, T1);
    await suite.client.query(`UPDATE foods SET ${column} = NULL`);
    const filled = await mod.runImport(suite.db, args, T2);
    expect(filled.result.foods).toMatchObject({ updated: 16, unchanged: 0 });
    expect((await classes()).every((r) => r.ig !== null && r.fu !== null)).toBe(true);
  });

  describe("the report", () => {
    it("counts the foods given a class, and the foods and recipe uses per aisle", async () => {
      const { release, result } = await mod.runImport(suite.db, args, T1);
      const report = mod.formatReport(A, release, result);
      expect(report).toContain("Foods given a class: 16 of 16");
      const block = report.split("\n");
      const at = block.indexOf("Grocery aisles:");
      const lines = block.slice(at + 1, at + 9);
      expect(lines).toEqual([
        "  Fruit and vegetables 1 food, 4 recipe uses",
        "  Bread 1 food, 0 recipe uses",
        "  Meat and fish 1 food, 1 recipe use",
        "  Dairy and eggs 7 foods, 11 recipe uses",
        "  Frozen 3 foods, 1 recipe use",
        "  Pantry 2 foods, 7 recipe uses",
        "  Drinks 0 foods, 0 recipe uses",
        "  Other 1 food, 0 recipe uses",
      ]);
      // Every food read and every recipe use lands in exactly one aisle.
      const uses = lines.map((l) => Number(/, (\d+) recipe uses?$/.exec(l)![1]));
      expect(uses.reduce((a, b) => a + b, 0)).toBe(release.foods.reduce((a, f) => a + f.recipeUses, 0));
    });
  });
});
