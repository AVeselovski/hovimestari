import messages from "../en.json";

// ---------------------------------------------------------------------------
// The screen calls logging one batch of a recipe "Log a batch". The older
// name suggested an entry has a prepared and an unprepared state, so no
// string in the catalog may say it again. Each string is tested whole, so a
// phrase cannot hide across a line break. The phrase is built from parts so
// this file does not match itself. The assistant's text has the same guard in
// apps/backend/src/mcp/__tests__/batchName.test.ts.
// ---------------------------------------------------------------------------

type Tree = { readonly [key: string]: string | Tree };

const OLD_NAME = new RegExp(`\\b${"as"}\\s+${"made"}\\b`, "i");

/** Every string in `tree`, with its key path. */
function strings(tree: Tree, prefix = ""): [string, string][] {
  return Object.entries(tree).flatMap(([key, value]) => {
    const path = prefix ? `${prefix}.${key}` : key;
    return typeof value === "string" ? [[path, value] as [string, string]] : strings(value, path);
  });
}

const ALL = strings(messages as Tree);

describe("the batch's name in the message catalog", () => {
  it("is found by the guard, across a line break too, and not in a word that only contains it", () => {
    expect(OLD_NAME.test(["Log", "as", "made"].join(" "))).toBe(true);
    expect(OLD_NAME.test(["Log", "as\n", "made"].join(" "))).toBe(true);
    expect(OLD_NAME.test("The day it was made, or a batch made as written.")).toBe(false);
  });

  it("never appears in its old form", () => {
    expect(ALL.length).toBeGreaterThan(100);
    expect(ALL.filter(([, value]) => OLD_NAME.test(value)).map(([path]) => path)).toEqual([]);
  });

  it("is the button's name", () => {
    expect(ALL.some(([, value]) => value === "Log a batch")).toBe(true);
  });
});
