import { clockFrom } from "@/__tests__/helpers/clock";
import { setTestLocale } from "@/__tests__/helpers/locale";
import type { AssistantChange, AssistantChangeSummary, GroceryChangeSummary } from "@hovimestari/types";
import { changeText, spokenText } from "../_components/changeText";
import { change, EVERY_ACTION, NOW, read, words } from "./changeTextFixtures";

// ---------------------------------------------------------------------------
// The grocery list's changes as the Activity sheet reads them, each from a
// summary of the shape the backend records (services/writes/recorded/
// groceries.ts). Clock and language pinned: the days read as a British phone
// writes a short range, with no year while it is the change's own.
// ---------------------------------------------------------------------------

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
});

afterEach(() => {
  jest.restoreAllMocks();
});

const week = { from: "2026-12-07", to: "2026-12-13" };
const grocery = (action: AssistantChange["action"], summary: GroceryChangeSummary) => read(change(action, summary));

describe("changeText: the grocery list", () => {
  it("reads each action's fixture", () => {
    const shown = (action: keyof typeof EVERY_ACTION) => read(EVERY_ACTION[action]());
    expect(shown("grocery_list.days_set")).toEqual(["Started a grocery list for 7 to 13 Dec"]);
    expect(shown("grocery_list.cleared")).toEqual(["Cleared the grocery list", "For 7 to 13 Dec"]);
    expect(shown("grocery_list.batches_set")).toEqual(["Set Chili con carne to 2 batches", "Was 1 batch"]);
    expect(shown("grocery_list.ticks_set")).toEqual(["Ticked 3 lines", "Sipuli · Kananmuna · Persilja"]);
    expect(shown("grocery_list.item_added")).toEqual([
      "Added Tiskiaine to the grocery list",
      "Amount: 1 pullo",
      "Aisle: Other",
    ]);
    expect(shown("grocery_list.line_changed")).toEqual([
      "Changed Sipuli on the grocery list",
      "Name: Sipuli to Punasipuli",
      "Aisle: Fruit and vegetables to Pantry",
    ]);
    expect(shown("grocery_list.lines_removed")).toEqual([
      "Removed 2 lines from the grocery list",
      "Sipuli · Tiskiaine",
    ]);
  });

  it("says a list moved to new days, or started in place of another, with the days before", () => {
    const moved = {
      entity: "grocery_list",
      change: "days",
      days: { ...week, to: "2026-12-16" },
      before: week,
    } as const;
    expect(grocery("grocery_list.days_set", { ...moved, started: false })).toEqual([
      "Set the grocery list to 7 to 16 Dec",
      "Was 7 to 13 Dec",
    ]);
    const next = { from: "2026-12-14", to: "2026-12-20" };
    expect(grocery("grocery_list.days_set", { ...moved, days: next, started: true })).toEqual([
      "Started a grocery list for 14 to 20 Dec",
      "In place of the list for 7 to 13 Dec",
    ]);
  });

  it("names the year of days outside the change's year, and a range across two months", () => {
    const days = { from: "2026-12-28", to: "2027-01-03" };
    expect(grocery("grocery_list.cleared", { entity: "grocery_list", change: "cleared", days })).toEqual([
      "Cleared the grocery list",
      "For 28 Dec 2026 to 3 Jan 2027",
    ]);
  });

  it("reads one batch and one line in the singular, and no line for a count the plan already had", () => {
    expect(
      grocery("grocery_list.batches_set", {
        entity: "grocery_list",
        change: "batches",
        recipeName: "Lohikeitto",
        from: 1,
        to: 1,
      }),
    ).toEqual(["Set Lohikeitto to 1 batch"]);
    expect(
      grocery("grocery_list.ticks_set", { entity: "grocery_list", change: "ticks", ticked: false, lines: ["Sipuli"] }),
    ).toEqual(["Unticked 1 line", "Sipuli"]);
  });

  it("reads an item without amount words as its aisle alone, under its label", () => {
    expect(
      grocery("grocery_list.item_added", {
        entity: "grocery_list",
        change: "item",
        name: "Talouspaperi",
        amount: null,
        aisle: "pantry",
      }),
    ).toEqual(["Added Talouspaperi to the grocery list", "Aisle: Pantry"]);
  });

  it("reads an amount put back as the plan's on a line of the plan, and as none on an item", () => {
    const amount = { field: "amount", from: "2 kpl", to: null } as const;
    const changed = (item: boolean) =>
      grocery("grocery_list.line_changed", {
        entity: "grocery_list",
        change: "line",
        name: "Sipuli",
        item,
        changes: [amount],
      });
    expect(changed(false)).toEqual(["Changed Sipuli on the grocery list", "Amount: 2 kpl to the plan's amount"]);
    expect(changed(true)).toEqual(["Changed Sipuli on the grocery list", "Amount: 2 kpl to none"]);
  });

  it("says a line was left off the person's lists, or put back on them", () => {
    const leftOff = (to: boolean) =>
      grocery("grocery_list.line_changed", {
        entity: "grocery_list",
        change: "line",
        name: "Vesi",
        item: false,
        changes: [{ field: "leftOff", from: !to, to }],
      });
    expect(leftOff(true)).toEqual(["Changed Vesi on the grocery list", "Left off your lists"]);
    expect(leftOff(false)).toEqual(["Changed Vesi on the grocery list", "Put back on your lists"]);
  });

  it("joins the names it says aloud with and, since a name may hold a comma", () => {
    const w = words();
    const c = change("grocery_list.lines_removed", {
      entity: "grocery_list",
      change: "removed",
      lines: ["Juusto, edam", "Sipuli"],
    });
    expect(spokenText(changeText(c, w), "19 November 2026 at 14:32", w.t)).toBe(
      "Removed 2 lines from the grocery list. Juusto, edam and Sipuli. 19 November 2026 at 14:32.",
    );
  });

  it("reads a grocery summary under another grocery action as a change, and claims nothing more", () => {
    const cleared: AssistantChangeSummary = { entity: "grocery_list", change: "cleared", days: week };
    expect(read(change("grocery_list.ticks_set", cleared))).toEqual(["Made a change"]);
    expect(read(change("entry.added", cleared))).toEqual(["Made a change"]);
  });

  it("reads a grocery change with an action this build does not know as a change", () => {
    // What an installed build shows for a grocery action a newer server records: the guard's line.
    const unknown = change("grocery_list.sorted" as AssistantChange["action"], {
      entity: "grocery_list",
      change: "ticks",
      ticked: true,
      lines: ["Sipuli"],
    });
    expect(read(unknown)).toEqual(["Made a change"]);
  });
});
