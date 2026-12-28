import type { SaveAndLogDone } from "@/hooks/entryActions";
import { createSavedMeal, updateSavedMeal } from "@/lib/api/savedMeals";
import type { SavedMeal } from "@hovimestari/types";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { SavedMealSheet } from "../SavedMealSheet";

// The saved meal sheet's description: where it sits, what each save sends,
// and that an edit opened from a copy without the field never removes the
// stored one.

jest.mock("@/lib/api/savedMeals", () => ({ createSavedMeal: jest.fn(), updateSavedMeal: jest.fn() }));

const TEXT = "Rice and chicken.\n\nKimchi on the side.";
const bowl: SavedMeal = {
  id: "11111111-1111-4111-9111-111111111111",
  name: "Chicken bowl",
  source: "Wolt",
  description: TEXT,
  figures: { energyKcal: 640, proteinG: 42, carbsG: 61, fatG: 22.5 },
  archived: false,
  favourite: false,
  lastCount: 1,
};
/** The meal as a server without descriptions sends it, and as a list cached from one holds it. */
const without: Partial<SavedMeal> = { ...bowl };
delete without.description;
const oldCopy = without as SavedMeal;

const onClose = jest.fn();
const saveAndLog = jest.fn();
function renderSheet(kind: "log" | "library" | SavedMeal): void {
  render(
    <SavedMealSheet
      open
      returnFocusTo={null}
      sources={[]}
      onClose={onClose}
      {...(typeof kind === "object"
        ? { kind: "edit" as const, meal: kind, onGone: jest.fn() }
        : {
            kind: "new" as const,
            initialName: "Chicken bowl",
            logging:
              kind === "log"
                ? { date: "2026-11-16", actions: { saveAndLog, withdrawAdd: jest.fn() }, onLogged: jest.fn() }
                : undefined,
          })}
    />,
  );
}

const dialog = () => screen.getByRole("dialog");
const description = () => within(dialog()).getByLabelText("Description (optional)") as HTMLTextAreaElement;
const type = (label: string, value: string) =>
  fireEvent.change(within(dialog()).getByLabelText(label), { target: { value } });
const press = (name: string) => fireEvent.click(within(dialog()).getByRole("button", { name }));
function figures(): void {
  type("Calories", "640");
  type("Protein", "42");
  type("Carbohydrates", "61");
  type("Fat", "22.5");
}
const edits = () => jest.mocked(updateSavedMeal).mock.calls.map(([, body]) => body);

beforeEach(() => {
  onClose.mockReset();
  saveAndLog.mockReset().mockResolvedValue({ outcome: "created", meal: bowl, announce: jest.fn() } as SaveAndLogDone);
  jest.mocked(createSavedMeal).mockReset().mockResolvedValue(bowl);
  jest.mocked(updateSavedMeal).mockReset().mockResolvedValue(bowl);
});

describe("SavedMealSheet, the description", () => {
  it.each(["log", "library", bowl] as const)("is a text area after the figures, last of the fields (%#)", (kind) => {
    renderSheet(kind);
    expect(description().tagName).toBe("TEXTAREA");
    const fields = [...dialog().querySelectorAll("input:not([type=radio]), textarea")];
    expect(fields.at(-1)).toBe(description());
    expect(fields.at(-2)).toBe(within(dialog()).getByLabelText("Fat"));
  });

  it("grows with its text, at 16 pixels", () => {
    renderSheet("log");
    expect(description().className.split(" ")).toEqual(expect.arrayContaining(["field-sizing-content", "text-base"]));
  });

  it("goes with a new meal's Save and log as typed, line breaks kept", async () => {
    renderSheet("log");
    figures();
    type("Description (optional)", `  ${TEXT}\n`);
    press("Save and log");
    await waitFor(() => expect(saveAndLog).toHaveBeenCalledTimes(1));
    expect(saveAndLog.mock.calls[0][0].body.meal.description).toBe(TEXT);
  });

  it("goes with a new meal's Save meal, and a blank one as none", async () => {
    renderSheet("library");
    figures();
    type("Description (optional)", " \n ");
    press("Save meal");
    await waitFor(() => expect(createSavedMeal).toHaveBeenCalledTimes(1));
    expect(jest.mocked(createSavedMeal).mock.calls[0][0].description).toBeNull();
  });

  it("refuses 501 characters under the field, with focus there, and sends nothing", async () => {
    renderSheet(bowl);
    type("Description (optional)", "x".repeat(501));
    press("Save meal");
    await act(async () => {});
    expect(updateSavedMeal).not.toHaveBeenCalled();
    expect(description()).toHaveAccessibleDescription("Use at most 500 characters.");
    expect(description()).toHaveAttribute("aria-invalid", "true");
    expect(description()).toHaveFocus();
  });

  it("puts focus on the first refused field on screen, Calories before the description", async () => {
    renderSheet(bowl);
    type("Calories", "");
    type("Description (optional)", "x".repeat(501));
    press("Save meal");
    await act(async () => {});
    expect(updateSavedMeal).not.toHaveBeenCalled();
    expect(description()).toHaveAttribute("aria-invalid", "true");
    expect(within(dialog()).getByLabelText("Calories")).toHaveFocus();
  });

  it("shows the server's own refusal of it under the field", async () => {
    jest.mocked(updateSavedMeal).mockRejectedValue(
      Object.assign(new Error("400"), {
        isAxiosError: true,
        response: { status: 400, data: { code: "meal_description_too_long" } },
      }),
    );
    renderSheet(bowl);
    type("Description (optional)", "Rice");
    press("Save meal");
    await waitFor(() => expect(description()).toHaveAccessibleDescription("Use at most 500 characters."));
    expect(description()).toHaveFocus();
  });

  it("opens an edit on the stored text, and a change to it alone is guarded and saved", async () => {
    renderSheet(bowl);
    expect(description().value).toBe(TEXT);
    type("Description (optional)", "Rice");
    fireEvent.keyDown(dialog(), { key: "Escape" });
    expect(onClose).not.toHaveBeenCalled();
    press("Save meal");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(edits()).toEqual([{ name: "Chicken bowl", source: "Wolt", figures: bowl.figures, description: "Rice" }]);
  });

  it("removes a stored description when the person clears it", async () => {
    renderSheet(bowl);
    type("Description (optional)", "");
    press("Save meal");
    await waitFor(() => expect(updateSavedMeal).toHaveBeenCalledTimes(1));
    expect(edits()[0].description).toBeNull();
  });

  it.each([
    ["a copy without the field", oldCopy, undefined],
    ["a copy without the field, with only blanks typed", oldCopy, " \n"],
    ["a copy with its text", bowl, undefined],
  ])("leaves an untouched description out of an edit from %s", async (_name, meal, typed) => {
    renderSheet(meal);
    type("Name", "Big bowl");
    if (typed !== undefined) type("Description (optional)", typed);
    press("Save meal");
    await waitFor(() => expect(updateSavedMeal).toHaveBeenCalledTimes(1));
    expect(edits()[0]).toEqual({ name: "Big bowl", source: "Wolt", figures: bowl.figures });
  });

  it("sends a text put back to what it opened with, after a save that may have stored another", async () => {
    jest
      .mocked(updateSavedMeal)
      .mockRejectedValueOnce(Object.assign(new Error("timeout"), { isAxiosError: true, code: "ECONNABORTED" }));
    renderSheet(bowl);
    type("Description (optional)", "Rice");
    press("Save meal");
    await within(dialog()).findByText("Could not confirm. Check your connection and try again.");
    type("Description (optional)", TEXT);
    press("Save meal");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(edits().map((b) => b.description)).toEqual(["Rice", TEXT]);
  });

  it("leaves it out after a definite refusal, once cleared again, in an edit from a copy without the field", async () => {
    jest
      .mocked(updateSavedMeal)
      .mockRejectedValueOnce(
        Object.assign(new Error("429"), { isAxiosError: true, response: { status: 429, data: {} } }),
      );
    renderSheet(oldCopy);
    type("Description (optional)", "Rice");
    press("Save meal");
    await waitFor(() => expect(within(dialog()).getByRole("alert")).not.toBeEmptyDOMElement());
    type("Description (optional)", "");
    press("Save meal");
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(edits()[0].description).toBe("Rice");
    expect(edits()[1]).not.toHaveProperty("description");
  });
});
