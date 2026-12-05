import { expect } from "@jest/globals";

// days.ts imports dayGap.ts, and gap.ts imports both. A value import back
// from either would make an ES module cycle, and whichever file loads first
// would then read a schema before it exists. Each gapModules.*.test.ts loads
// the three in its own order. Jest gives every test file a fresh module
// registry, so each order really is the first load.

/** Loads the three modules in `order` and checks each one's exports exist. */
export async function loadInOrder(order: readonly ("dayGap" | "days" | "gap")[]): Promise<void> {
  const loaded: Record<string, Record<string, unknown>> = {};
  for (const name of order) loaded[name] = (await import(`../../${name}.js`)) as Record<string, unknown>;
  const { DaySummarySchema } = loaded.days as { DaySummarySchema: { shape: Record<string, unknown> } };
  expect(DaySummarySchema.shape.gap).toBeDefined();
  expect(typeof loaded.dayGap.gapOf).toBe("function");
  expect(loaded.dayGap.DayGapSchema).toBeDefined();
  expect(typeof loaded.gap.rankCandidates).toBe("function");
  expect(loaded.gap.SuggestionListSchema).toBeDefined();
}
