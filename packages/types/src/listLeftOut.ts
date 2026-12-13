import { z } from "zod";
import { FilterSourceSchema, sortedSources } from "./savedMeals.js";

// ---------------------------------------------------------------------------
// What the gap's list and every fill leave out: kinds of item, and saved
// meals by their source. A deny list, so a source added later is listed.
// Stored on the user's account. withoutLeftOut in gap.ts applies it.
//
// This file imports savedMeals.ts alone, never gap.ts, days.ts or auth.ts,
// so auth.ts and gap.ts import it without a cycle.
// ---------------------------------------------------------------------------

/** The kinds of item the list holds, in the order a choice stores them. */
export const GAP_KINDS = ["recipe", "saved_meal", "food"] as const;
/** The most saved-meal sources one choice leaves out. */
export const MAX_LEFT_OUT_SOURCES = 50;

/** What the list and the fill leave out. Kinds in GAP_KINDS order, sources trimmed, once each, in Finnish order. */
export const ListLeftOutSchema = z.object({
  kinds: z.array(z.enum(GAP_KINDS)),
  sources: z.array(z.string()),
});
export type ListLeftOut = z.infer<typeof ListLeftOutSchema>;
export type GapKind = (typeof GAP_KINDS)[number];

/** Nothing left out: every item of the library is listed. */
export const NOTHING_LEFT_OUT: ListLeftOut = { kinds: [], sources: [] };

/** Each value once, in the order it first came. */
const once = <T>(values: T[]): T[] => [...new Set(values)];

/**
 * `PUT /me/list-left-out`: the whole choice, replacing the one stored. Sources are trimmed, then a repeated kind
 * or source is dropped, and only then are the limits checked, so a repeat never counts against one.
 */
export const ListLeftOutBodySchema = z.strictObject({
  kinds: z
    .array(z.enum(GAP_KINDS))
    .transform(once)
    .pipe(z.array(z.enum(GAP_KINDS)).max(GAP_KINDS.length)),
  sources: z.array(FilterSourceSchema).transform(once).pipe(z.array(z.string()).max(MAX_LEFT_OUT_SOURCES)),
});
export type ListLeftOutBody = z.infer<typeof ListLeftOutBodySchema>;

/** How many kinds and sources a choice leaves out. */
export const leftOutSize = (leftOut: ListLeftOut): number => leftOut.kinds.length + leftOut.sources.length;

/** The choice as it is stored: kinds once each in GAP_KINDS order, sources once each in Finnish order. */
export function normalLeftOut(body: ListLeftOutBody): ListLeftOut {
  const kinds = GAP_KINDS.filter((kind) => body.kinds.includes(kind));
  return { kinds, sources: sortedSources(body.sources) };
}

/** Whether two lists hold the same values in the same order. */
const sameList = <T>(a: readonly T[], b: readonly T[]): boolean =>
  a.length === b.length && a.every((value, i) => value === b[i]);

/** Whether two stored choices are the same. */
export const sameLeftOut = (a: ListLeftOut, b: ListLeftOut): boolean =>
  sameList(a.kinds, b.kinds) && sameList(a.sources, b.sources);
