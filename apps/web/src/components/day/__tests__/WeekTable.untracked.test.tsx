import { setTestLocale } from "@/__tests__/helpers/locale";
import { change, overview } from "@/components/targets/__tests__/support";
import type { DaySummary, Entry, TargetChange } from "@hovimestari/types";
import { fireEvent, render, screen } from "@testing-library/react";
import { WeekTable } from "../WeekTable";
import { FakeDays, defaultChanges } from "./fakeDays";
import { foodEntry, withoutMark } from "./support";

// Untracked days in the week: the day's figures stay, "Untracked" stands in
// the gauges' own room, and the average leaves the day out. What holds
// between a week with the mark and without it is that every cell is where it
// was. The pixels are measured in a real browser.

const MONDAY = "2026-11-16";
const TUESDAY = "2026-11-17";
const SUNDAY = "2026-11-22";
const TODAY = "2026-11-20";

beforeEach(() => setTestLocale("en-GB"));

const quark = (date: string, overrides: Partial<Entry> = {}) => foodEntry("Quark", 250, { date, ...overrides });

function server(entries: Entry[], changes: TargetChange[] = defaultChanges()): FakeDays {
  const fake = new FakeDays(entries);
  fake.today = TODAY;
  fake.changes = changes;
  return fake;
}

const onPick = jest.fn();
const table = (fake: FakeDays, change?: (days: DaySummary[]) => DaySummary[]) => {
  const { days, average } = fake.range(MONDAY, SUNDAY);
  return (
    <WeekTable
      from={MONDAY}
      to={SUNDAY}
      kind="current"
      today={TODAY}
      shownDate={TODAY}
      focusShown={false}
      days={change ? change(days) : days}
      average={average}
      overview={overview(fake.changes, TODAY, TODAY)}
      caption="This week"
      onPick={onPick}
    />
  );
};

const row = (date: string) => document.querySelector<HTMLElement>(`[data-week-row="${date}"]`)!;
const word = (date: string) => row(date).querySelector<HTMLElement>("[data-week-untracked]");
const figures = (date: string) =>
  [...row(date).querySelectorAll<HTMLElement>("[data-week-figure]")].map((cell) => {
    const copy = cell.cloneNode(true) as HTMLElement;
    copy.querySelectorAll(".sr-only").forEach((n) => n.remove());
    return copy.textContent;
  });
const average = () => document.querySelector<HTMLElement>("tfoot[data-week-average]")!;
const spanOf = (tr: Element) => [...tr.children].reduce((n, cell) => n + (cell as HTMLTableCellElement).colSpan, 0);

describe("WeekTable, an untracked day", () => {
  it("keeps the day's figures, says Untracked in the gauges' place, and draws no gauge for it", () => {
    const fake = server([quark(MONDAY), quark(TUESDAY)]);
    const { rerender } = render(table(fake));
    const before = figures(MONDAY);
    expect(word(MONDAY)).toBeNull();
    expect(row(MONDAY).querySelectorAll("[data-gauge]").length).toBeGreaterThan(0);

    fake.setUntracked([MONDAY], true);
    rerender(table(fake));
    expect(figures(MONDAY)).toEqual(before);
    expect(word(MONDAY)).toHaveTextContent(/^Untracked$/);
    expect(row(MONDAY).querySelector("[data-gauge]")).toBeNull();
    // The day beside it keeps its gauges.
    expect(word(TUESDAY)).toBeNull();
    expect(row(TUESDAY).querySelectorAll("[data-gauge]").length).toBeGreaterThan(0);
  });

  it("speaks the mark once, with the day's date, and no position for its figures", () => {
    const fake = server([quark(MONDAY)]);
    fake.setUntracked([MONDAY], true);
    render(table(fake));
    const names = screen.getAllByRole("rowheader").map((th) => th.textContent);
    expect(names.filter((name) => name!.includes("Untracked"))).toEqual([row(MONDAY).querySelector("th")!.textContent]);
    expect(word(MONDAY)!.closest('[aria-hidden="true"]')).not.toBeNull();
    expect(row(MONDAY)).not.toHaveTextContent(/below|above|range|floor/);
  });

  // Across states: the same rows, the same columns under them and the same row heights, marked or not.
  it.each([
    ["with entries", [quark(MONDAY)], defaultChanges()],
    ["empty", [], defaultChanges()],
    ["without targets", [quark(MONDAY)], [change("2026-11-18", [1900, 2200], [130, 170])]],
  ])("keeps the row's two lines and its columns, %s", (_name, entries, changes) => {
    const fake = server(entries, changes);
    const { rerender } = render(table(fake));
    const shape = () =>
      [...row(MONDAY).querySelectorAll("tr")].map((tr) => ({
        columns: spanOf(tr),
        // What sets the line's height on each of its cells.
        heights: [
          ...new Set([...tr.children].flatMap((c) => c.className.split(/\s+/).filter((t) => /^(md:)?h-/.test(t)))),
        ],
      }));
    const before = shape();
    const head = document.querySelector("thead")!.outerHTML;
    fake.setUntracked([MONDAY], true);
    rerender(table(fake));
    expect(word(MONDAY)).not.toBeNull();
    expect(shape()).toEqual(before);
    expect(document.querySelector("thead")!.outerHTML).toBe(head);
  });

  it("still opens its day", () => {
    const fake = server([quark(MONDAY)]);
    fake.setUntracked([MONDAY], true);
    render(table(fake));
    fireEvent.click(row(MONDAY).querySelector("button")!);
    expect(onPick).toHaveBeenCalledWith(MONDAY);
  });

  it("reads a day without the field as not marked", () => {
    const fake = server([quark(MONDAY)]);
    // A server from before the field.
    render(table(fake, (days) => days.map(withoutMark)));
    expect(document.querySelector("[data-week-untracked]")).toBeNull();
    expect(document.body).not.toHaveTextContent("Untracked");
  });
});

describe("WeekTable, the average of a week with untracked days", () => {
  it("leaves the day out of both readings", () => {
    const fake = server([quark(MONDAY), foodEntry("Quark", 500, { date: TUESDAY })]);
    const shown = () => average().querySelector('[data-week-average-figure="energy-withPlan"]')!.textContent;
    const { rerender } = render(table(fake));
    const both = shown();
    fake.setUntracked([MONDAY], true);
    rerender(table(fake));
    expect(shown()).not.toBe(both);
    expect(shown()).toContain("average of 1 day");
  });

  it("says No days counted when every day with entries is untracked, and No entries when the week is empty", () => {
    const fake = server([quark(MONDAY)]);
    fake.setUntracked([MONDAY], true);
    const { rerender } = render(table(fake));
    const line = () => average().querySelector("[data-week-average-empty]");
    expect(line()).toHaveTextContent(/^No days counted$/);

    // Marked and empty: there was nothing to count.
    fake.entries = [];
    rerender(table(fake));
    expect(line()).toHaveTextContent(/^No entries$/);
    fake.setUntracked([MONDAY], false);
    rerender(table(fake));
    expect(line()).toHaveTextContent(/^No entries$/);
  });
});
