import type { FillProposalAnswer } from "@/lib/api/fills";
import { leftOutOf } from "@/lib/leftOut";
import { newId } from "@/lib/newId";
import {
  fillOutcome,
  MAX_SHOWN_BEFORE,
  refKey,
  refOf,
  repeatedItemsOf,
  type DayGap,
  type DayReading,
  type FillAlternativesBody,
  type GapItem,
  type ItemUse,
  type ListLeftOut,
  type PlanEntry,
  type TargetRanges,
} from "@hovimestari/types";

// ---------------------------------------------------------------------------
// The proposal the fill sheet shows, as plain data and plain functions: the
// server's answer with each item given the two ids the sheet keeps, and the
// changes the person makes to it.
//
// - An item's `id` is the id its entry takes on Add to plan. It is made when
//   the item arrives in a proposal or is swapped in, and kept while the item
//   stays, so a press again after no answer sends the same ids.
// - An item's `slot` is its place in the day. A swap keeps the slot and the
//   row with it, so the row changes in place and keeps its focus. A removal
//   takes the slot away.
// - A day's planned total after its items, its gap after them and whether
//   it closes are never stored: `outcomeOf` works them out with `fillOutcome`
//   from the day's `before` and `targets` as the server answered them, the
//   function the server answers through. So a removal or a swap shows the
//   figure the server would.
// ---------------------------------------------------------------------------

/** One item of the proposal on screen. */
export interface FillRow {
  /** The row's place in its day: kept through a swap. */
  slot: string;
  /** The id the entry takes on Add to plan. */
  id: string;
  item: GapItem;
}

/** One day of the proposal on screen. */
export interface FillSheetDay {
  date: string;
  /** The planned reading the proposal started from, as the server answered it. */
  before: DayReading;
  targets: TargetRanges | null;
  /** The day is marked untracked, so it takes no items and its result has no distances. */
  untracked: boolean;
  rows: FillRow[];
  /** The server proposed nothing for this day: nothing in the library fits under the upper bound. */
  proposedNone: boolean;
}

/** A proposal as the sheet holds it. */
export interface FillSheetProposal {
  days: FillSheetDay[];
  /** What the list left out when the server made the proposal. */
  leftOut: ListLeftOut;
}

/** A proposal as the server answered it, each item with a slot and an id of its own. */
export function proposalOf(answer: FillProposalAnswer): FillSheetProposal {
  return {
    days: answer.days.map((day) => ({
      date: day.date,
      before: day.before,
      targets: day.targets,
      // By truthiness: a server without the field says nothing.
      untracked: Boolean(day.untracked),
      rows: day.items.map((item) => ({ slot: newId(), id: newId(), item })),
      proposedNone: day.items.length === 0,
    })),
    leftOut: leftOutOf(answer),
  };
}

/** The day's planned total with its items, its gap after them, and whether that gap is closed. */
export function outcomeOf(day: FillSheetDay): { after: DayReading; afterGap: DayGap | null; closes: boolean } {
  return fillOutcome(
    day.before,
    day.targets,
    day.rows.map((row) => row.item),
  );
}

/** The proposal without the row in `slot`. */
export function withoutRow(proposal: FillSheetProposal, slot: string): FillSheetProposal {
  return {
    ...proposal,
    days: proposal.days.map((day) =>
      day.rows.some((row) => row.slot === slot) ? { ...day, rows: day.rows.filter((row) => row.slot !== slot) } : day,
    ),
  };
}

/** The proposal with `item` in the row in `slot`, under a new id. The row keeps its place. */
export function withSwap(proposal: FillSheetProposal, slot: string, item: GapItem): FillSheetProposal {
  return {
    ...proposal,
    days: proposal.days.map((day) =>
      day.rows.some((row) => row.slot === slot)
        ? { ...day, rows: day.rows.map((row) => (row.slot === slot ? { slot, id: newId(), item } : row)) }
        : day,
    ),
  };
}

/** The row in `slot`, with its day's date. */
export function rowAt(proposal: FillSheetProposal, slot: string): { date: string; row: FillRow } | null {
  for (const day of proposal.days) {
    const row = day.rows.find((r) => r.slot === slot);
    if (row) return { date: day.date, row };
  }
  return null;
}

/** How many items the proposal holds, and on how many days. */
export function countOf(proposal: FillSheetProposal): { entries: number; days: number } {
  return {
    entries: proposal.days.reduce((n, day) => n + day.rows.length, 0),
    days: proposal.days.filter((day) => day.rows.length > 0).length,
  };
}

/**
 * The dates each item of the proposal is on, of every kind, by its kind and
 * id in lower case. Worked out from the rows on screen, so a swap or a
 * removal changes it at once, and the same from any server.
 */
export function repeatDates(proposal: FillSheetProposal): Map<string, string[]> {
  const repeats = repeatedItemsOf(
    proposal.days.map((day) => ({ date: day.date, items: day.rows.map((row) => row.item) })),
  );
  return new Map(repeats.map((r) => [refKey(r), r.dates]));
}

/** The other dates `row`'s item is proposed on, or none. */
export function otherDates(repeats: Map<string, string[]>, row: FillRow, date: string): string[] {
  return (repeats.get(refKey(refOf(row.item))) ?? []).filter((d) => d !== date);
}

/** What Add to plan sends: every item, in date order and the order shown, each with its id and date. */
export function planEntriesOf(proposal: FillSheetProposal): PlanEntry[] {
  return proposal.days.flatMap((day) => day.rows.map((row) => ({ ...row.item.add, id: row.id, date: day.date })));
}

/** The whole proposal as `POST /fills/alternatives` takes it. */
export function alternativesBodyOf(proposal: FillSheetProposal, date: string, row: FillRow): FillAlternativesBody {
  return {
    date,
    proposal: proposal.days.flatMap((day) => day.rows.map((r) => ({ date: day.date, add: r.item.add }))),
    replace: refOf(row.item),
  };
}

/** The items of the proposal on each date, as `shownBefore` counts them. */
export function shownOf(proposal: FillSheetProposal): ItemUse[] {
  return proposal.days.flatMap((day) => day.rows.map((row) => ({ ...refOf(row.item), date: day.date })));
}

/**
 * `earlier` and `more` together, each item and date once, the latest last,
 * and no more than the server takes: the newest are kept.
 */
export function addShown(earlier: readonly ItemUse[], more: readonly ItemUse[]): ItemUse[] {
  const key = (u: ItemUse): string => `${u.date}|${u.kind}|${u.id.toLowerCase()}`;
  const byKey = new Map(earlier.map((u) => [key(u), u]));
  for (const use of more) {
    byKey.delete(key(use));
    byKey.set(key(use), use);
  }
  return [...byKey.values()].slice(-MAX_SHOWN_BEFORE);
}
