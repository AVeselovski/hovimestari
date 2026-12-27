import {
  MAX_SHOWN_BEFORE,
  mealGapItem,
  refOf,
  summarizeDay,
  type FillProposal,
  type GapItem,
  type ItemUse,
  type TargetRanges,
} from "@hovimestari/types";
import {
  addShown,
  alternativesBodyOf,
  planEntriesOf,
  proposalOf,
  withoutRow,
  withSwap,
  type FillSheetProposal,
} from "../fillState";
import { meal } from "./gapHarness";

// ---------------------------------------------------------------------------
// The fill sheet's proposal as plain data: what each change to it keeps, and
// what it sends.
// ---------------------------------------------------------------------------

const use = (n: number, date = "2026-11-16"): ItemUse => ({
  kind: "saved_meal",
  id: `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  date,
});

describe("addShown", () => {
  it("keeps each item and date once, whatever the case of its id", () => {
    const a = use(1);
    const upper = { ...a, id: a.id.toUpperCase() };
    expect(addShown([a, use(2)], [upper, use(1, "2026-11-17")])).toEqual([use(2), upper, use(1, "2026-11-17")]);
  });

  it("keeps the newest when there are more than the server takes", () => {
    const earlier = Array.from({ length: MAX_SHOWN_BEFORE }, (_, i) => use(i));
    const more = [use(1000), use(1001)];
    const shown = addShown(earlier, more);
    expect(shown).toHaveLength(MAX_SHOWN_BEFORE);
    expect(shown.slice(-2)).toEqual(more);
    expect(shown[0]).toEqual(use(2));
  });
});

const TODAY = "2026-11-16";
const TOMORROW = "2026-11-17";
const targets: TargetRanges = {
  energyKcal: { lower: 1900, upper: 2200 },
  proteinG: { lower: 140, upper: 180 },
};
const item = (name: string): GapItem => mealGapItem(meal(name, 500, 40));
const curry = item("Chicken curry");
const soup = item("Lentil soup");
const rahka = item("Rahka");
const pasta = item("Tuna pasta");

/** A proposal of `items` by date, as the server answers one, with each item given its slot and id. */
function sheetProposal(items: Record<string, GapItem[]>): FillSheetProposal {
  const answer: FillProposal = {
    days: Object.entries(items).map(([date, its]) => {
      const before = summarizeDay(date, TODAY, [], targets).withPlan;
      const outcome = { after: before, afterGap: null, closes: false };
      return { date, before, targets, untracked: false, gap: null, items: its, ...outcome };
    }),
    repeats: [],
    repeatedItems: [],
    leftOut: { kinds: [], sources: [] },
  };
  return proposalOf(answer);
}

describe("withSwap", () => {
  it("puts the item in the row's slot under a new id, and leaves every other row as it was", () => {
    const p = sheetProposal({ [TODAY]: [curry, soup], [TOMORROW]: [rahka] });
    const [first, second] = p.days[0]!.rows;
    const next = withSwap(p, first!.slot, pasta);
    expect(next.days[0]!.rows[0]).toEqual({ slot: first!.slot, id: expect.any(String), item: pasta });
    expect(next.days[0]!.rows[0]!.id).not.toBe(first!.id);
    expect(next.days[0]!.rows[1]).toBe(second);
    expect(next.days[1]).toBe(p.days[1]);
  });

  it("changes nothing for a slot no longer there", () => {
    const p = sheetProposal({ [TODAY]: [curry] });
    const gone = withoutRow(p, p.days[0]!.rows[0]!.slot);
    expect(withSwap(gone, p.days[0]!.rows[0]!.slot, pasta)).toEqual(gone);
  });
});

describe("withoutRow", () => {
  it("takes the row away and keeps its day, with no rows, as a day the server did propose for", () => {
    const p = sheetProposal({ [TODAY]: [curry], [TOMORROW]: [rahka, soup] });
    const next = withoutRow(p, p.days[0]!.rows[0]!.slot);
    expect(next.days.map((d) => d.date)).toEqual([TODAY, TOMORROW]);
    expect(next.days[0]).toMatchObject({ rows: [], proposedNone: false });
    expect(next.days[1]).toBe(p.days[1]);
  });
});

describe("planEntriesOf", () => {
  it("sends every item in date order and the order shown, each with its row's id and its day", () => {
    const p = sheetProposal({ [TODAY]: [curry, soup], [TOMORROW]: [rahka] });
    const rows = p.days.flatMap((d) => d.rows);
    expect(planEntriesOf(p)).toEqual([
      { ...curry.add, id: rows[0]!.id, date: TODAY },
      { ...soup.add, id: rows[1]!.id, date: TODAY },
      { ...rahka.add, id: rows[2]!.id, date: TOMORROW },
    ]);
    // The same proposal sends the same ids again.
    expect(planEntriesOf(p)).toEqual(planEntriesOf(p));
  });
});

describe("alternativesBodyOf", () => {
  it("sends the whole proposal on screen, the row's date, and the item to replace", () => {
    const p = sheetProposal({ [TODAY]: [curry, soup], [TOMORROW]: [rahka] });
    const next = withoutRow(p, p.days[0]!.rows[1]!.slot);
    const row = next.days[1]!.rows[0]!;
    expect(alternativesBodyOf(next, TOMORROW, row)).toEqual({
      date: TOMORROW,
      proposal: [
        { date: TODAY, add: curry.add },
        { date: TOMORROW, add: rahka.add },
      ],
      replace: refOf(rahka),
    });
  });
});
