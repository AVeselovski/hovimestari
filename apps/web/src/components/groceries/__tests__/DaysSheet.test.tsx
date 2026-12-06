import { describeFormSheetContract } from "@/__tests__/formSheet";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet } from "@/__tests__/sheet";
import { DaysSheet, listHoldsChanges, sharesNoDay } from "@/components/groceries/DaysSheet";
import { TickOutboxProvider } from "@/components/groceries/TickOutboxProvider";
import type { GroceryActions, GroceryOutcome } from "@/components/groceries/useGroceryActions";
import { ToastProvider } from "@/components/ui/Toast";
import type { AuthContextValue } from "@/contexts/AuthContext";
import type { GroceryList } from "@hovimestari/types";
import { fireEvent, render, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { build, day, fakeActions, keyOf, lineOf, NOW, tickMark, week } from "./groceryFixtures";

// The days sheet on its own, with the list's writes faked: the frame every
// form sheet keeps, the days it opens on, and the warning before days that
// start a new list.

jest.mock("@/lib/api/groceries", () => ({ getGroceryList: jest.fn(), setGroceryTicks: jest.fn() }));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

let actions: GroceryActions;
const DONE: GroceryOutcome = { ok: true };

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  mockAuth = fakeAuth("authenticated");
  actions = { ...fakeActions(), setDays: jest.fn().mockResolvedValue(DONE) };
});
afterEach(() => jest.restoreAllMocks());

function withOutbox(ui: ReactElement): ReactElement {
  return (
    <ToastProvider>
      <TickOutboxProvider>{ui}</TickOutboxProvider>
    </ToastProvider>
  );
}

function sheet(): HTMLElement {
  const open = openSheet("Days to shop for");
  if (!open) throw new Error("The days sheet is not open");
  return open;
}
/** A field in the days sheet, open or sliding out: the contract reads it while the sheet closes. */
function field(label: "From" | "To"): HTMLInputElement {
  const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (d) => d.querySelector("h2")?.textContent === "Days to shop for",
  );
  if (!dialog) throw new Error("No days sheet in the document");
  return within(dialog).getByLabelText(label, { selector: "input" }) as HTMLInputElement;
}
const newListLine = () => sheet().querySelector("[data-new-list]")!;

function renderSheet(list: GroceryList): void {
  render(withOutbox(<DaysSheet open returnFocusTo={null} onClose={jest.fn()} list={list} actions={actions} />));
}

/** The week's list with one line ticked. */
function tickedWeek(): GroceryList {
  const list = week();
  return week({ marks: [tickMark(list, lineOf(list, keyOf("onion")))] });
}

describe("DaysSheet", () => {
  describeFormSheetContract({
    endsInLine: false,
    name: /^days to shop for$/i,
    panelClass: "md:max-w-md",
    renderSheet: (p) => withOutbox(<DaysSheet {...p} list={week()} actions={actions} />),
    type: () => fireEvent.change(field("To"), { target: { value: day(12) } }),
    typedField: () => field("To"),
    // Two dates: nothing in it raises the software keyboard.
    keyboardField: null,
    fillValid: () => {},
    holdSave: () => {
      const held = deferred<GroceryOutcome>();
      jest.mocked(actions.setDays).mockReturnValue(held.promise);
      return {
        resolve: () => held.resolve(DONE),
        reject: () => held.resolve({ ok: false, failure: "Could not save.", cause: new Error("refused") }),
      };
    },
    firstField: () => field("From"),
  });

  it("opens on the list's days, says how many it can span, and saves them", () => {
    renderSheet(week());
    expect(field("From")).toHaveValue(day(7));
    expect(field("To")).toHaveValue(day(13));
    expect(field("To")).toHaveAccessibleDescription("Up to 14 days.");
    fireEvent.change(field("To"), { target: { value: day(10) } });
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    expect(actions.setDays).toHaveBeenCalledWith(week(), day(7), day(10));
  });

  it("refuses more than 14 days, and a To before From, without sending", () => {
    renderSheet(week());
    fireEvent.change(field("To"), { target: { value: day(21) } });
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    expect(field("To")).toHaveAccessibleDescription(expect.stringContaining("Choose 1 to 14 days, in order."));
    fireEvent.change(field("To"), { target: { value: day(6) } });
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    expect(actions.setDays).not.toHaveBeenCalled();
  });

  it("warns before days that share none start a new list, only when something would go", () => {
    renderSheet(tickedWeek());
    expect(newListLine()).toHaveTextContent(/^$/);
    // Overlapping days keep the list.
    fireEvent.change(field("From"), { target: { value: day(13) } });
    fireEvent.change(field("To"), { target: { value: day(19) } });
    expect(newListLine()).toHaveTextContent(/^$/);
    expect(within(sheet()).getByRole("button", { name: "Save" })).toBeInTheDocument();
    // Days that share none.
    fireEvent.change(field("From"), { target: { value: day(14) } });
    fireEvent.change(field("To"), { target: { value: day(20) } });
    expect(newListLine()).toHaveTextContent(
      "These days share none with the list's days, so a new list starts. This list's ticks, changes and items go.",
    );
    fireEvent.click(within(sheet()).getByRole("button", { name: "Start new list" }));
    expect(actions.setDays).toHaveBeenCalledWith(tickedWeek(), day(14), day(20));
  });

  it("says nothing of a new list for days that make no span, only the error once pressed", () => {
    renderSheet(tickedWeek());
    // The last day before the first, both outside the list's days.
    fireEvent.change(field("From"), { target: { value: day(20) } });
    fireEvent.change(field("To"), { target: { value: day(5) } });
    expect(newListLine()).toHaveTextContent(/^$/);
    expect(within(sheet()).queryByRole("button", { name: "Start new list" })).toBeNull();
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    expect(field("To")).toHaveAccessibleDescription(expect.stringContaining("Choose 1 to 14 days, in order."));
    expect(newListLine()).toHaveTextContent(/^$/);
    // More than 14 days past the list's.
    fireEvent.change(field("From"), { target: { value: day(14) } });
    fireEvent.change(field("To"), { target: { value: day(30) } });
    expect(newListLine()).toHaveTextContent(/^$/);
    expect(within(sheet()).getByRole("button", { name: "Save" })).toBeInTheDocument();
    expect(actions.setDays).not.toHaveBeenCalled();
  });

  it("says nothing of a new list when the list holds nothing of the person's", () => {
    renderSheet(week());
    fireEvent.change(field("From"), { target: { value: day(14) } });
    fireEvent.change(field("To"), { target: { value: day(20) } });
    expect(newListLine()).toHaveTextContent(/^$/);
    expect(within(sheet()).getByRole("button", { name: "Save" })).toBeInTheDocument();
  });
});

describe("what a new list would drop", () => {
  it("counts ticks, the person's words, items, set batch counts and ticks waiting on the device", () => {
    expect(listHoldsChanges(week(), 0)).toBe(false);
    expect(listHoldsChanges(week(), 1)).toBe(true);
    expect(listHoldsChanges(tickedWeek(), 0)).toBe(true);
    expect(
      listHoldsChanges(
        week({ marks: [{ key: keyOf("onion"), state: null, seen: null, ownName: "Onions", ownAmount: null }] }),
        0,
      ),
    ).toBe(true);
    expect(
      listHoldsChanges(
        week({ items: [{ id: "6a1d0c3e-0000-4000-8000-000000000900", name: "Kahvi", amount: null, aisle: "drinks" }] }),
        0,
      ),
    ).toBe(true);
    const chili = week().recipes.find((r) => r.recipe.name === "Chili con carne")!;
    expect(
      listHoldsChanges(
        week({
          batches: [{ recipeId: chili.recipe.id, batches: 2, seenPlanned: 4, seenFrom: day(7), seenTo: day(13) }],
        }),
        0,
      ),
    ).toBe(true);
  });

  it("knows days that share none from days that overlap", () => {
    expect(sharesNoDay(week(), day(14), day(20))).toBe(true);
    expect(sharesNoDay(week(), day(1), day(6))).toBe(true);
    expect(sharesNoDay(week(), day(13), day(19))).toBe(false);
    expect(sharesNoDay(build({ days: null }), day(14), day(20))).toBe(false);
  });
});
