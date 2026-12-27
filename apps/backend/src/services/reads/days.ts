import {
  averageOfDays,
  daysBetween,
  summarizeDay,
  type Day,
  type DaySummary,
  type DaySummaryList,
  type Entry,
} from "@hovimestari/types";
import { and, between, eq, gte, inArray, lte } from "drizzle-orm";
import { entries, untrackedDays } from "../../db/schema/index.js";
import { entriesOf, entryOf, NO_COOKS, selectEntries } from "../entryRows.js";
import type { ReadContext } from "./context.js";
import { inForceOn, listTargetChanges, targetsOn } from "./targets.js";

// A day is the user's entries on one date. Its two readings and their
// positions come from summarizeDay, the one day summary, shared through
// packages/types.

/** The user's entry `id` as the API shows it, or null when it is not theirs or not there. */
export async function getEntry(ctx: ReadContext, id: string): Promise<Entry | null> {
  const rows = await selectEntries(ctx.db, ctx.userId, eq(entries.id, id));
  const [entry] = await entriesOf(ctx.db, ctx.userId, rows);
  return entry ?? null;
}

/**
 * The user's entries of `ids` that are still there, in the order of `ids`,
 * read in one query. Ids compare without case, as Postgres compares uuids.
 */
export async function entriesStillThere(ctx: ReadContext, ids: readonly string[]): Promise<Entry[]> {
  if (ids.length === 0) return [];
  const rows = await selectEntries(ctx.db, ctx.userId, inArray(entries.id, [...ids]));
  const byId = new Map((await entriesOf(ctx.db, ctx.userId, rows)).map((e) => [e.id.toLowerCase(), e]));
  return ids.flatMap((id): Entry[] => {
    const entry = byId.get(id.toLowerCase());
    return entry ? [entry] : [];
  });
}

/** The dates from `from` to `to` the user marked untracked. */
async function untrackedDatesIn(ctx: ReadContext, from: string, to: string): Promise<Set<string>> {
  const rows = await ctx.db
    .select({ date: untrackedDays.date })
    .from(untrackedDays)
    .where(and(eq(untrackedDays.userId, ctx.userId), between(untrackedDays.date, from, to)));
  return new Set(rows.map((r) => r.date));
}

/**
 * One day: its entries in the order added, its two readings, and where each
 * stands against the targets in force, or that the day is untracked.
 */
export async function getDay(ctx: ReadContext, date: string): Promise<Day> {
  const [inForce, rows, untracked] = await Promise.all([
    targetsOn(ctx, date),
    selectEntries(ctx.db, ctx.userId, eq(entries.date, date)),
    untrackedDatesIn(ctx, date, date),
  ]);
  const list = await entriesOf(ctx.db, ctx.userId, rows);
  return { ...summarizeDay(date, ctx.today, list, inForce?.ranges ?? null, untracked.has(date)), entries: list };
}

/** The dates from `from` to `to`, both included. */
function datesOf(from: string, to: string): string[] {
  const start = Date.parse(`${from}T00:00:00Z`);
  return Array.from({ length: daysBetween(from, to) + 1 }, (_, i) =>
    new Date(start + i * 86_400_000).toISOString().slice(0, 10),
  );
}

/**
 * Every day from `from` to `to` as `getDay` sums it, without the entries.
 * One query for the entries, one for the targets and one for the untracked
 * marks, whatever the range.
 */
async function listDaySummaries(ctx: ReadContext, range: { from: string; to: string }): Promise<DaySummary[]> {
  const [changes, rows, untracked] = await Promise.all([
    listTargetChanges(ctx),
    selectEntries(ctx.db, ctx.userId, and(gte(entries.date, range.from), lte(entries.date, range.to))),
    untrackedDatesIn(ctx, range.from, range.to),
  ]);
  const byDate = new Map<string, Entry[]>();
  for (const row of rows) {
    // The summaries answer no entry, so whether a cook differs is not read.
    const entry = entryOf(row, NO_COOKS);
    const list = byDate.get(entry.date);
    if (list) list.push(entry);
    else byDate.set(entry.date, [entry]);
  }
  return datesOf(range.from, range.to).map((date) =>
    summarizeDay(
      date,
      ctx.today,
      byDate.get(date) ?? [],
      inForceOn(changes, date)?.ranges ?? null,
      untracked.has(date),
    ),
  );
}

/**
 * Every day from `from` to `to`, without entries, and their average day in
 * both readings, from averageOfDays. `GET /days` and `get_days` call it.
 */
export async function getDayRange(ctx: ReadContext, range: { from: string; to: string }): Promise<DaySummaryList> {
  const days = await listDaySummaries(ctx, range);
  return { days, average: averageOfDays(days) };
}

/** Each distinct date of `dates` as a day, in date order. */
export async function getDays(ctx: ReadContext, dates: string[]): Promise<Day[]> {
  return Promise.all([...new Set(dates)].sort().map((date) => getDay(ctx, date)));
}
