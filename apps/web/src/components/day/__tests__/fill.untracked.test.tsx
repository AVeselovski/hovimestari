import { setTestLocale } from "@/__tests__/helpers/locale";
import { daySummaryOf } from "@/lib/daySummary";
import type { FillProposal as Answer, DaySummary } from "@hovimestari/types";
import { render, screen } from "@testing-library/react";
import { FillDays } from "../FillDays";
import { FillProposal } from "../FillProposal";
import { proposalOf } from "../fillState";
import { FakeDays } from "./fakeDays";
import { fakePropose } from "./fakeFills";
import { meal } from "./gapHarness";
import { TODAY, dayOf, foodEntry, withoutMark } from "./support";

// Untracked days in the fill sheet: a marked day is named, not offered, and
// one marked elsewhere while the sheet is open shows its figures alone.

const TOMORROW = "2026-11-17";
const WEDNESDAY = "2026-11-18";

beforeEach(() => setTestLocale("en-GB"));

describe("FillDays, an untracked day", () => {
  const show = (days: DaySummary[]) => {
    render(
      <FillDays
        read={{ status: "ready", days }}
        today={TODAY}
        // Ticked, as when the mark came while the sheet was open.
        ticked={new Set(days.map((d) => d.date))}
        onTick={jest.fn()}
        noneChosen={false}
        boxId={(date) => date}
      />,
    );
  };

  it("says Untracked in place of the distances and cannot be ticked", () => {
    show([
      daySummaryOf(dayOf([], TODAY)),
      daySummaryOf(dayOf([foodEntry("Quark", 250)], TOMORROW, TODAY, undefined, true)),
    ]);
    const tomorrow = screen.getByRole("checkbox", { name: "Tomorrow" });
    expect(tomorrow).toBeDisabled();
    expect(tomorrow).not.toBeChecked();
    expect(tomorrow).toHaveAccessibleDescription("Untracked");
    const today = screen.getByRole("checkbox", { name: "Today" });
    expect(today).toBeEnabled();
    expect(today).toHaveAccessibleDescription(/below/);
  });

  it("says Untracked before No targets, and a day without the field reads as not marked", () => {
    const old = withoutMark(daySummaryOf(dayOf([], WEDNESDAY, TODAY)));
    show([daySummaryOf(dayOf([], TOMORROW, TODAY, null, true)), old]);
    expect(screen.getByRole("checkbox", { name: "Tomorrow" })).toHaveAccessibleDescription("Untracked");
    expect(screen.getByRole("checkbox", { name: "Wed 18 Nov" })).toHaveAccessibleDescription(/below/);
  });
});

describe("FillProposal, a day marked while the sheet was open", () => {
  /** What the server answers for today and tomorrow, with `marked` untracked. */
  function answer(marked: string[]): Answer {
    const server = new FakeDays([foodEntry("Quark", 250, { date: TOMORROW, status: "planned" })]);
    for (const m of [meal("Chicken curry", 620, 48), meal("Egg salad", 300, 20)]) server.meals.set(m.id, m);
    server.untracked = new Set(marked);
    return fakePropose(server, { dates: [TODAY, TOMORROW], shownBefore: [] });
  }
  const show = (from: Answer) =>
    render(
      <FillProposal
        proposal={proposalOf(from)}
        today={TODAY}
        inert={false}
        proposing={false}
        held={false}
        onBack={() => {}}
        onSwap={() => {}}
        onRemove={() => {}}
      />,
    );
  /** What a day's group shows: without the hidden forms that keep a line's room. */
  const shown = (date: string): string => {
    const copy = group(date).cloneNode(true) as HTMLElement;
    copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove());
    return copy.textContent ?? "";
  };
  const group = (date: string) => document.querySelector<HTMLElement>(`[data-fill-date="${date}"]`)!;

  it("shows its planned figures with no item, no distance and the word", () => {
    show(answer([TOMORROW]));
    expect(group(TOMORROW).querySelectorAll("[data-fill-row]")).toHaveLength(0);
    expect(shown(TOMORROW)).toContain("148 kcal");
    expect(shown(TOMORROW)).toContain("Untracked");
    expect(shown(TOMORROW)).not.toMatch(/below|above|floor|range/);
    // The other day is proposed for as always.
    expect(group(TODAY).querySelectorAll("[data-fill-row]").length).toBeGreaterThan(0);
    expect(shown(TODAY)).not.toContain("Untracked");
    expect(shown(TODAY)).toMatch(/below/);
  });

  it("carries the mark by truthiness", () => {
    const from = answer([]);
    const old = withoutMark(from.days[0]!);
    const days = proposalOf({
      ...from,
      days: [old, { ...from.days[1]!, untracked: true }],
    }).days;
    expect(days.map((d) => d.untracked)).toEqual([false, true]);
  });
});
