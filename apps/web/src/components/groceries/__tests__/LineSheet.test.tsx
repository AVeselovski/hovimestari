import { describeFormSheetContract } from "@/__tests__/formSheet";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet } from "@/__tests__/sheet";
import { LineSheet } from "@/components/groceries/LineSheet";
import { TickOutboxProvider } from "@/components/groceries/TickOutboxProvider";
import type { GroceryActions, GroceryOutcome } from "@/components/groceries/useGroceryActions";
import type { ShownTick } from "@/components/groceries/useTick";
import { ToastProvider } from "@/components/ui/Toast";
import type { AuthContextValue } from "@/contexts/AuthContext";
import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal } from "./groceriesTabHarness";
import { build, fakeActions, grams, idOf, keyOf, lineOf, LIST_ID, NOW, recipe, week } from "./groceryFixtures";

// The line sheet on its own, with the list's writes faked: the frame every
// form sheet keeps, the fields a plan line and an item open with, Leave off
// and the Aisle it makes unavailable, and what each save and Remove sends.

jest.mock("@/lib/api/groceries", () => ({ getGroceryList: jest.fn(), setGroceryTicks: jest.fn() }));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

const DONE: GroceryOutcome = { ok: true };
const ITEM_ID = idOf("item:washing-up");
const SHOWN: ShownTick = { ticked: false, waiting: false, more: null };

let actions: GroceryActions;
let focusAfter: jest.Mock<() => void, [boolean]>;
let landed: jest.Mock;

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  mockAuth = fakeAuth("authenticated");
  actions = fakeActions();
  landed = jest.fn();
  focusAfter = jest.fn((_leaving: boolean) => landed);
});
afterEach(() => jest.restoreAllMocks());

/** The week with an item of the person's own. */
const withItem = (): GroceryList =>
  week({ items: [{ id: ITEM_ID, name: "Washing-up liquid", amount: "1 bottle", aisle: "other" }] });
const onion = (list = week()): GroceryLine => lineOf(list, keyOf("onion"));
const item = (list = withItem()): GroceryLine => lineOf(list, `h:${ITEM_ID}`);

function withOutbox(ui: ReactElement): ReactElement {
  return (
    <ToastProvider>
      <TickOutboxProvider>{ui}</TickOutboxProvider>
    </ToastProvider>
  );
}

function sheetFor(line: GroceryLine, list: GroceryList, onClose = jest.fn()): ReactElement {
  return withOutbox(
    <LineSheet
      open
      returnFocusTo={null}
      onClose={onClose}
      line={line}
      list={list}
      shownOf={() => SHOWN}
      actions={actions}
      focusAfter={focusAfter}
    />,
  );
}

/** The sheet named `title`, open or sliding out: the contract reads it while the sheet closes. */
function dialog(title: string): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (d) => d.querySelector("h2")?.textContent === title,
  );
  if (!found) throw new Error(`No sheet ${title} in the document`);
  return found;
}
const field = (title: string, label: "Name" | "Amount" | "Aisle") =>
  within(dialog(title)).getByLabelText(label, { selector: label === "Aisle" ? "select" : "input" }) as
    HTMLInputElement | HTMLSelectElement;
const save = (title: string) => fireEvent.click(within(dialog(title)).getByRole("button", { name: "Save" }));

describe("LineSheet", () => {
  describeFormSheetContract({
    // A plan line's sheet ends in the note naming its recipes, not in a field's line.
    endsInLine: false,
    name: /^sipuli$/i,
    panelClass: "md:max-w-md",
    renderSheet: (p) =>
      withOutbox(
        <LineSheet
          {...p}
          line={onion()}
          list={week()}
          shownOf={() => SHOWN}
          actions={actions}
          focusAfter={focusAfter}
        />,
      ),
    type: () => fireEvent.change(field("Sipuli", "Amount"), { target: { value: "2 bags" } }),
    typedField: () => field("Sipuli", "Amount"),
    fillValid: () => fireEvent.change(field("Sipuli", "Amount"), { target: { value: "2 bags" } }),
    holdSave: () => {
      const held = deferred<GroceryOutcome>();
      jest.mocked(actions.changeLine).mockReturnValue(held.promise);
      return {
        resolve: () => held.resolve(DONE),
        reject: () => held.resolve({ ok: false, failure: "Could not save.", cause: new Error("refused") }),
      };
    },
    firstField: () => field("Sipuli", "Name"),
  });

  describe("an item's sheet", () => {
    describeFormSheetContract({
      // An item's sheet has no note: it ends in the Aisle field's line.
      endsInLine: true,
      name: /^washing-up liquid$/i,
      panelClass: "md:max-w-md",
      renderSheet: (p) =>
        withOutbox(
          <LineSheet
            {...p}
            line={item()}
            list={withItem()}
            shownOf={() => SHOWN}
            actions={actions}
            focusAfter={focusAfter}
          />,
        ),
      type: () => fireEvent.change(field("Washing-up liquid", "Amount"), { target: { value: "2 bottles" } }),
      typedField: () => field("Washing-up liquid", "Amount"),
      fillValid: () => fireEvent.change(field("Washing-up liquid", "Amount"), { target: { value: "2 bottles" } }),
      holdSave: () => {
        const held = deferred<GroceryOutcome>();
        jest.mocked(actions.changeLine).mockReturnValue(held.promise);
        return {
          resolve: () => held.resolve(DONE),
          reject: () => held.resolve({ ok: false, failure: "Could not save.", cause: new Error("refused") }),
        };
      },
      firstField: () => field("Washing-up liquid", "Name"),
    });
  });

  it("opens a plan line with its name, an empty amount, its aisle, what the plan asks and its recipes", () => {
    render(sheetFor(onion(), week()));
    const sheet = openSheet("Sipuli")!;
    expect(field("Sipuli", "Name")).toHaveValue("Sipuli");
    expect(field("Sipuli", "Amount")).toHaveValue("");
    expect(field("Sipuli", "Amount")).toHaveAccessibleDescription(/^From the plan: .+\. Leave it empty to use that\.$/);
    expect(field("Sipuli", "Aisle")).toHaveValue("produce");
    expect(field("Sipuli", "Aisle")).toHaveAccessibleDescription("Kept for later lists.");
    expect(within(sheet).getByRole("checkbox", { name: "Leave off my lists" })).not.toBeChecked();
    expect(within(sheet).getByText("For Chili con carne.")).toBeInTheDocument();
    expect(within(sheet).getByRole("button", { name: "Remove from list" })).toBeInTheDocument();
  });

  it("names three recipes in the copy's English, with no comma before the last and", () => {
    const list = build({
      recipes: [
        recipe("Chili con carne", 4, { 7: 2 }, [grams("onion", 150)]),
        recipe("Shakshuka", 2, { 9: 2 }, [grams("onion", 100)]),
        recipe("Lohikeitto", 4, { 10: 4 }, [grams("onion", 80)]),
      ],
    });
    render(sheetFor(onion(list), list));
    const sheet = openSheet("Sipuli")!;
    expect(sheet.querySelector("[data-line-sources]")).toHaveTextContent(
      /^For Chili con carne, Lohikeitto and Shakshuka\.$/,
    );
  });

  it("opens an item with its own amount, no Leave off and Remove item", () => {
    render(sheetFor(item(), withItem()));
    const sheet = openSheet("Washing-up liquid")!;
    expect(field("Washing-up liquid", "Amount")).toHaveValue("1 bottle");
    expect(field("Washing-up liquid", "Aisle")).toHaveValue("other");
    expect(within(sheet).queryByRole("checkbox")).not.toBeInTheDocument();
    expect(sheet.querySelector("[data-line-sources]")).toBeNull();
    expect(within(sheet).getByRole("button", { name: "Remove item" })).toBeInTheDocument();
  });

  it("makes Aisle unavailable while Leave off my lists is checked, and available again once unchecked", () => {
    render(sheetFor(onion(), week()));
    const box = within(openSheet("Sipuli")!).getByRole("checkbox", { name: "Leave off my lists" });
    expect(field("Sipuli", "Aisle")).toBeEnabled();
    fireEvent.click(box);
    expect(field("Sipuli", "Aisle")).toBeDisabled();
    expect(document.querySelector("[data-aisle-field]")).toHaveClass("opacity-50");
    fireEvent.click(box);
    expect(field("Sipuli", "Aisle")).toBeEnabled();
    expect(document.querySelector("[data-aisle-field]")).not.toHaveClass("opacity-50");
  });

  it("saves only what changed, in one change", () => {
    render(sheetFor(onion(), week()));
    fireEvent.change(field("Sipuli", "Aisle"), { target: { value: "pantry" } });
    fireEvent.change(field("Sipuli", "Amount"), { target: { value: " 2 bags " } });
    save("Sipuli");
    expect(actions.changeLine).toHaveBeenCalledTimes(1);
    expect(actions.changeLine).toHaveBeenCalledWith(LIST_ID, {
      key: keyOf("onion"),
      amount: "2 bags",
      aisle: "pantry",
    });
    expect(focusAfter).toHaveBeenCalledWith(false);
  });

  it("puts the plan's name back when a plan line's name is emptied", () => {
    render(sheetFor(onion(), week()));
    fireEvent.change(field("Sipuli", "Name"), { target: { value: "  " } });
    save("Sipuli");
    expect(actions.changeLine).toHaveBeenCalledWith(LIST_ID, { key: keyOf("onion"), name: null });
  });

  it("closes without a request when nothing changed", () => {
    const onClose = jest.fn();
    render(sheetFor(onion(), week(), onClose));
    save("Sipuli");
    expect(onClose).toHaveBeenCalled();
    expect(actions.changeLine).not.toHaveBeenCalled();
    expect(actions.leaveOff).not.toHaveBeenCalled();
  });

  it("leaves the line off with its name and amount changes, and forgets an aisle chosen alongside", async () => {
    const onClose = jest.fn();
    const list = week();
    render(sheetFor(onion(list), list, onClose));
    fireEvent.change(field("Sipuli", "Aisle"), { target: { value: "pantry" } });
    fireEvent.change(field("Sipuli", "Amount"), { target: { value: "1 bag" } });
    fireEvent.click(within(openSheet("Sipuli")!).getByRole("checkbox", { name: "Leave off my lists" }));
    save("Sipuli");
    expect(actions.leaveOff).toHaveBeenCalledWith(list, onion(list), SHOWN, { name: undefined, amount: "1 bag" });
    expect(actions.changeLine).not.toHaveBeenCalled();
    expect(focusAfter).toHaveBeenCalledWith(true);
    await screen.findByRole("dialog");
    expect(onClose).toHaveBeenCalled();
    expect(landed).toHaveBeenCalled();
  });

  it("refuses an item with no name before anything is sent, under Name", () => {
    render(sheetFor(item(), withItem()));
    fireEvent.change(field("Washing-up liquid", "Name"), { target: { value: "" } });
    save("Washing-up liquid");
    expect(actions.changeLine).not.toHaveBeenCalled();
    expect(field("Washing-up liquid", "Name")).toHaveAccessibleDescription("Give it a name.");
    expect(field("Washing-up liquid", "Name")).toHaveFocus();
  });

  it("puts a refused amount under Amount, in the room of its hint", async () => {
    jest.mocked(actions.changeLine).mockResolvedValue({
      ok: false,
      failure: "Could not save.",
      cause: refusal(400, "grocery_amount_too_long"),
    });
    render(sheetFor(onion(), week()));
    fireEvent.change(field("Sipuli", "Amount"), { target: { value: "lots" } });
    save("Sipuli");
    expect(await screen.findByText("Use up to 40 characters.")).toBeInTheDocument();
    const line = field("Sipuli", "Amount").parentElement!.querySelector("p")!;
    // The hint stays, unseen, under the refusal: the line keeps the hint's room.
    expect(line.querySelector('[aria-hidden="true"]')).toHaveTextContent(/^From the plan:/);
  });

  it("removes a plan line from the footer and moves focus on once it landed", async () => {
    const onClose = jest.fn();
    const list = week();
    render(sheetFor(onion(list), list, onClose));
    fireEvent.click(within(openSheet("Sipuli")!).getByRole("button", { name: "Remove from list" }));
    expect(actions.removeLine).toHaveBeenCalledWith(list, onion(list), SHOWN);
    expect(focusAfter).toHaveBeenCalledWith(true);
    await screen.findByRole("dialog");
    expect(onClose).toHaveBeenCalled();
    expect(landed).toHaveBeenCalled();
  });

  it("keeps the sheet open and says why when a removal fails", async () => {
    const onClose = jest.fn();
    jest
      .mocked(actions.removeLine)
      .mockResolvedValue({ ok: false, failure: "Could not remove it.", cause: new Error("x") });
    render(sheetFor(item(), withItem(), onClose));
    fireEvent.click(within(openSheet("Washing-up liquid")!).getByRole("button", { name: "Remove item" }));
    expect(await screen.findByText("Could not remove it.")).toBeInTheDocument();
    expect(onClose).not.toHaveBeenCalled();
    expect(landed).not.toHaveBeenCalled();
  });
});
