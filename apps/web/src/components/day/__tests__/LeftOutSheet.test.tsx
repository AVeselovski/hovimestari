import { describeFormSheetContract } from "@/__tests__/formSheet";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet } from "@/__tests__/sheet";
import { getSavedMeals } from "@/lib/api/savedMeals";
import type { ListLeftOut, SavedMeal } from "@hovimestari/types";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import messages from "../../../../messages/en.json";
import { LeftOutSheet } from "../LeftOutSheet";
import { meal } from "./gapHarness";
import { refused } from "./harness";

// "What to list" on its own: the boxes it offers, what a tick means, the
// sources it dims and keeps while Saved meals is left out, List all, Cancel
// and Save.

jest.mock("@/lib/api/savedMeals", () => ({ getSavedMeals: jest.fn() }));

const MEALS: SavedMeal[] = [
  meal("Salmon bowl", 700, 45, "Calori"),
  meal("Tofu bowl", 600, 30, "Calori"),
  meal("Kebab", 900, 40, "Wolt"),
  meal("Egg salad", 300, 20),
];

const onSave = jest.fn<Promise<void>, [ListLeftOut]>();
const onClose = jest.fn();

beforeEach(() => {
  jest.mocked(getSavedMeals).mockResolvedValue({ meals: MEALS });
  onSave.mockReset().mockResolvedValue(undefined);
  onClose.mockReset();
});
afterEach(() => jest.restoreAllMocks());

function sheet(): HTMLElement {
  const open = openSheet("What to list");
  if (!open) throw new Error("What to list is not open");
  return open;
}
/** A box in the sheet, open or sliding out. */
function box(name: string): HTMLInputElement {
  const dialog = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].find(
    (d) => d.querySelector("h2")?.textContent === "What to list",
  );
  if (!dialog) throw new Error("No What to list sheet in the document");
  return within(dialog).getByRole("checkbox", { name, hidden: true }) as HTMLInputElement;
}
const ticks = (names: string[]): boolean[] => names.map((n) => box(n).checked);

function renderSheet(leftOut: ListLeftOut = { kinds: [], sources: [] }): void {
  render(<LeftOutSheet open returnFocusTo={null} onClose={onClose} leftOut={leftOut} onSave={onSave} />);
}

describe("LeftOutSheet", () => {
  describeFormSheetContract({
    endsInLine: false,
    name: /^what to list$/i,
    renderSheet: (p) => <LeftOutSheet {...p} leftOut={{ kinds: [], sources: [] }} onSave={onSave} />,
    type: () => fireEvent.click(box("Recipes")),
    typedField: () => box("Recipes"),
    untype: () => fireEvent.click(box("Recipes")),
    // Boxes only: nothing in it raises the software keyboard.
    keyboardField: null,
    fillValid: () => fireEvent.click(box("Recipes")),
    holdSave: () => {
      const held = deferred<void>();
      onSave.mockReturnValue(held.promise);
      return { resolve: () => held.resolve(), reject: () => held.reject(refused(500, "internal_error")) };
    },
    firstField: () => box("Recipes"),
  });

  it("offers the three kinds, then one box per source the meals name, ticked while listed", async () => {
    renderSheet({ kinds: ["food"], sources: ["Wolt"] });
    await waitFor(() => expect(sheet().querySelector("[data-left-out-sources]")).not.toBeNull());
    const names = [...sheet().querySelectorAll('input[type="checkbox"]')].map(
      (input) => input.closest("label")?.textContent,
    );
    expect(names).toEqual(["Recipes", "Saved meals", "Favourite foods", "Calori", "Wolt"]);
    expect(ticks(names as string[])).toEqual([true, true, false, true, false]);
    expect(within(sheet()).getByRole("group", { name: "Kinds" })).toBeVisible();
    expect(within(sheet()).getByRole("group", { name: "Saved meals from" })).toBeVisible();
  });

  it("offers a left-out source no meal names any more, in its place in the order", async () => {
    renderSheet({ kinds: [], sources: ["Annos"] });
    await waitFor(() => expect(box("Annos")).not.toBeChecked());
    const sources = [...sheet().querySelectorAll("[data-left-out-sources] label")].map((l) => l.textContent);
    expect(sources).toEqual(["Annos", "Calori", "Wolt"]);
  });

  it("shows no source group while the meals load, nor when no meal has a source", async () => {
    const held = deferred<{ meals: SavedMeal[] }>();
    jest.mocked(getSavedMeals).mockReturnValue(held.promise);
    renderSheet();
    expect(sheet().querySelector("[data-left-out-sources]")).toBeNull();
    await act(async () => held.resolve({ meals: [meal("Egg salad", 300, 20)] }));
    expect(sheet().querySelector("[data-left-out-sources]")).toBeNull();
    expect(box("Saved meals")).toBeChecked();
  });

  it("unticking Saved meals dims every source and keeps its tick, and ticking it again gives back exactly those ticks", async () => {
    renderSheet({ kinds: [], sources: ["Wolt"] });
    await waitFor(() => expect(box("Calori")).toBeVisible());
    const before = ticks(["Calori", "Wolt"]);
    expect(before).toEqual([true, false]);
    expect(within(sheet()).queryByText("Tick Saved meals to choose sources.")).toBeNull();

    fireEvent.click(box("Saved meals"));
    expect(ticks(["Calori", "Wolt"])).toEqual(before);
    expect(box("Calori")).toBeDisabled();
    expect(box("Wolt")).toBeDisabled();
    expect(within(sheet()).getByText("Tick Saved meals to choose sources.")).toBeVisible();
    expect(within(sheet()).getByRole("group", { name: "Saved meals from" })).toHaveAccessibleDescription(
      "Tick Saved meals to choose sources.",
    );

    fireEvent.click(box("Saved meals"));
    expect(ticks(["Calori", "Wolt"])).toEqual(before);
    expect(box("Calori")).toBeEnabled();
    expect(within(sheet()).queryByText("Tick Saved meals to choose sources.")).toBeNull();
  });

  it("List all ticks every box, and Save then sends nothing left out", async () => {
    renderSheet({ kinds: ["recipe", "saved_meal"], sources: ["Calori", "Wolt"] });
    await waitFor(() => expect(box("Calori")).toBeVisible());
    fireEvent.click(within(sheet()).getByRole("button", { name: "List all" }));
    expect(ticks(["Recipes", "Saved meals", "Favourite foods", "Calori", "Wolt"])).toEqual([
      true,
      true,
      true,
      true,
      true,
    ]);
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave).toHaveBeenCalledWith({ kinds: [], sources: [] });
  });

  it("Save sends the whole choice, every unticked box, kinds in their order and sources in Finnish order", async () => {
    renderSheet({ kinds: [], sources: ["Wolt"] });
    await waitFor(() => expect(box("Calori")).toBeVisible());
    fireEvent.click(box("Favourite foods"));
    fireEvent.click(box("Calori"));
    fireEvent.click(box("Recipes"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({ kinds: ["recipe", "food"], sources: ["Calori", "Wolt"] });
  });

  it("Save with the choice unchanged sends nothing and closes", async () => {
    renderSheet({ kinds: ["food"], sources: [] });
    fireEvent.click(box("Recipes"));
    fireEvent.click(box("Recipes"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(onSave).not.toHaveBeenCalled();
  });

  it("Cancel closes and sends nothing, whatever was changed", async () => {
    renderSheet();
    await waitFor(() => expect(box("Calori")).toBeVisible());
    fireEvent.click(box("Calori"));
    fireEvent.click(box("Saved meals"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Cancel" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onSave).not.toHaveBeenCalled();
  });

  it("a save that fails keeps the sheet and the draft, and says why by the error's code", async () => {
    onSave.mockRejectedValue(refused(400, "invalid_request"));
    renderSheet();
    await waitFor(() => expect(box("Calori")).toBeVisible());
    fireEvent.click(box("Calori"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(sheet()).getByRole("alert")).toBeVisible());
    expect(within(sheet()).getByRole("alert").textContent).not.toMatch(/Request failed/);
    expect(onClose).not.toHaveBeenCalled();
    expect(box("Calori")).not.toBeChecked();
  });

  it("a save the server faults on with a 500 says it could not save and keeps the draft", async () => {
    onSave.mockRejectedValue(refused(500, "internal_error"));
    renderSheet();
    await waitFor(() => expect(box("Calori")).toBeVisible());
    fireEvent.click(box("Calori"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(sheet()).getByRole("alert")).toHaveTextContent(messages.common.notSaved));
    expect(onClose).not.toHaveBeenCalled();
    expect(box("Calori")).not.toBeChecked();
  });

  it("a save an older server refuses with a 404 and no code says the catalog's general line and keeps the draft", async () => {
    const oldServer = Object.assign(new Error("Request failed with status code 404"), {
      isAxiosError: true,
      response: { status: 404, data: { message: "Cannot PUT /api/v1/users/me/list-left-out" } },
    });
    onSave.mockRejectedValue(oldServer);
    renderSheet();
    await waitFor(() => expect(box("Calori")).toBeVisible());
    fireEvent.click(box("Calori"));
    fireEvent.click(box("Recipes"));
    fireEvent.click(within(sheet()).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(sheet()).getByRole("alert")).toBeVisible());
    expect(within(sheet()).getByRole("alert")).toHaveTextContent(messages.errors.fallback);
    expect(onClose).not.toHaveBeenCalled();
    expect(box("Calori")).not.toBeChecked();
    expect(box("Recipes")).not.toBeChecked();
    expect(box("Wolt")).toBeChecked();
  });
});
