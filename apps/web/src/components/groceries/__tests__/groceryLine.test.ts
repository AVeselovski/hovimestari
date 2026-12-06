import { seenOf } from "@/components/groceries/groceryLine";
import { build, idOf, lineOf, named, recipe } from "./groceryFixtures";

// What a press sends as `seen` is what the server keeps: one rule, `seenToKeep`, on both sides.

describe("seenOf", () => {
  it("leaves out a recipe that gives the line no amount, and sends recipe ids in lower case", () => {
    const plain = recipe("Keitto", 4, { 7: 4 }, [named("Suola")]);
    const measured = recipe("Pata", 4, { 8: 4 }, [named("Suola", 1, "tsp")]);
    const list = build({ recipes: [plain, measured] });
    const line = lineOf(list, "n:suola");
    expect(line.sources.map((s) => s.name)).toEqual(["Keitto", "Pata"]);
    const shouted = { ...line, sources: line.sources.map((s) => ({ ...s, id: s.id.toUpperCase() })) };
    expect(seenOf(shouted, { from: "2026-12-07", to: "2026-12-13" })).toEqual({
      from: "2026-12-07",
      to: "2026-12-13",
      recipes: [{ recipeId: idOf("recipe:Pata"), amounts: line.sources[1]!.amounts }],
    });
  });
});
