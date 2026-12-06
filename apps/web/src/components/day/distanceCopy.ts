import { formatTarget } from "@/lib/targetFormat";
import type { DayReading, RangePosition } from "@hovimestari/types";
import type { useTranslations } from "next-intl";
import type { GaugeMacro } from "./Gauge";

// ---------------------------------------------------------------------------
// How far a reading stands from its range, in the summary's own words: "660
// kcal below the range", "38 g below the floor". One wording for a distance
// across the app: the summary, and the fill sheet's days and results.
// ---------------------------------------------------------------------------

export type SummaryT = ReturnType<typeof useTranslations<"day.summary">>;

/**
 * The distance a line's room is kept for: four digits and a decimal, the
 * longest a person's own range gives (a range up to 9999.9 kcal). A
 * distance of five digits, 10000 kcal past a range, may take one more line.
 */
export const LONGEST_DISTANCE = formatTarget(8888.8);

export const POSITIONS = ["below", "within", "above"] as const;

/** What a distance line shows, and what it reads aloud: the within form says "In the range" aloud only. */
export interface DistanceCopy {
  shown: string;
  spoken: string;
}

export function distanceCopy(
  t: SummaryT,
  macro: GaugeMacro,
  position: RangePosition["position"],
  distance: string,
): DistanceCopy {
  const same = (text: string): DistanceCopy => ({ shown: text, spoken: text });
  if (macro === "energy") {
    switch (position) {
      case "below":
        return same(t("energyBelow", { distance }));
      case "within":
        return { shown: t("energyWithin", { distance }), spoken: t("energyWithinSpoken", { distance }) };
      case "above":
        return same(t("energyAbove", { distance }));
    }
  }
  switch (position) {
    case "below":
      return same(t("proteinBelow", { distance }));
    case "within":
      return { shown: t("proteinWithin", { distance }), spoken: t("proteinWithinSpoken", { distance }) };
    case "above":
      return same(t("proteinAbove", { distance }));
  }
}

/** Both distances of a reading: each as shown, all of them as shown, and all of them as read aloud. */
export interface ReadingDistances {
  /** Each distance as shown, calories first: "660 kcal below the range", "38 g below the floor". */
  parts: [string, string];
  /** The parts joined by " · ", as a line shows them. */
  shown: string;
  /** What a screen reader hears: the within form says "In the range" aloud, as on the summary. */
  spoken: string;
}

/** Both distances of a reading, calories first, as the summary orders them. Null on a day without targets. */
export function readingDistances(t: SummaryT, reading: DayReading): ReadingDistances | null {
  if (reading.energy === null || reading.protein === null) return null;
  const energy = distanceCopy(t, "energy", reading.energy.position, formatTarget(reading.energy.distance));
  const protein = distanceCopy(t, "protein", reading.protein.position, formatTarget(reading.protein.distance));
  return {
    parts: [energy.shown, protein.shown],
    shown: `${energy.shown} · ${protein.shown}`,
    spoken: `${energy.spoken}. ${protein.spoken}`,
  };
}

/**
 * Every pair of parts `readingDistances` shows at the given distances, for
 * the room a line keeps. The summary's longest, 8888.8, unless a line keeps
 * less.
 */
export function longestDistances(
  t: SummaryT,
  kcal: string = LONGEST_DISTANCE,
  grams: string = LONGEST_DISTANCE,
): ReadingDistances["parts"][] {
  return POSITIONS.flatMap((energy) =>
    POSITIONS.map((protein): ReadingDistances["parts"] => [
      distanceCopy(t, "energy", energy, kcal).shown,
      distanceCopy(t, "protein", protein, grams).shown,
    ]),
  );
}
