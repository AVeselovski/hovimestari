import { setTestLocale } from "@/__tests__/helpers/locale";
import { FillProposal } from "@/components/day/FillProposal";
import { proposalOf } from "@/components/day/fillState";
import {
  mealGapItem,
  proposeFill,
  summarizeDay,
  type FillProposal as Answer,
  type TargetRanges,
} from "@hovimestari/types";
import { render } from "@testing-library/react";
import { meal } from "./gapHarness";

// A row's repeat note names the first other day the item is proposed for, as
// that day's heading reads it, and counts the rest: one date at most, so the
// line never grows past the room the row's actions leave it, and a date's own
// commas ("Wed, Nov 18") never read as a list's. "and 2 more" is kept whole
// on one line, with no-break spaces, so the count never leaves its word, and
// so is a date without its year, so it never breaks inside itself. A date
// with its year may break: kept whole it would take a third line at 320px.

const targets: TargetRanges = { energyKcal: { lower: 1900, upper: 2200 }, proteinG: { lower: 140, upper: 180 } };

/** Each day after `first` for `count` days. */
function daysFrom(first: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => {
    const at = new Date(`${first}T12:00:00Z`);
    at.setUTCDate(at.getUTCDate() + i);
    return at.toISOString().slice(0, 10);
  });
}

/** The rule's proposal for `dates` from a library of one small meal: the meal on every day. */
function everyDay(dates: string[], today: string): Answer {
  const egg = mealGapItem(meal("Egg salad", 300, 20));
  const rule = proposeFill({
    days: dates.map((date) => ({ date, before: summarizeDay(date, today, [], targets).withPlan, targets })),
    candidates: [egg],
    uses: [],
  });
  return { ...rule, leftOut: { kinds: [], sources: [] } };
}

/** The repeat note of each day's row, in date order. */
function notesOf(dates: string[], today: string | null, answerToday = today ?? dates[0]): string[] {
  const { container } = render(
    <FillProposal
      proposal={proposalOf(everyDay(dates, answerToday))}
      today={today}
      inert={false}
      proposing={false}
      held={false}
      onBack={() => {}}
      onSwap={() => {}}
      onRemove={() => {}}
    />,
  );
  return [...container.querySelectorAll("[data-fill-repeat]")].map((n) => n.textContent ?? "");
}

beforeEach(() => setTestLocale("en-GB"));

describe("a repeat note", () => {
  it("names the one other day when there is one, as its heading reads it", () => {
    expect(notesOf(daysFrom("2026-11-16", 2), "2026-11-16")).toEqual([
      "Also proposed for tomorrow.",
      "Also proposed for today.",
    ]);
  });

  it("names the first other day and counts the rest, with 1 more for two", () => {
    const notes = notesOf(daysFrom("2026-11-17", 3), "2026-11-16");
    expect(notes).toEqual([
      "Also proposed for Wed\u00a018\u00a0Nov and\u00a01\u00a0more.",
      "Also proposed for tomorrow and\u00a01\u00a0more.",
      "Also proposed for tomorrow and\u00a01\u00a0more.",
    ]);
  });

  it("counts 2 more for three other days and 5 more for six", () => {
    expect(notesOf(daysFrom("2026-11-18", 4), "2026-11-16")[0]).toBe(
      "Also proposed for Thu\u00a019\u00a0Nov and\u00a02\u00a0more.",
    );
    const seven = notesOf(daysFrom("2026-11-16", 7), "2026-11-16");
    expect(seven[0]).toBe("Also proposed for tomorrow and\u00a05\u00a0more.");
    expect(seven[6]).toBe("Also proposed for today and\u00a05\u00a0more.");
  });

  it("keeps a date whole, and its own commas apart from the count, where the language writes them", () => {
    setTestLocale("en-US");
    expect(notesOf(daysFrom("2026-11-18", 4), "2026-11-16")[0]).toBe(
      "Also proposed for Thu,\u00a0Nov\u00a019 and\u00a02\u00a0more.",
    );
  });

  it("gives a date in another year its year, as the day headings do, and lets that longer date break", () => {
    expect(notesOf(daysFrom("2026-12-30", 5), "2026-12-29")[0]).toBe(
      "Also proposed for Thu\u00a031\u00a0Dec and\u00a03\u00a0more.",
    );
    expect(notesOf(daysFrom("2026-12-31", 3), "2026-12-29")[0]).toBe(
      "Also proposed for Fri 1 Jan 2027 and\u00a01\u00a0more.",
    );
  });

  it("names dates only, with no word for a day, while today is not known", () => {
    expect(notesOf(daysFrom("2026-11-16", 2), null, "2026-11-16")).toEqual([
      "Also proposed for Tue\u00a017\u00a0Nov.",
      "Also proposed for Mon\u00a016\u00a0Nov.",
    ]);
  });
});
