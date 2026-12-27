import type { Entry } from "@hovimestari/types";
import { render, screen, within } from "@testing-library/react";
import { DaySummary } from "../DaySummary";
import { dayOf, estimateEntry, foodEntry, RANGES, TODAY } from "./support";

// An untracked day in the summary: its figures as always, "Untracked" once a
// macro where its range was, an empty gauge and no distance, and the room of
// every line as it was, so marking a day moves nothing.

const PAST = "2026-11-15";
const FUTURE = "2026-11-17";
const from = { kind: "from", date: "2026-11-20" } as const;

const squash = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();
/** What an element shows: no invisible form that keeps a line's room, and no visually hidden text. */
function shownText(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll("[data-reserved] > [aria-hidden], .sr-only")) hidden.remove();
  return squash(copy.textContent);
}
const cells = (macro: string) =>
  [...document.querySelectorAll<HTMLElement>(`[data-summary-macro="${macro}"] [data-reading]`)].map(shownText);
const block = (name: string) => screen.getByRole("region", { name });
/**
 * What sets each line's height and place: every element of the summary that
 * takes room, with its classes and the forms that keep a line's room. The
 * gauge's own drawing lies inside a track of a fixed height, so it is left out.
 */
function room(): string[] {
  const summary = document.querySelector("[data-day-summary]")!;
  return [...summary.querySelectorAll<HTMLElement>("h2, p, dl, dt, dd, section, [data-reserved], [data-gauge]")]
    .filter((el) => el.parentElement!.closest("[data-gauge]") === null)
    .map((el) => {
      const forms = [...el.querySelectorAll(':scope > [aria-hidden="true"]')].map((f) => f.textContent);
      return el.matches("[data-gauge]") ? "gauge" : `${el.tagName} ${el.className} ${forms.join("|")}`;
    });
}

const quark = (date: string, overrides: Partial<Entry> = {}) => foodEntry("Quark", 250, { date, ...overrides });
const planned = (date: string) => quark(date, { status: "planned" });
const dinner = (date: string) =>
  estimateEntry("Restaurant dinner", { energyKcal: 900, proteinG: 40, carbsG: 80, fatG: 35 }, { date });

const CASES: [string, string, Entry[], string[]][] = [
  ["a past day", PAST, [quark(PAST)], ["148 kcal", "148 kcal"]],
  ["today", TODAY, [quark(TODAY), planned(TODAY)], ["148 kcal", "296 kcal"]],
  ["a future day", FUTURE, [planned(FUTURE)], ["0 kcal", "148 kcal"]],
  ["an empty past day", PAST, [], ["0 kcal", "0 kcal"]],
  ["a past day with only planned entries", PAST, [planned(PAST)], ["0 kcal", "148 kcal"]],
  ["a day with an estimate", PAST, [quark(PAST), dinner(PAST)], ["≈1048 kcal", "≈1048 kcal"]],
];

describe("DaySummary, an untracked day", () => {
  it.each(CASES)("on %s keeps the figures and says Untracked where each range was", (_name, date, entries, energy) => {
    render(
      <DaySummary date={date} day={dayOf(entries, date, TODAY, RANGES, true)} past={date < TODAY} noTargets={null} />,
    );
    // The figures alone in both readings: no distance and no words for a past day with nothing recorded.
    expect(cells("energy")).toEqual(energy);
    for (const name of ["Calories", "Protein"]) {
      const word = within(block(name)).getByText("Untracked");
      // Read out, and as plain as the range it stands for.
      expect(word.closest("[aria-hidden]")).toBeNull();
      expect(word).toHaveClass("text-ink", "text-xs", "md:text-sm");
    }
    const summary = document.querySelector("[data-day-summary]")!;
    expect(shownText(summary)).not.toMatch(/No entries|Nothing marked eaten|below|above|range|floor| to \d/);
    // The gauge is the empty track: no band, no tick and no fill.
    expect(document.querySelectorAll('[data-gauge="frame"]')).toHaveLength(2);
    expect(document.querySelector("[data-gauge-part]")).toBeNull();
  });

  it.each(CASES)(
    "on %s keeps the room of every line it had before the mark, and after it is off",
    (_n, date, entries) => {
      const at = (untracked: boolean) => (
        <DaySummary
          date={date}
          day={dayOf(entries, date, TODAY, RANGES, untracked)}
          past={date < TODAY}
          noTargets={null}
        />
      );
      const { rerender } = render(at(false));
      const before = room();
      const text = document.querySelector("[data-day-summary]")!.textContent;
      rerender(at(true));
      expect(room()).toEqual(before);
      rerender(at(false));
      expect(room()).toEqual(before);
      expect(document.querySelector("[data-day-summary]")!.textContent).toBe(text);
    },
  );

  it("keeps the notes about what the day holds", () => {
    const day = dayOf([dinner(PAST), planned(PAST)], PAST, TODAY, RANGES, true);
    render(<DaySummary date={PAST} day={day} past noTargets={null} />);
    expect(document.querySelector('[data-note="estimate"]')).toHaveTextContent("These totals include an estimate.");
    expect(document.querySelector('[data-note="unmarked"]')).toHaveTextContent("1 planned entry was not marked eaten.");
  });

  it("without targets says it too, in the lines the day already had", () => {
    const at = (untracked: boolean) => (
      <DaySummary
        date={TODAY}
        day={dayOf([quark(TODAY)], TODAY, TODAY, null, untracked)}
        past={false}
        noTargets={from}
      />
    );
    const { rerender } = render(at(false));
    const before = room();
    expect(screen.queryByText("Untracked")).toBeNull();
    rerender(at(true));
    expect(screen.getAllByText("Untracked")).toHaveLength(2);
    expect(document.querySelector("[data-gauge]")).toBeNull();
    expect(document.querySelector("[data-targets-row]")).toHaveTextContent("Targets apply from");
    expect(cells("energy")).toEqual(["148 kcal", "148 kcal"]);
    expect(room()).toEqual(before);
  });
});
