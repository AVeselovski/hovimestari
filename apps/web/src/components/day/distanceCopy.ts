import { formatTarget } from "@/lib/targetFormat";
import type { DayReading, RangePosition } from "@hovimestari/types";
import type { useTranslations } from "next-intl";
import type { GaugeMacro } from "./Gauge";

// ---------------------------------------------------------------------------
// How far a reading stands from its range, in the summary's own words: "660
// kcal below the range", "38 g below the floor", "At the upper bound". One
// wording for a distance across the app: the summary, and the fill sheet's
// days and results.
// ---------------------------------------------------------------------------

export type SummaryT = ReturnType<typeof useTranslations<"day.summary">>;

/**
 * The distance a line's room is kept for: four digits and a decimal, the
 * longest a person's own range gives (a range up to 9999.9 kcal). A
 * distance of five digits, 10000 kcal past a range, may take one more line.
 */
export const LONGEST_DISTANCE = 8888.8;

export const POSITIONS = ["below", "within", "above"] as const;

/** What a distance line shows, and what it reads aloud: the within form says "In the range" aloud only. */
export interface DistanceCopy {
  shown: string;
  spoken: string;
}

/** How a distance is worded. */
export interface DistanceOptions {
  /**
   * Put the macro's name in the zero form, for a line that holds both
   * distances and so has no label over each: "Protein at the upper bound".
   */
  named?: boolean;
}

/**
 * A reading's distance from its range, in words. A figure exactly on its
 * upper bound says "At the upper bound", the one distance of zero a reading
 * can have: below and above are at least a tenth away.
 */
export function distanceCopy(
  t: SummaryT,
  macro: GaugeMacro,
  position: RangePosition["position"],
  distance: number,
  { named = false }: DistanceOptions = {},
): DistanceCopy {
  const same = (text: string): DistanceCopy => ({ shown: text, spoken: text });
  const values = { distance: formatTarget(distance) };
  if (position === "within" && distance === 0) {
    return same(named ? t(macro === "energy" ? "energyAtUpper" : "proteinAtUpper") : t("atUpper"));
  }
  if (macro === "energy") {
    switch (position) {
      case "below":
        return same(t("energyBelow", values));
      case "within":
        return { shown: t("energyWithin", values), spoken: t("energyWithinSpoken", values) };
      case "above":
        return same(t("energyAbove", values));
    }
  }
  switch (position) {
    case "below":
      return same(t("proteinBelow", values));
    case "within":
      return { shown: t("proteinWithin", values), spoken: t("proteinWithinSpoken", values) };
    case "above":
      return same(t("proteinAbove", values));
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
  const energy = distanceCopy(t, "energy", reading.energy.position, reading.energy.distance, { named: true });
  const protein = distanceCopy(t, "protein", reading.protein.position, reading.protein.distance, { named: true });
  return {
    parts: [energy.shown, protein.shown],
    shown: `${energy.shown} · ${protein.shown}`,
    spoken: `${energy.spoken}. ${protein.spoken}`,
  };
}

/**
 * Every form a distance of `macro` can show at `distance`: below, within and
 * above it, and at the upper bound. A line keeps room for the longest.
 */
export function distanceForms(
  t: SummaryT,
  macro: GaugeMacro,
  distance: number,
  options: DistanceOptions = {},
): string[] {
  return [
    ...POSITIONS.map((p) => distanceCopy(t, macro, p, distance, options).shown),
    distanceCopy(t, macro, "within", 0, options).shown,
  ];
}

/**
 * Every pair of parts `readingDistances` shows at the given distances, and
 * at a distance of zero, for the room a line keeps. The summary's longest,
 * 8888.8, unless a line keeps less. The pairs are every energy form with
 * every protein form, so a new form of each grows the count as n squared.
 */
export function longestDistances(
  t: SummaryT,
  kcal: number = LONGEST_DISTANCE,
  grams: number = LONGEST_DISTANCE,
): ReadingDistances["parts"][] {
  const named = { named: true };
  return distanceForms(t, "energy", kcal, named).flatMap((energy) =>
    distanceForms(t, "protein", grams, named).map((protein): ReadingDistances["parts"] => [energy, protein]),
  );
}
