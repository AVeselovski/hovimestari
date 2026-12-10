import { parseDecimalInput } from "@/lib/decimalInput";
import { formatDecimalForField } from "@/lib/foodFormat";
import type { FigureBounds } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// The Library's sort and figure filter, on Recipes and on Meals: what is in
// force on a list, and the draft the filter sheet holds while it is open.
// Each list filters and sorts with its shared functions (`filterRecipes` and
// `sortRecipes`, `filterMeals` and `sortMeals`), so this file only carries
// the choice and reads what is typed. It computes no figure. A segment's
// sorts are its own, and every segment's list opens by name.
// ---------------------------------------------------------------------------

/** The four bounds, in the order the sheet shows them: protein, then calories, each at least, then at most. */
export const BOUND_KEYS = ["minProteinG", "maxProteinG", "minEnergyKcal", "maxEnergyKcal"] as const;

/** The order and the bounds in force on a list. `S` is the segment's sorts, all of which have "name". */
export interface ListFilter<S extends string> {
  sort: S;
  bounds: FigureBounds;
}

export type BoundKey = (typeof BOUND_KEYS)[number];

/** A list by name with no bound: what a segment opens on. */
export const NO_FILTER: ListFilter<"name"> = { sort: "name", bounds: {} };

/** How many bounds are set. */
export function boundCount(bounds: FigureBounds): number {
  return BOUND_KEYS.filter((key) => bounds[key] !== undefined).length;
}

/** What Filter counts on its corner: each bound set, and a sort other than by name. */
export function filterCount(filter: ListFilter<string>): number {
  return boundCount(filter.bounds) + (filter.sort === "name" ? 0 : 1);
}

/** The filter sheet's fields: the sort, and each bound as typed. */
export type FilterDraft<S extends string> = { sort: S } & Record<BoundKey, string>;

/** Why a typed bound is refused: not a number, or a number that may hold a thousands group. */
export type BoundError = "invalid" | "group";

export function draftOf<S extends string>(filter: ListFilter<S>): FilterDraft<S> {
  const typed = (key: BoundKey): string => {
    const value = filter.bounds[key];
    return value === undefined ? "" : formatDecimalForField(value, "en");
  };
  return {
    sort: filter.sort,
    minProteinG: typed("minProteinG"),
    maxProteinG: typed("maxProteinG"),
    minEnergyKcal: typed("minEnergyKcal"),
    maxEnergyKcal: typed("maxEnergyKcal"),
  };
}

/** A draft with nothing set: by name, every bound empty. */
export const EMPTY_DRAFT: FilterDraft<"name"> = draftOf(NO_FILTER);

/**
 * The filter a draft comes to, or the bounds it cannot read. An empty bound
 * is not set. A bound is a number from 0 up with one decimal at most, the
 * precision a list's figures are shown and compared at.
 */
export function readDraft<S extends string>(
  draft: FilterDraft<S>,
): { ok: true; filter: ListFilter<S> } | { ok: false; errors: Partial<Record<BoundKey, BoundError>> } {
  const bounds: FigureBounds = {};
  const errors: Partial<Record<BoundKey, BoundError>> = {};
  for (const key of BOUND_KEYS) {
    const parsed = parseDecimalInput(draft[key], { maxDecimals: 1 });
    if (parsed.kind === "number") bounds[key] = parsed.value;
    else if (parsed.kind !== "empty") errors[key] = parsed.kind;
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, filter: { sort: draft.sort, bounds } };
}
