import { getDaySummaries } from "@/lib/api/days";
import { planEntries } from "@/lib/api/entries";
import { proposeFill } from "@/lib/api/fills";
import type { DaySummary, FillProposal, PlanEntriesBody } from "@hovimestari/types";
import { fireEvent, waitFor, within } from "@testing-library/react";
import { serveFills } from "./fakeFills";
import { meal, world } from "./gapHarness";
import type { FakeDays } from "./harness";
import { mealEntry } from "./support";

// ---------------------------------------------------------------------------
// The world and the reads the fill suites share. Each suite mocks the API
// modules itself, because `jest.mock` applies to the file that calls it.
//
// The world (gapHarness.ts): today holds 250 g of quark against 1900 to 2200
// kcal and 140 to 180 g. The library: Chicken curry, one serving of 620 kcal
// and 48 g; Salmon bowl, 700 kcal and 45 g; Egg salad, 300 kcal and 20 g;
// Pizza, 2400 kcal; Tuna pasta, 550 kcal and 40 g; Lentil soup, 400 kcal and
// 25 g; Rahka, 200 kcal and 24 g. Thursday 19 November is planned at the
// floor and range.
//
// A sheet is found as open (`[role=dialog][data-open]`): a role query also
// finds a sheet that is closing, or hidden behind a stacked one.
// ---------------------------------------------------------------------------

export const TOMORROW = "2026-11-17";
export const WEDNESDAY = "2026-11-18";
export const THURSDAY = "2026-11-19";
export const SUNDAY = "2026-11-22";

/** The world, with Thursday planned at the floor and range, and the fill's routes served. */
export function fillWorld(): FakeDays {
  const { server } = world();
  for (const m of [meal("Tuna pasta", 550, 40), meal("Lentil soup", 400, 25), meal("Rahka", 200, 24)]) {
    server.meals.set(m.id, m);
  }
  server.entries.push(
    mealEntry("Big dinner", 1, { energyKcal: 2000, proteinG: 150, carbsG: 200, fatG: 60 }, { date: THURSDAY }),
  );
  serveFills(server);
  return server;
}

/**
 * The days read answers Sunday without targets, as after the targets were
 * removed on another device: the only way such a day can be in the list.
 */
export function sundayWithoutTargets(server: FakeDays): void {
  jest.mocked(getDaySummaries).mockImplementation(async (from, to) => {
    const range = server.range(from, to);
    const days = range.days.map((d): DaySummary =>
      d.date === SUNDAY
        ? {
            ...d,
            targets: null,
            gap: null,
            withPlan: { ...d.withPlan, energy: null, protein: null },
            eaten: { ...d.eaten, energy: null, protein: null },
          }
        : d,
    );
    return { ...range, days };
  });
}

export const fillButton = (): HTMLElement =>
  within(document.querySelector<HTMLElement>("[data-gap-head]")!).getByRole("button", { name: "Fill days" });

/** The sheet on top now: the swap sheet while it is open, else the fill sheet. */
export function openSheet(): HTMLElement | null {
  const open = [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-open]')];
  return open.find((d) => d.querySelector("[data-swap-body]") !== null) ?? open[0] ?? null;
}
export const fillSheet = (): HTMLElement =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-open]')].find(
    (d) => d.querySelector("[data-fill-view]") !== null,
  )!;

export async function openFill(): Promise<HTMLElement> {
  await waitFor(() => expect(fillButton()).not.toHaveAttribute("aria-disabled"));
  fireEvent.click(fillButton());
  const sheet = await waitFor(() => {
    const s = openSheet();
    expect(s).toHaveAccessibleName("Fill days");
    return s!;
  });
  await waitFor(() => expect(sheet.querySelectorAll("[data-fill-day]")).toHaveLength(7));
  return sheet;
}

export const box = (sheet: HTMLElement, date: string): HTMLInputElement =>
  sheet.querySelector<HTMLInputElement>(`[data-fill-day="${date}"] input[type="checkbox"]`)!;
export const button = (sheet: HTMLElement, name: string | RegExp): HTMLElement =>
  within(sheet).getByRole("button", { name });
export const footerLine = (sheet: HTMLElement): HTMLElement => sheet.querySelector<HTMLElement>("[data-form-error]")!;
export const dayGroup = (sheet: HTMLElement, date: string): HTMLElement =>
  sheet.querySelector<HTMLElement>(`[data-fill-date="${date}"]`)!;
export const resultOf = (sheet: HTMLElement, date: string): string =>
  dayGroup(sheet, date).querySelector("[data-fill-result]")!.textContent ?? "";
export const rowsOf = (sheet: HTMLElement, date: string): HTMLElement[] => [
  ...dayGroup(sheet, date).querySelectorAll<HTMLElement>("[data-fill-row]"),
];
export const nameOf = (row: HTMLElement): string => row.querySelector(".line-clamp-2")!.firstChild!.textContent ?? "";
export const repeatOf = (row: HTMLElement): string => row.querySelector("[data-fill-repeat]")!.textContent ?? "";

/** Ticks `dates` besides the shown day and proposes. Answers the proposal the server sent. */
export async function propose(sheet: HTMLElement, dates: string[] = []): Promise<FillProposal> {
  for (const date of dates) fireEvent.click(box(sheet, date));
  const before = jest.mocked(proposeFill).mock.results.length;
  fireEvent.click(button(sheet, "Propose"));
  await waitFor(() => expect(sheet.querySelector('[data-fill-view="proposal"]')).not.toBeNull());
  return jest.mocked(proposeFill).mock.results[before].value as Promise<FillProposal>;
}

/** "Planned becomes 1982 kcal · 132.0 g.": the result line's figures, as a British phone writes them. */
export function becomes(kcal: number, protein: number): string {
  return `Planned becomes ${Math.round(kcal)} kcal · ${Number(protein.toFixed(1))} g.`;
}

export const planCalls = (): PlanEntriesBody[] => jest.mocked(planEntries).mock.calls.map(([body]) => body);
