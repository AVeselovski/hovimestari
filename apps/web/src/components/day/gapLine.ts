import { useAmountLabels, type AmountLabels } from "@/components/log/amountLabel";
import type { LogAgainItem } from "@/components/log/useLogAgain";
import type { Day, DayGap, DayReading, GapItem, Suggestion, TargetRanges } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useMemo, useState } from "react";

// ---------------------------------------------------------------------------
// What the Day tab's "From your library" reads off the day and the list, as
// plain functions: the Planned line, whether the list on screen was answered
// for the planned reading on screen, a row's key and name, what its "+"
// adds, and the order the rows hold.
// ---------------------------------------------------------------------------

/** A day "From your library" shows on: one with a gap, so today or later, with targets. */
export type GapDay = Day & { gap: DayGap; targets: TargetRanges };

/** Whether `day` has a gap, and so a "From your library" section. */
export function hasGap(day: Day): day is GapDay {
  return day.gap !== null && day.targets !== null;
}

/**
 * The one figure the Planned line holds: the calories to the upper bound,
 * while Planned is below the range. Null in every other position, where the
 * summary already shows all there is, and the line is not rendered.
 */
export function plannedToUpper(gap: DayGap): number | null {
  return gap.energyToLowerKcal > 0 ? gap.energyToUpperKcal : null;
}

/** The planned reading as a key: it changes whenever any figure, or whether it holds an estimate, does. */
export function readingKey(reading: DayReading): string {
  const { energyKcal, proteinG, carbsG, fatG } = reading.figures;
  return [energyKcal, proteinG, carbsG, fatG, reading.includesEstimate ? 1 : 0].join("|");
}

/**
 * A gap as a key. The list answers the gap of the reading it ranked against,
 * so a list whose gap differs from the day's was ranked for another plan.
 * Two plans can share a gap, though: once Planned is past the protein floor,
 * a change of protein alone leaves the gap as it was, and the list's "Planned
 * becomes" protein is then a read behind until the next read lands. Telling
 * them apart needs the answer to carry its planned reading.
 */
export function gapKey(gap: DayGap | null): string {
  if (gap === null) return "none";
  return [
    gap.proteinToFloorG,
    gap.energyToLowerKcal,
    gap.energyToUpperKcal,
    gap.energyPastUpperKcal,
    gap.includesEstimate ? 1 : 0,
  ].join("|");
}

/** A suggestion's item by kind and id, the key its row is held under. */
export function suggestionKey(s: GapItem): string {
  if (s.kind === "recipe") return `recipe:${s.recipe.id}`;
  if (s.kind === "saved_meal") return `saved_meal:${s.meal.id}`;
  return `food:${s.food.id}`;
}

/** The item's name, as a suggestion or as an item of a proposal. */
export function suggestionName(s: GapItem): string {
  return s.kind === "recipe" ? s.recipe.name : s.kind === "saved_meal" ? s.meal.name : s.food.name;
}

/** The words an amount is written in, as `useAmountLabels` gives them, and a meal's source after its count. */
export interface SuggestionAmountLabels extends AmountLabels {
  withSource: (amount: string, source: string) => string;
}

/** The words `suggestionAmount` writes in, for every list of library items. */
export function useSuggestionAmountLabels(): SuggestionAmountLabels {
  const tRow = useTranslations("day.row");
  const amounts = useAmountLabels();
  return useMemo(
    () => ({ ...amounts, withSource: (amount: string, source: string) => tRow("withSource", { amount, source }) }),
    [amounts, tRow],
  );
}

/** How the item's amount reads, as an entry row writes it: "1 serving", "2 meals · Calori", "1 × Tub · 200 g". */
export function suggestionAmount(s: GapItem, labels: SuggestionAmountLabels): string {
  if (s.kind === "recipe") return labels.servings(s.add.servings);
  if (s.kind === "saved_meal") {
    const amount = labels.meals(s.add.count);
    return s.meal.source ? labels.withSource(amount, s.meal.source) : amount;
  }
  return labels.food(s.amount);
}

/** What the row's "+" adds: the suggestion's own `add`, at the status `useLogAgain` asks for. */
export function suggestionAgainItem(s: Suggestion, amount: string): LogAgainItem {
  const name = suggestionName(s);
  const add = s.add;
  if (add.kind === "recipe") {
    return {
      kind: "recipe",
      sourceId: add.recipeId,
      name,
      amount,
      body: (id, date, status) => ({
        kind: "recipe",
        id,
        date,
        status,
        recipeId: add.recipeId,
        servings: add.servings,
      }),
    };
  }
  if (add.kind === "saved_meal") {
    return {
      kind: "saved_meal",
      sourceId: add.savedMealId,
      name,
      amount,
      body: (id, date, status) => ({
        kind: "saved_meal",
        id,
        date,
        status,
        savedMealId: add.savedMealId,
        count: add.count,
      }),
    };
  }
  return {
    kind: "food",
    sourceId: add.foodId,
    name,
    amount,
    body: (id, date, status) => ({ kind: "food", id, date, status, foodId: add.foodId, amount: add.amount }),
  };
}

/** The keys of `rows`, in order. */
function keysOf(rows: readonly Suggestion[]): string[] {
  return rows.map(suggestionKey);
}

/** Whether `next` holds `prev`'s keys first, in the same order: rows were only added after the last. */
function extends_(prev: readonly string[], next: readonly string[]): boolean {
  return prev.length <= next.length && prev.every((key, i) => next[i] === key);
}

/**
 * The rows in the order they first showed for one planned reading
 * (`reading`, the list's own gap). A new answer for the same reading changes
 * each row's data in place, drops the rows that are gone and adds the items
 * that are new after the last row, in the answer's order. It moves no row.
 * A new answer for a new reading replaces the rows in the render that shows
 * it. Undefined while `items` is.
 */
export function useHeldRows(
  items: readonly Suggestion[] | undefined,
  reading: string,
): readonly Suggestion[] | undefined {
  // State set during render, so a render React throws away leaves nothing behind.
  // `from` is the answer the rows were last worked out from.
  const [held, setHeld] = useState<
    { reading: string; from: readonly Suggestion[]; rows: readonly Suggestion[] } | undefined
  >(items === undefined ? undefined : { reading, from: items, rows: items });
  if (items === undefined) {
    if (held !== undefined) setHeld(undefined);
    return undefined;
  }
  if (held === undefined || held.reading !== reading) {
    setHeld({ reading, from: items, rows: items });
    return items;
  }
  if (held.from === items) return held.rows;
  const latest = new Map(items.map((item) => [suggestionKey(item), item]));
  const kept = held.rows.flatMap((row) => latest.get(suggestionKey(row)) ?? []);
  const heldKeys = new Set(keysOf(held.rows));
  const rows = [...kept, ...items.filter((item) => !heldKeys.has(suggestionKey(item)))];
  setHeld({ reading, from: items, rows });
  return rows;
}

/**
 * A key for the order of the rows on screen, for `useArmedAfterChange`. It
 * changes with the plan, when the list first shows, and when a row moves or
 * goes. It stays when an answer only changes a row's figures, and when rows
 * are added after the last row of a part with nothing under it: the fitting
 * rows while no row past the bound shows, and the rows past the bound.
 */
export function useRowOrderKey(
  plan: string,
  fitting: readonly Suggestion[] | undefined,
  over: readonly Suggestion[] | undefined,
): string {
  const next = { plan, fitting: fitting === undefined ? null : keysOf(fitting), over: keysOf(over ?? []) };
  const [held, setHeld] = useState({ ...next, count: 0 });
  const same =
    held.plan === next.plan && held.fitting?.join() === next.fitting?.join() && held.over.join() === next.over.join();
  if (same) return `${plan}#${held.count}`;
  const fittingGrew = held.fitting !== null && next.fitting !== null && next.fitting.length > held.fitting.length;
  const moved =
    held.plan !== next.plan ||
    (held.fitting === null) !== (next.fitting === null) ||
    (held.fitting !== null && next.fitting !== null && !extends_(held.fitting, next.fitting)) ||
    !extends_(held.over, next.over) ||
    (fittingGrew && next.over.length > 0);
  const count = moved ? held.count + 1 : held.count;
  setHeld({ ...next, count });
  return `${plan}#${count}`;
}
