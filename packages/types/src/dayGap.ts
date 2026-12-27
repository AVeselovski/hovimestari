import { z } from "zod";
import type { DayReading, DayRelation } from "./days.js";
import { scaled } from "./figures.js";
import type { TargetRanges } from "./targets.js";

// The gap of a day: what it still lacks with everything on it eaten. It reads
// the planned reading summarizeDay already made, in the integer tenths
// positionOf compares in, so a gap never disagrees with a position. The
// imports of days.ts are types only: days.ts imports this file, and a value
// import back would make a cycle.

/** What a day still lacks with everything on it eaten. Null on a past day, on an untracked day and on a day without targets. */
export const DayGapSchema = z.object({
  /** The floor minus planned protein, or 0 at the floor or past it. */
  proteinToFloorG: z.number(),
  /** The lower bound minus planned kcal, or 0 from the lower bound on. */
  energyToLowerKcal: z.number(),
  /** The upper bound minus planned kcal, or 0 past it. */
  energyToUpperKcal: z.number(),
  /** Planned kcal minus the upper bound, or 0 up to it. */
  energyPastUpperKcal: z.number(),
  /** Protein at the floor or past it, and kcal at the lower bound or past it. */
  closed: z.boolean(),
  /** The planned reading holds an estimate. */
  includesEstimate: z.boolean(),
});

export type DayGap = z.infer<typeof DayGapSchema>;

/** `to - from` in tenths, or 0 when `from` is there already, back as a number with one decimal at most. */
const short = (from: number, to: number): number => Math.max(0, scaled(to, 1) - scaled(from, 1)) / 10;

/**
 * The gap of a day from its `withPlan` reading and the targets in force on
 * it. Null on a past day: a list of things to add to a day that is over would
 * invite logging what was not eaten. Null on a day without targets, and
 * `summarizeDay` passes none for an untracked day.
 */
export function gapOf(relation: DayRelation, targets: TargetRanges | null, withPlan: DayReading): DayGap | null {
  if (relation === "past" || targets === null) return null;
  const { energyKcal, proteinG } = withPlan.figures;
  const proteinToFloorG = short(proteinG, targets.proteinG.lower);
  const energyToLowerKcal = short(energyKcal, targets.energyKcal.lower);
  return {
    proteinToFloorG,
    energyToLowerKcal,
    energyToUpperKcal: short(energyKcal, targets.energyKcal.upper),
    energyPastUpperKcal: short(targets.energyKcal.upper, energyKcal),
    closed: proteinToFloorG === 0 && energyToLowerKcal === 0,
    includesEstimate: withPlan.includesEstimate,
  };
}
