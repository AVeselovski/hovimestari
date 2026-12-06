import { describe, expect, it } from "@jest/globals";
import { queryFlag } from "../index.js";

describe("queryFlag", () => {
  it("reads the text true and false, and refuses anything else", () => {
    expect(queryFlag.parse("true")).toBe(true);
    expect(queryFlag.parse("false")).toBe(false);
    for (const text of ["", "0", "False", "on"]) expect(queryFlag.safeParse(text).success).toBe(false);
  });
});
