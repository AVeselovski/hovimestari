import { describe, expect, it } from "@jest/globals";
import {
  addDays,
  ASSISTANT_CHANGE_ACTIONS,
  AssistantChangeSummarySchema,
  averageOfDays,
  DaySummarySchema,
  DaysUntrackedBodySchema,
  DaysUntrackedResultSchema,
  FillDaySchema,
  MAX_UNTRACKED_DATES,
  proposeFill,
  summarizeDay,
  type DayRow,
  type DaySummary,
  type FillStart,
  type TargetRanges,
} from "../index.js";
import { LIBRARY, LIBRARY_TARGETS } from "./fixtures/gapLibrary.js";

// An untracked day, the one rule: it keeps its entries and its true sums, and
// it is measured against nothing and counted in no average, whatever its
// date. Dates are fixed strings: nothing here reads a clock.

const TODAY = "2026-11-20";
const TARGETS: TargetRanges = { energyKcal: { lower: 1900, upper: 2200 }, proteinG: { lower: 130, upper: 170 } };

const row = (status: DayRow["status"], energyKcal: number, proteinG: number, isEstimate = false): DayRow => ({
  status,
  figures: { energyKcal, proteinG, carbsG: 0, fatG: 0 },
  isEstimate,
});

describe("summarizeDay on an untracked day", () => {
  const rows = [row("eaten", 300, 20.4, true), row("planned", 500, 30)];

  it.each([
    ["a past day", "2026-11-18"],
    ["today", TODAY],
    ["a later day", "2026-11-22"],
  ])("keeps the figures, the counts and the targets of %s, with no positions and no gap", (_, date) => {
    const tracked = summarizeDay(date, TODAY, rows, TARGETS);
    const untracked = summarizeDay(date, TODAY, rows, TARGETS, true);
    // The tracked day is measured, so the nulls below are the mark's doing.
    expect(tracked.untracked).toBe(false);
    expect(tracked.eaten.energy).toEqual({ position: "below", distance: 1600 });
    expect(untracked).toEqual({
      ...tracked,
      untracked: true,
      eaten: { ...tracked.eaten, energy: null, protein: null },
      withPlan: { ...tracked.withPlan, energy: null, protein: null },
      gap: null,
    });
    expect(untracked.eaten.figures.energyKcal).toBe(300);
    expect([untracked.eaten.includesEstimate, untracked.targets]).toEqual([true, TARGETS]);
  });

  it("measures an empty today against nothing: no 1900 kcal left to plan", () => {
    const empty = summarizeDay(TODAY, TODAY, [], TARGETS, true);
    expect([empty.withPlan.energy, empty.withPlan.protein, empty.gap]).toEqual([null, null, null]);
  });

  it("answers the mark on every day, and a day without it is not a day", () => {
    const day = summarizeDay(TODAY, TODAY, rows, TARGETS);
    expect(DaySummarySchema.parse(day).untracked).toBe(false);
    expect(DaySummarySchema.safeParse({ ...day, untracked: undefined }).success).toBe(false);
  });
});

describe("averageOfDays with an untracked day", () => {
  /** Past days of 2000, 2100 and 300 kcal, all eaten, the third with the mark or without. */
  const week = (untracked: boolean): DaySummary[] => [
    summarizeDay("2026-11-16", TODAY, [row("eaten", 2000, 140)], TARGETS),
    summarizeDay("2026-11-17", TODAY, [row("eaten", 2100, 150)], TARGETS),
    summarizeDay("2026-11-18", TODAY, [row("eaten", 300, 10)], TARGETS, untracked),
  ];
  const counted = ["2026-11-16", "2026-11-17"];

  it("leaves it out of both readings: 2050 kcal over two days, never 1467 over three", () => {
    const average = averageOfDays(week(true));
    for (const reading of [average.eaten, average.withPlan]) {
      expect(reading.dates).toEqual(counted);
      expect(reading.figures).toMatchObject({ energyKcal: 2050, proteinG: 145 });
      expect(reading.energy).toEqual({ position: "within", distance: 150 });
    }
    expect(averageOfDays(week(false)).eaten.figures?.energyKcal).toBe(1467);
  });

  it("answers the same with an empty day in the week, tracked or not", () => {
    const empty = (untracked: boolean) => summarizeDay("2026-11-19", TODAY, [], TARGETS, untracked);
    expect(averageOfDays([...week(true), empty(false)])).toEqual(averageOfDays(week(true)));
    expect(averageOfDays([...week(true), empty(true)])).toEqual(averageOfDays(week(true)));
  });

  it("leaves a half-planned later day out of Planned, and its estimate and its targets with it", () => {
    const other: TargetRanges = { ...TARGETS, proteinG: { lower: 140, upper: 180 } };
    const later = summarizeDay("2026-11-22", TODAY, [row("planned", 400, 10, true)], other, true);
    expect(averageOfDays([...week(true), later])).toEqual(averageOfDays(week(true)));
  });

  it("counts no day when every day with entries is untracked", () => {
    const { eaten, withPlan } = averageOfDays([week(true)[2]!]);
    expect([eaten.figures, withPlan.figures, eaten.dates, withPlan.dates]).toEqual([null, null, [], []]);
  });

  it("counts a day from a server that does not answer the mark", () => {
    const old = week(false).map((day) => {
      const lacking: Partial<DaySummary> = { ...day };
      delete lacking.untracked;
      return lacking as DaySummary;
    });
    expect(old[0]).not.toHaveProperty("untracked");
    expect(averageOfDays(old)).toEqual(averageOfDays(week(false)));
  });
});

describe("proposeFill on an untracked day", () => {
  const start = (date: string, untracked?: boolean): FillStart => ({
    date,
    before: summarizeDay(date, TODAY, [row("planned", 1030, 72)], LIBRARY_TARGETS, untracked).withPlan,
    targets: LIBRARY_TARGETS,
    untracked,
  });

  it("proposes nothing for it, with no gap, and fills the days beside it as if it were not there", () => {
    const fill = (days: FillStart[]) => proposeFill({ days, candidates: LIBRARY, uses: [] }).days;
    const [first, marked, last] = fill([start("2026-11-20"), start("2026-11-21", true), start("2026-11-22")]);
    expect(first!.items.length).toBeGreaterThan(0);
    expect(marked).toEqual({
      date: "2026-11-21",
      untracked: true,
      before: start("2026-11-21", true).before,
      targets: LIBRARY_TARGETS,
      gap: null,
      items: [],
      after: start("2026-11-21", true).before,
      afterGap: null,
      closes: false,
    });
    expect([first, last]).toEqual(fill([start("2026-11-20"), start("2026-11-22")]));
    expect([first!.untracked, last!.untracked]).toEqual([false, false]);
  });

  it("reads a proposal from a server without the mark as not untracked", () => {
    const [day] = proposeFill({ days: [start("2026-11-20")], candidates: [], uses: [] }).days;
    expect(FillDaySchema.parse({ ...day, untracked: undefined }).untracked).toBe(false);
  });
});

describe("DaysUntrackedBodySchema", () => {
  const dates = (n: number) => Array.from({ length: n }, (_, i) => addDays("2026-11-01", i));
  const message = (body: unknown) => DaysUntrackedBodySchema.safeParse(body).error?.issues[0]?.message;

  it("takes 1 to 42 dates and the mark, a date twice among them", () => {
    expect(MAX_UNTRACKED_DATES).toBe(42);
    for (const list of [dates(1), dates(42), ["2026-11-01", "2026-11-01"]]) {
      expect(DaysUntrackedBodySchema.parse({ dates: list, untracked: false })).toEqual({
        dates: list,
        untracked: false,
      });
    }
  });

  it("refuses a date that is not a calendar date by its code", () => {
    expect(message({ dates: ["2026-02-30"], untracked: true })).toBe("invalid_date");
    expect(message({ dates: ["today"], untracked: true })).toBe("invalid_date");
  });

  it.each([
    ["no dates", { dates: [], untracked: true }],
    ["43 dates", { dates: dates(43), untracked: true }],
    ["no mark", { dates: dates(1) }],
    ["a mark that is not a boolean", { dates: dates(1), untracked: "true" }],
    ["a field it does not know", { dates: dates(1), untracked: true, reason: "busy" }],
  ])("refuses %s", (_, body) => {
    expect(DaysUntrackedBodySchema.safeParse(body).success).toBe(false);
  });
});

describe("the write's answer and its record", () => {
  it("answers the dates that changed and the days asked for", () => {
    const days = [{ ...summarizeDay(TODAY, TODAY, [], null, true), entries: [] }];
    const answer = { changedDates: [], days };
    expect(DaysUntrackedResultSchema.parse(answer)).toEqual(answer);
  });

  it("records the dates and what they were set to, under days.untracked_set", () => {
    expect(ASSISTANT_CHANGE_ACTIONS.at(-1)).toBe("days.untracked_set");
    const summary = { entity: "days", untracked: false, dates: [TODAY] };
    expect(AssistantChangeSummarySchema.parse(summary)).toEqual(summary);
    expect(AssistantChangeSummarySchema.safeParse({ ...summary, dates: [] }).success).toBe(false);
  });
});
