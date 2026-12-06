import { describe, expect, it } from "@jest/globals";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { WRITE_RULES } from "../appRules.js";
import { READ_TOOLS } from "../tools/index.js";
import { WRITE_TOOLS } from "../tools/writes/index.js";

// The screen calls logging one batch of a recipe "Log a batch", and a connected
// assistant reads the same name. The older name suggested an entry has a
// prepared and an unprepared state, so the assistant's text (every file under
// src/mcp, tests included) may not say it again. The web's message catalog has
// the same guard in apps/web/messages/__tests__/batchName.test.ts. The phrase
// is built from parts so this file does not match itself.

const MCP_DIR = fileURLToPath(new URL("../", import.meta.url));
const OLD_NAME = new RegExp(`\\b${"as"}\\s+${"made"}\\b`, "i");

/** Every file under `dir`, recursively. */
const filesUnder = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? filesUnder(join(dir, entry.name)) : [join(dir, entry.name)],
  );

/** Each line of `file` that says the old name, as "file:line: text". */
const oldNameLines = (file: string): string[] =>
  readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line, i) => (OLD_NAME.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : []));

describe("the batch's name", () => {
  it("is found by the guard when a line says the old name, and not in a word that only contains it", () => {
    expect(OLD_NAME.test(["Log", "as", "made"].join(" "))).toBe(true);
    expect(OLD_NAME.test("The day it was made, or a batch made as written.")).toBe(false);
  });

  it("never appears in its old form under src/mcp", () => {
    const files = filesUnder(MCP_DIR);
    expect(files.length).toBeGreaterThan(20);
    expect(files.flatMap(oldNameLines)).toEqual([]);
  });

  it("is the screen's name in the write rules and in log_cook's description", () => {
    expect(WRITE_RULES).toContain("log them and log a batch, change targets and the grocery list.");
    const logCook = WRITE_TOOLS.find((tool) => tool.name === "log_cook");
    expect(logCook?.description).toContain("The screen calls this Log a batch.");
    expect(logCook?.description).toContain("whether it came out different from the recipe or as written");
  });

  it("leaves the tool names as they were, so an assistant's learned calls still work", () => {
    expect(WRITE_TOOLS.map((tool) => tool.name)).toEqual(expect.arrayContaining(["log_cook", "save_cook_as_recipe"]));
    expect(READ_TOOLS.map((tool) => tool.name)).toContain("get_cook");
  });
});
