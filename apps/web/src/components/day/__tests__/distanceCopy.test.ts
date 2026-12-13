import { RANGES } from "@/components/day/__tests__/support";
import { positionOf, type DayReading } from "@hovimestari/types";
import { renderHook } from "@testing-library/react";
import { useTranslations } from "next-intl";
import { distanceCopy, distanceForms, longestDistances, readingDistances } from "../distanceCopy";

// A distance of zero is the one a reading has exactly on its upper bound:
// below and above are at least a tenth away. It says "At the upper bound".

const summaryT = () => renderHook(() => useTranslations("day.summary")).result.current;

const reading = (energyKcal: number, proteinG: number): DayReading => ({
  figures: { energyKcal, proteinG, carbsG: 0, fatG: 0 },
  energy: positionOf(energyKcal, RANGES.energyKcal),
  protein: positionOf(proteinG, RANGES.proteinG),
  includesEstimate: false,
});

describe("distanceCopy", () => {
  it("says At the upper bound for a distance of zero within the range, shown and spoken alike", () => {
    const t = summaryT();
    for (const macro of ["energy", "protein"] as const) {
      expect(distanceCopy(t, macro, "within", 0)).toEqual({
        shown: "At the upper bound",
        spoken: "At the upper bound",
      });
    }
  });

  it("keeps every distance above zero in its own words", () => {
    const t = summaryT();
    expect(distanceCopy(t, "energy", "within", 1)).toEqual({
      shown: "1 kcal to the upper bound",
      spoken: "In the range, 1 kcal to the upper bound",
    });
    expect(distanceCopy(t, "protein", "within", 0.1).shown).toBe("0.1 g to the upper bound");
    expect(distanceCopy(t, "protein", "below", 0.1).shown).toBe("0.1 g below the floor");
    expect(distanceCopy(t, "energy", "above", 0.1).shown).toBe("0.1 kcal above the range");
  });
});

describe("distanceForms", () => {
  it("lists the four forms a line keeps room for, the summary's unnamed and the joined lines' named", () => {
    const t = summaryT();
    expect(distanceForms(t, "energy", 2)).toEqual([
      "2\u00a0kcal below the range",
      "2\u00a0kcal to the upper bound",
      "2\u00a0kcal above the range",
      "At the upper bound",
    ]);
    expect(distanceForms(t, "protein", 1, { named: true })).toEqual([
      "1\u00a0g below the floor",
      "1\u00a0g to the upper bound",
      "1\u00a0g above the range",
      "Protein at the upper bound",
    ]);
  });
});

describe("readingDistances", () => {
  it("names each macro at its upper bound, as a line with both distances has no label over each", () => {
    const t = summaryT();
    expect(readingDistances(t, reading(RANGES.energyKcal.upper, RANGES.proteinG.upper))).toEqual({
      parts: ["Calories at the upper bound", "Protein at the upper bound"],
      shown: "Calories at the upper bound · Protein at the upper bound",
      spoken: "Calories at the upper bound. Protein at the upper bound",
    });
    expect(readingDistances(t, reading(RANGES.energyKcal.upper - 1, RANGES.proteinG.upper))?.parts).toEqual([
      "1 kcal to the upper bound",
      "Protein at the upper bound",
    ]);
  });

  it("keeps room for the forms at zero in every line that holds both", () => {
    const parts = longestDistances(summaryT());
    expect(parts).toContainEqual(["Calories at the upper bound", "Protein at the upper bound"]);
    expect(parts).toHaveLength(16);
  });
});
