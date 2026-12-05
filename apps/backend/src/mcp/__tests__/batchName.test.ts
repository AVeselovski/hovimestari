import { describe, expect, it } from "@jest/globals";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { APP_RULES, WRITE_RULES } from "../appRules.js";
import { READ_TOOLS } from "../tools/index.js";
import { WRITE_TOOLS } from "../tools/writes/index.js";

// The screen calls logging one batch of a recipe "Log a batch", and a connected
// assistant reads the same name. The older name suggested an entry has a
// prepared and an unprepared state, so neither the assistant's text (every
// file under src/mcp, tests included) nor the web's message catalog may say it
// again. The phrase is built from parts so this file does not match itself.

const MCP_DIR = fileURLToPath(new URL("../", import.meta.url));
const CATALOG = fileURLToPath(new URL("../../../../web/messages/en.json", import.meta.url));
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

  it("never appears in its old form in the web's message catalog", () => {
    expect(oldNameLines(CATALOG)).toEqual([]);
  });

  it("is the screen's name in the app rules and in log_cook's description", () => {
    expect(APP_RULES).toContain("The screen calls logging one Log a batch.");
    expect(WRITE_RULES).toContain("log them and log a batch, and change targets.");
    const logCook = WRITE_TOOLS.find((tool) => tool.name === "log_cook");
    expect(logCook?.description).toContain("The screen calls this Log a batch.");
    expect(logCook?.description).toContain("whether it came out different from the recipe or as written");
  });

  it("leaves the tool names as they were, so an assistant's learned calls still work", () => {
    expect(WRITE_TOOLS.map((tool) => tool.name)).toEqual(expect.arrayContaining(["log_cook", "save_cook_as_recipe"]));
    expect(READ_TOOLS.map((tool) => tool.name)).toContain("get_cook");
  });
});
