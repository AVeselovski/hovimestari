import { fakeAuth } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { useAuth } from "@/contexts/AuthContext";
import { getDay, getDaySummaries } from "@/lib/api/days";
import { planEntries, removeEntries } from "@/lib/api/entries";
import { getFillAlternatives, proposeFill } from "@/lib/api/fills";
import { getTargets } from "@/lib/api/targets";
import type { GapItem } from "@hovimestari/types";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { fakePlan } from "./fakeFills";
import {
  button,
  fillButton,
  fillWorld,
  footerLine,
  nameOf,
  openFill,
  openSheet,
  planCalls,
  propose,
  rowsOf,
  TOMORROW,
} from "./fillHarness";
import { timeout } from "./gapHarness";
import { liveToast, refused, renderDay, type FakeDays } from "./harness";
import { TODAY } from "./support";

// ---------------------------------------------------------------------------
// Fill days on the Day tab: Add to plan, its ids and its Undo, against the fake fill routes, which
// propose, rank and plan through the functions the server answers with
// (fakeFills.ts). The app's today is Monday 16 November 2026, the clock runs
// from noon that day, and dates format as a British phone. The world is in
// fillHarness.ts.
// ---------------------------------------------------------------------------

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/fills", () => ({ proposeFill: jest.fn(), getFillAlternatives: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn().mockResolvedValue({ items: [] }) }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn().mockResolvedValue({ recipes: [] }) }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn().mockResolvedValue({ meals: [] }),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  deleteSavedMeal: jest.fn(),
}));
jest.mock("@/lib/api/entries", () => ({
  addEntry: jest.fn(),
  setEntriesStatus: jest.fn(),
  patchEntry: jest.fn(),
  removeEntry: jest.fn(),
  restoreEntry: jest.fn(),
  copyEntries: jest.fn(),
  removeEntries: jest.fn(),
  planEntries: jest.fn(),
}));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/foods", () => ({
  getFood: jest.fn(),
  searchFoods: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/",
}));

beforeEach(() => {
  clockFrom(`${TODAY}T10:00:00Z`);
  setTestLocale("en-GB");
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
  for (const fn of [
    getDay,
    getDaySummaries,
    getTargets,
    proposeFill,
    getFillAlternatives,
    planEntries,
    removeEntries,
  ]) {
    jest.mocked(fn).mockReset();
  }
});

afterEach(() => {
  jest.restoreAllMocks();
  setDeviceOnline(true);
});

/** The device's connection, as the browser reports it: `navigator.onLine` and the event that follows. */
function setDeviceOnline(online: boolean): void {
  Object.defineProperty(navigator, "onLine", { value: online, configurable: true });
  act(() => {
    window.dispatchEvent(new Event(online ? "online" : "offline"));
  });
  act(() => onlineManager.setOnline(online));
}

/** The next plan lands and its answer is lost. */
function loseNextAnswer(server: FakeDays): void {
  jest.mocked(planEntries).mockImplementationOnce(async (body) => {
    fakePlan(server, body);
    throw timeout();
  });
}

/**
 * The next plan answers nothing and did not land. The sheet cannot tell it
 * from one that landed, so it treats the ids as sent. (One that landed fills
 * the days, and a different proposal or a swap for them finds nothing.)
 */
function loseNextRequest(): void {
  jest.mocked(planEntries).mockImplementationOnce(async () => {
    throw timeout();
  });
}

/** The item leaves the library, as on another device. */
function leaveLibrary(server: FakeDays, item: GapItem): void {
  if (item.kind === "recipe") server.recipes.delete(item.recipe.id);
  else if (item.kind === "saved_meal") server.meals.delete(item.meal.id);
  else server.foods.delete(item.food.id);
}

const removedIds = (): string[] => jest.mocked(removeEntries).mock.calls.flatMap(([ids]) => ids);

describe("Fill days, Add to plan", () => {
  it("plans every item in one request, says so, and Undo removes every entry", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const answer = await propose(sheet, [TOMORROW]);
    const count = answer.days.reduce((n, d) => n + d.items.length, 0);
    const before = server.entries.length;
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent(`Added ${count} entries to the plan.`));
    expect(planCalls()).toHaveLength(1);
    expect(server.entries.length).toBe(before + count);
    expect(server.entries.slice(before).every((e) => e.status === "planned")).toBe(true);

    fireEvent.click(within(liveToast()).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(server.entries.length).toBe(before));
    expect(
      jest
        .mocked(removeEntries)
        .mock.calls.flatMap(([ids]) => ids)
        .sort(),
    ).toEqual(
      planCalls()[0]
        .entries.map((e) => e.id)
        .sort(),
    );
  });

  it("sends the same ids again after no answer, past 60 seconds, and each entry lands once", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    const before = server.entries.length;
    jest.mocked(planEntries).mockImplementationOnce(async (body) => {
      // It lands, and the answer is lost.
      fakePlan(server, body);
      throw timeout();
    });
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("Could not confirm."));

    // A minute and more later, the sheet's ids are still its own.
    clockFrom(`${TODAY}T10:02:00Z`);
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("entries to the plan."));
    expect(planCalls()).toHaveLength(2);
    const ids = (n: number) => planCalls()[n].entries.map((e) => e.id);
    expect(ids(1)).toEqual(ids(0));
    expect(server.entries.length).toBe(before + ids(0).length);

    fireEvent.click(within(liveToast()).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(server.entries.length).toBe(before));
  });
});

describe("Fill days, Add to plan on a server fault", () => {
  it("says it could not save: planning a proposal is a save", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    jest.mocked(planEntries).mockRejectedValueOnce(refused(500, "internal_error"));
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("Could not save. Try again."));
  });
});

describe("Fill days, Add to plan after a change", () => {
  it("removes an entry sent before and since taken out of the proposal, once the next send succeeds", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    const before = server.entries.length;
    loseNextAnswer(server);
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("Could not confirm."));
    const firstIds = planCalls()[0].entries.map((e) => e.id);

    // Taken out after the lost answer: its entry landed and must not stay.
    const row = rowsOf(sheet, TODAY)[0];
    fireEvent.click(within(row).getByRole("button", { name: /^Remove / }));
    await waitFor(() => expect(row.isConnected).toBe(false));
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent(`Added ${firstIds.length - 1} entries to the plan.`));
    const kept = planCalls()[1].entries.map((e) => e.id);
    expect(kept).toEqual(firstIds.filter((id) => kept.includes(id)));
    expect(
      server.entries
        .slice(before)
        .map((e) => e.id)
        .sort(),
    ).toEqual([...kept].sort());

    fireEvent.click(within(liveToast()).getByRole("button", { name: "Undo" }));
    await waitFor(() => expect(server.entries.length).toBe(before));
  });
});

describe("Fill days, the ids after a send that sent nothing or could not confirm", () => {
  it("counts an offline press as no send: the next press removes nothing", async () => {
    fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    setDeviceOnline(false);
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("You are offline."));
    expect(planCalls()).toHaveLength(0);

    // Taken out after the press that sent nothing: there is nothing of it to remove.
    const row = rowsOf(sheet, TODAY)[0];
    fireEvent.click(within(row).getByRole("button", { name: /^Remove / }));
    await waitFor(() => expect(row.isConnected).toBe(false));
    setDeviceOnline(true);
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("entries to the plan."));
    expect(removeEntries).not.toHaveBeenCalled();
  });

  it("removes the earlier proposal's ids once a different one is added", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    const before = server.entries.length;
    loseNextRequest();
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("Could not confirm."));
    const firstIds = planCalls()[0].entries.map((e) => e.id);

    const firstRow = rowsOf(sheet, TODAY)[0];
    fireEvent.click(button(sheet, "Different proposal"));
    await waitFor(() => expect(firstRow.isConnected).toBe(false));
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("entries to the plan."));
    const newIds = planCalls()[1].entries.map((e) => e.id);
    expect(newIds.some((id) => firstIds.includes(id))).toBe(false);
    expect([...removedIds()].sort()).toEqual([...firstIds].sort());
    expect(
      server.entries
        .slice(before)
        .map((e) => e.id)
        .sort(),
    ).toEqual([...newIds].sort());
  });

  it("removes the swapped-out item's entry once the swapped proposal is added", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    const before = server.entries.length;
    loseNextRequest();
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(footerLine(sheet)).toHaveTextContent("Could not confirm."));
    const firstIds = planCalls()[0].entries.map((e) => e.id);

    fireEvent.click(within(rowsOf(sheet, TODAY)[0]).getByRole("button", { name: /^Swap / }));
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s).not.toBe(sheet);
      expect(s!.querySelector("[data-swap-row]")).not.toBeNull();
      return s!;
    });
    fireEvent.click(swapSheet.querySelector<HTMLElement>("[data-swap-row]")!);
    await waitFor(() => expect(openSheet()).toBe(sheet));
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("entries to the plan."));
    const newIds = planCalls()[1].entries.map((e) => e.id);
    const swappedOut = firstIds.filter((id) => !newIds.includes(id));
    expect(swappedOut).toHaveLength(1);
    expect(removedIds()).toEqual(swappedOut);
    expect(
      server.entries
        .slice(before)
        .map((e) => e.id)
        .sort(),
    ).toEqual([...newIds].sort());
  });
});

describe("Fill days, an item gone from the library", () => {
  it("says so when Add to plan meets it, adds nothing, and the sheet goes on", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const answer = await propose(sheet, [TOMORROW]);
    const before = server.entries.length;
    // The first item leaves the library on another device.
    leaveLibrary(server, answer.days[0]!.items[0]!);

    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() =>
      expect(footerLine(sheet)).toHaveTextContent(
        "Something in this proposal is no longer in your library. Ask for a different proposal.",
      ),
    );
    expect(server.entries.length).toBe(before);

    // Taken out wherever it is proposed, the rest adds.
    const goneName = nameOf(rowsOf(sheet, TODAY)[0]);
    for (const row of [...rowsOf(sheet, TODAY), ...rowsOf(sheet, TOMORROW)].filter((r) => nameOf(r) === goneName)) {
      fireEvent.click(within(row).getByRole("button", { name: /^Remove / }));
    }
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("entries to the plan."));
    expect(server.entries.length).toBe(before + planCalls()[1].entries.length);
  });

  it("says so in the swap sheet when another item of the day is gone, and the sheets go on", async () => {
    const server = fillWorld();
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    const answer = await propose(sheet);
    expect(answer.days[0]!.items.length).toBeGreaterThan(1);
    leaveLibrary(server, answer.days[0]!.items[1]!);

    const swap = within(rowsOf(sheet, TODAY)[0]).getByRole("button", { name: /^Swap / });
    fireEvent.click(swap);
    const swapSheet = await waitFor(() => {
      const s = openSheet();
      expect(s).not.toBe(sheet);
      expect(s!.querySelector("[data-swap-body]")).not.toBeNull();
      return s!;
    });
    await within(swapSheet).findByText(
      "Something in this proposal is no longer in your library. Ask for a different proposal.",
    );
    expect(within(swapSheet).queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();

    fireEvent.click(within(swapSheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(openSheet()).toBe(sheet));
    await waitFor(() => expect(swap).toHaveFocus());
    expect(button(sheet, "Different proposal")).not.toHaveAttribute("aria-disabled");
    expect(button(sheet, "Add to plan")).toBeEnabled();
  });
});

describe("Fill days, after Add to plan", () => {
  it("brings Fill days, which holds focus again, into view once the sheet has slid out", async () => {
    fillWorld();
    const scrolled = jest.spyOn(Element.prototype, "scrollIntoView");
    renderDay();
    await screen.findByText("Quark");
    const sheet = await openFill();
    await propose(sheet, [TOMORROW]);
    scrolled.mockClear();
    fireEvent.click(button(sheet, "Add to plan"));
    await waitFor(() => expect(liveToast()).toHaveTextContent("entries to the plan."));
    await waitFor(() => expect(fillButton()).toHaveFocus());
    expect(scrolled.mock.contexts).toContain(fillButton());
    expect(scrolled).toHaveBeenCalledWith({ block: "nearest" });
  });
});
