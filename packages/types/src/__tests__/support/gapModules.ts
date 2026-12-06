import { expect } from "@jest/globals";

// days.ts imports dayGap.ts, gap.ts imports both, and gapFill.ts imports all
// three. A value import back from any of them would make an ES module cycle, and whichever file loads first
// would then read a schema before it exists. Each gapModules.*.test.ts loads
// them in its own order. Jest gives every test file a fresh module
// registry, so each order really is the first load.

/** Loads the modules in `order` and checks each one's exports exist. */
export async function loadInOrder(order: readonly ("dayGap" | "days" | "gap" | "gapFill")[]): Promise<void> {
  const loaded: Record<string, Record<string, unknown>> = {};
  for (const name of order) loaded[name] = (await import(`../../${name}.js`)) as Record<string, unknown>;
  const { DaySummarySchema } = loaded.days as { DaySummarySchema: { shape: Record<string, unknown> } };
  expect(DaySummarySchema.shape.gap).toBeDefined();
  expect(typeof loaded.dayGap.gapOf).toBe("function");
  expect(loaded.dayGap.DayGapSchema).toBeDefined();
  expect(typeof loaded.gap.rankCandidates).toBe("function");
  expect(loaded.gap.SuggestionListSchema).toBeDefined();
  if (loaded.gapFill) {
    expect(typeof loaded.gapFill.proposeFill).toBe("function");
    expect(loaded.gapFill.FillProposalSchema).toBeDefined();
  }
}
