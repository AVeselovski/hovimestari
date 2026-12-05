import { describe, expect, it } from "@jest/globals";
import { gapOf, summarizeDay, type DayReading, type DayRow, type TargetRanges } from "../index.js";

// The gap of a day: what its planned reading still lacks to reach the protein
// floor and the calorie range, and the room to the upper bound. The worked
// example of the design: targets of 1900 to 2200 kcal and 150 to 200 g, and
// a planned 1030 kcal and 72 g.

const TARGETS: TargetRanges = { energyKcal: { lower: 1900, upper: 2200 }, proteinG: { lower: 150, upper: 200 } };
const TODAY = "2026-12-03";

const reading = (energyKcal: number, proteinG: number, includesEstimate = false): DayReading => ({
  figures: { energyKcal, proteinG, carbsG: 0, fatG: 0 },
  energy: null,
  protein: null,
  includesEstimate,
});

describe("gapOf", () => {
  it("answers the distances of the worked example", () => {
    expect(gapOf("today", TARGETS, reading(1030, 72))).toEqual({
      proteinToFloorG: 78,
      energyToLowerKcal: 870,
      energyToUpperKcal: 1170,
      energyPastUpperKcal: 0,
      closed: false,
      includesEstimate: false,
    });
  });

  it("counts in tenths: 129.9 g against a floor of 130 lacks 0.1, and 130.0 lacks nothing", () => {
    const floor130: TargetRanges = { ...TARGETS, proteinG: { lower: 130, upper: 170 } };
    expect(gapOf("future", floor130, reading(1900, 129.9))?.proteinToFloorG).toBe(0.1);
    expect(gapOf("future", floor130, reading(1900, 129.9))?.closed).toBe(false);
    expect(gapOf("future", floor130, reading(1900, 130.0))?.proteinToFloorG).toBe(0);
    expect(gapOf("future", floor130, reading(1900, 130.0))?.closed).toBe(true);
    // 0.1 + 0.2 is 0.30000000000000004 in floating point. The gap is exact.
    const tenths: TargetRanges = { ...TARGETS, energyKcal: { lower: 0.3, upper: 0.4 } };
    expect(gapOf("today", tenths, reading(0.1, 0))?.energyToLowerKcal).toBe(0.2);
  });

  it("is closed at the floor and the lower bound, and past the upper bound too", () => {
    expect(gapOf("today", TARGETS, reading(1900, 150))).toMatchObject({ closed: true, energyToLowerKcal: 0 });
    expect(gapOf("today", TARGETS, reading(1899.9, 150))?.closed).toBe(false);
    expect(gapOf("today", TARGETS, reading(2300.5, 210))).toEqual({
      proteinToFloorG: 0,
      energyToLowerKcal: 0,
      energyToUpperKcal: 0,
      energyPastUpperKcal: 100.5,
      closed: true,
      includesEstimate: false,
    });
    // Calories in the range and protein short of the floor: still open.
    expect(gapOf("today", TARGETS, reading(2000, 149.9))).toMatchObject({ closed: false, energyToUpperKcal: 200 });
  });

  it("marks a reading that holds an estimate", () => {
    expect(gapOf("today", TARGETS, reading(1030, 72, true))?.includesEstimate).toBe(true);
  });

  it("is null on a past day and on a day without targets", () => {
    expect(gapOf("past", TARGETS, reading(1030, 72))).toBeNull();
    expect(gapOf("today", null, reading(1030, 72))).toBeNull();
    expect(gapOf("future", null, reading(0, 0))).toBeNull();
  });
});

describe("summarizeDay's gap", () => {
  const rows: DayRow[] = [
    { status: "eaten", figures: { energyKcal: 530, proteinG: 40, carbsG: 0, fatG: 0 }, isEstimate: false },
    { status: "planned", figures: { energyKcal: 500, proteinG: 32, carbsG: 0, fatG: 0 }, isEstimate: false },
  ];

  it("reads the planned reading, eaten and planned entries together", () => {
    expect(summarizeDay(TODAY, TODAY, rows, TARGETS).gap).toMatchObject({
      proteinToFloorG: 78,
      energyToLowerKcal: 870,
      energyToUpperKcal: 1170,
    });
  });

  it("is never null on today or a later day with targets, also with no entries", () => {
    expect(summarizeDay(TODAY, TODAY, [], TARGETS).gap).toMatchObject({ proteinToFloorG: 150, closed: false });
    expect(summarizeDay("2026-12-04", TODAY, [], TARGETS).gap).toMatchObject({ energyToLowerKcal: 1900 });
  });

  it("is null on a past day, whatever is on it, and on a day without targets", () => {
    expect(summarizeDay("2026-12-02", TODAY, rows, TARGETS).gap).toBeNull();
    expect(summarizeDay("2026-12-02", TODAY, [], TARGETS).gap).toBeNull();
    expect(summarizeDay(TODAY, TODAY, rows, null).gap).toBeNull();
  });
});
