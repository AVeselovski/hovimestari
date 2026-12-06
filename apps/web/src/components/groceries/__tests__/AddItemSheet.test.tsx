import { describeFormSheetContract } from "@/__tests__/formSheet";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet } from "@/__tests__/sheet";
import { AddItemSheet } from "@/components/groceries/AddItemSheet";
import type { GroceryActions, GroceryOutcome } from "@/components/groceries/useGroceryActions";
import { ToastProvider } from "@/components/ui/Toast";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { refusal } from "./groceriesTabHarness";
import { fakeActions, LIST_ID, NOW } from "./groceryFixtures";

// The add item sheet on its own, with the list's writes faked: the frame
// every form sheet keeps, the fields it opens with and what Add sends.

let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

const DONE: GroceryOutcome = { ok: true };
const TITLE = "Add an item";
let actions: GroceryActions;

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  mockAuth = fakeAuth("authenticated");
  actions = fakeActions();
});
afterEach(() => jest.restoreAllMocks());

const withToasts = (ui: ReactElement): ReactElement => <ToastProvider>{ui}</ToastProvider>;

/** The sheet, open or sliding out: the contract reads it while the sheet closes. */
function dialog(): HTMLElement {
  const found = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (d) => d.querySelector("h2")?.textContent === TITLE,
  );
  if (!found) throw new Error("No add item sheet in the document");
  return found;
}
const field = (label: "Name" | "Amount" | "Aisle") =>
  within(dialog()).getByLabelText(label, { selector: label === "Aisle" ? "select" : "input" }) as
    HTMLInputElement | HTMLSelectElement;
const add = () => fireEvent.click(within(dialog()).getByRole("button", { name: "Add" }));

function renderSheet(onClose = jest.fn()): void {
  render(withToasts(<AddItemSheet open returnFocusTo={null} onClose={onClose} listId={LIST_ID} actions={actions} />));
}

describe("AddItemSheet", () => {
  describeFormSheetContract({
    endsInLine: true,
    name: /^add an item$/i,
    panelClass: "md:max-w-md",
    saveName: /^add$/i,
    busyName: /adding/i,
    renderSheet: (p) => withToasts(<AddItemSheet {...p} listId={LIST_ID} actions={actions} />),
    type: () => fireEvent.change(field("Name"), { target: { value: "Foil" } }),
    typedField: () => field("Name"),
    fillValid: () => fireEvent.change(field("Name"), { target: { value: "Foil" } }),
    holdSave: () => {
      const held = deferred<GroceryOutcome>();
      jest.mocked(actions.addItem).mockReturnValue(held.promise);
      return {
        resolve: () => held.resolve(DONE),
        reject: () => held.resolve({ ok: false, failure: "Could not save.", cause: new Error("refused") }),
      };
    },
    firstField: () => field("Name"),
  });

  it("opens empty, in Other, with a line saying the amount is optional", () => {
    renderSheet();
    expect(openSheet(TITLE)).not.toBeNull();
    expect(field("Name")).toHaveValue("");
    expect(field("Amount")).toHaveValue("");
    expect(field("Amount")).toHaveAccessibleDescription("Optional, as you want to read it.");
    expect(field("Aisle")).toHaveValue("other");
  });

  it("adds the item as typed, trimmed, with no amount when none is given", async () => {
    const onClose = jest.fn();
    renderSheet(onClose);
    fireEvent.change(field("Name"), { target: { value: "  Washing-up liquid " } });
    fireEvent.change(field("Aisle"), { target: { value: "drinks" } });
    add();
    expect(actions.addItem).toHaveBeenCalledWith(LIST_ID, {
      id: expect.any(String),
      name: "Washing-up liquid",
      amount: null,
      aisle: "drinks",
    });
    await screen.findByRole("dialog");
    expect(onClose).toHaveBeenCalled();
  });

  it("refuses an item with no name before anything is sent", () => {
    renderSheet();
    add();
    expect(actions.addItem).not.toHaveBeenCalled();
    expect(field("Name")).toHaveAccessibleDescription("Give it a name.");
    expect(field("Name")).toHaveFocus();
  });

  it("puts a refusal that names a field under it, and keeps the sheet open", async () => {
    const onClose = jest.fn();
    jest.mocked(actions.addItem).mockResolvedValue({
      ok: false,
      failure: "Could not save.",
      cause: refusal(400, "grocery_name_too_long"),
    });
    renderSheet(onClose);
    fireEvent.change(field("Name"), { target: { value: "Foil" } });
    add();
    expect(await screen.findByText("Use up to 80 characters.")).toBeInTheDocument();
    expect(field("Name")).toHaveFocus();
    expect(onClose).not.toHaveBeenCalled();
  });
});
