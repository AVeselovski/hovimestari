import { expectRowList } from "@/__tests__/helpers/rowForm";
import { createFood } from "@/lib/api/foods";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { OwnFoodSheet, type OwnFoodSheetProps } from "../OwnFoodSheet";
import { startOf } from "../ownFoodForm";
import { detailOf, ownFood, refusal } from "./support";

// The own-food form opened on a start: what a barcode lookup brought back,
// or a kept Open Food Facts product copied to the person's own foods. A value
// left as it opened saves as the figure it came from, under the same checks
// as a typed one. The name is always a new name and is always checked.

jest.mock("@/lib/api/foods", () => ({ createFood: jest.fn(), updateFood: jest.fn(), deleteFood: jest.fn() }));

beforeEach(() => {
  jest
    .mocked(createFood)
    .mockReset()
    .mockResolvedValue(detailOf(ownFood("Saved")));
});

const dialog = () => screen.getByRole("dialog", { name: /new food/i });
const input = (label: string) => within(dialog()).getByLabelText(label) as HTMLInputElement;
const type = (label: string, value: string) => fireEvent.change(input(label), { target: { value } });
const save = () => fireEvent.click(within(dialog()).getByRole("button", { name: "Save food" }));

function renderSheet(props: Partial<OwnFoodSheetProps> = {}) {
  render(<OwnFoodSheet open returnFocusTo={null} onClose={jest.fn()} {...props} />);
}

const NOTE = "Check each value against the label. Some came from Open Food Facts.";

describe("OwnFoodSheet opened on a start", () => {
  it("fills in the barcode, the name and only the values that are numbers, with the note", () => {
    renderSheet({
      start: {
        name: "Eila laktoositon, Valio",
        barcode: "6408430000258",
        per100g: { energyKcal: 39, proteinG: 3.3, carbsG: null, fatG: 1.5 },
        from: "open_food_facts",
      },
    });
    expect(input("Name").value).toBe("Eila laktoositon, Valio");
    expect(input("Barcode (optional)").value).toBe("6408430000258");
    expect([input("Energy").value, input("Protein").value, input("Carbohydrates").value, input("Fat").value]).toEqual([
      "39",
      "3.3",
      "",
      "1.5",
    ]);
    expect(within(dialog()).getByText(NOTE)).toBeInTheDocument();
    // The fieldset names the note, so a screen reader hears it with the values.
    const fieldset = dialog().querySelector("fieldset")!;
    const described = fieldset.getAttribute("aria-describedby")!.split(" ");
    expect(described.map((id) => document.getElementById(id)!.textContent)).toEqual([
      "Copy the values from the label.",
      NOTE,
    ]);
  });

  it("lists a copy's portions as still rows of the row form", () => {
    renderSheet({
      start: {
        name: "Eila laktoositon, Valio",
        barcode: "6408430000258",
        per100g: { energyKcal: 39, proteinG: 3.3, carbsG: 4.8, fatG: 1.5 },
        from: "open_food_facts",
        portions: [{ name: "Purkki", grams: 200 }],
      },
    });
    const list = within(dialog()).getByRole("region", { name: "Portions" }).querySelector("ul")!;
    expectRowList(list, { still: true });
    expect(list).toHaveTextContent("Purkki");
  });

  it("shows the plain hint alone for a start not from Open Food Facts", () => {
    renderSheet({ start: { barcode: "6408430000258" } });
    expect(within(dialog()).queryByText(NOTE)).toBeNull();
    expect(input("Name").value).toBe("");
    expect(input("Energy").value).toBe("");
  });

  it("saves an untouched three-decimal value as its figure, never refused as a thousands group", async () => {
    renderSheet({
      start: {
        name: "Rahka, Arla",
        barcode: "6408430000258",
        per100g: { energyKcal: 59.31, proteinG: 12.44, carbsG: 3.125, fatG: 0.2 },
      },
    });
    // As typed, "3.125" reads like a thousands group.
    expect(input("Carbohydrates").value).toBe("3.125");
    save();
    await waitFor(() =>
      expect(createFood).toHaveBeenCalledWith({
        name: "Rahka, Arla",
        barcode: "6408430000258",
        per100g: { energyKcal: 59.31, proteinG: 12.44, carbsG: 3.125, fatG: 0.2 },
      }),
    );
  });

  it.each([
    [{ energyKcal: 1200, proteinG: 10, carbsG: 30, fatG: 20 }, "Enter 0 to 1000, two decimals at most."],
    [{ energyKcal: 500, proteinG: 60, carbsG: 30, fatG: 20 }, "These three add up to more than 100 g."],
  ])("checks untouched values %j by the same ranges and sum as typed ones", async (per100g, line) => {
    renderSheet({ start: { name: "Odd product", per100g } });
    save();
    expect(await within(dialog()).findByText(line)).toBeInTheDocument();
    expect(createFood).not.toHaveBeenCalled();
  });

  it("reads a value the person changed as typed, with the usual thousands-group check", async () => {
    renderSheet({ start: { name: "Rahka", per100g: { energyKcal: 59, proteinG: 12, carbsG: 3.5, fatG: 0.2 } } });
    type("Carbohydrates", "3.125");
    save();
    expect(await within(dialog()).findByText("No comma or point, or fewer decimals.")).toBeInTheDocument();
    expect(createFood).not.toHaveBeenCalled();
  });

  it("checks a started name as a new name, even untouched", async () => {
    renderSheet({ start: { name: "D", per100g: { energyKcal: 59, proteinG: 12, carbsG: 3.5, fatG: 0.2 } } });
    save();
    expect(await within(dialog()).findByText("Search needs two letters or digits in a row.")).toBeInTheDocument();
    expect(createFood).not.toHaveBeenCalled();
  });
});

describe("OwnFoodSheet opened on a copy whose barcode an own food holds", () => {
  const HINT = "Your food Rahka, first already has this barcode.";
  const REFUSED = "One of your foods already has this barcode.";
  const copy = { name: "Valio rahka", from: "open_food_facts", copied: true, barcodeHeldBy: "Rahka, first" } as const;

  it("says under the empty Barcode field which food has the barcode, tied to the field", () => {
    renderSheet({ start: copy });
    expect(input("Barcode (optional)").value).toBe("");
    const line = within(dialog()).getByText(HINT);
    expect(input("Barcode (optional)").getAttribute("aria-describedby")).toBe(line.id);
  });

  it("stops saying the line once a barcode is typed, and says it again when the field is emptied", () => {
    renderSheet({ start: copy });
    type("Barcode (optional)", "6408430000258");
    expect(within(dialog()).getByText(HINT)).toHaveAttribute("aria-hidden", "true");
    expect(within(dialog()).getByText(HINT)).toHaveClass("invisible");
    expect(input("Barcode (optional)").hasAttribute("aria-describedby")).toBe(false);
    type("Barcode (optional)", "");
    expect(within(dialog()).getByText(HINT)).not.toHaveAttribute("aria-hidden");
    expect(within(dialog()).getByText(HINT)).not.toHaveClass("invisible");
    expect(input("Barcode (optional)").getAttribute("aria-describedby")).toBe(`${input("Barcode (optional)").id}-line`);
  });

  it("keeps the line's room from one keystroke to the next, so the field above it never moves", () => {
    // A long name takes the line to three rows at 320 pixels wide. The room the line keeps is what it
    // holds: the same text in every state, drawn or not, so its height is the same in every state.
    renderSheet({ start: copy });
    const line = document.getElementById(`${input("Barcode (optional)").id}-line`)!;
    const held = (): string | null => line.textContent;
    const empty = held();
    expect(empty).toBe(HINT);
    type("Barcode (optional)", "6");
    expect(document.getElementById(line.id)).toBe(line);
    expect(held()).toBe(empty);
    type("Barcode (optional)", "");
    expect(held()).toBe(empty);
  });

  it("keeps the line's room under a refusal, so Save moves nothing: empty, typed, refused, emptied", async () => {
    renderSheet({ start: { ...copy, per100g: { energyKcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.2 } } });
    jest.mocked(createFood).mockRejectedValueOnce(refusal(409, "barcode_taken"));
    const field = input("Barcode (optional)");
    const line = document.getElementById(`${field.id}-line`)!;
    const hint = (): HTMLElement => within(line).getByText(HINT);
    expect(line.textContent).toBe(HINT);
    type("Barcode (optional)", "6408430000258");
    expect(hint()).toHaveAttribute("aria-hidden", "true");
    save();
    const refused = await within(line).findByText(REFUSED);
    // The refusal is what the line says, and the hint still holds its room under it, hidden.
    expect(document.getElementById(line.id)).toBe(line);
    expect(hint()).toHaveAttribute("aria-hidden", "true");
    expect(hint()).toHaveClass("invisible");
    expect(refused).not.toHaveAttribute("aria-hidden");
    expect(field).toHaveAttribute("aria-describedby", line.id);
    expect(field).toHaveAttribute("aria-invalid", "true");
    type("Barcode (optional)", "");
    expect(document.getElementById(line.id)).toBe(line);
    expect(hint()).toHaveAttribute("aria-hidden", "true");
  });

  it("says nothing under the field when no food is named, as from a server from before the name", () => {
    renderSheet({ start: { ...copy, barcodeHeldBy: undefined } });
    expect(within(dialog()).queryByText(/already has this barcode/)).toBeNull();
    expect(input("Barcode (optional)").hasAttribute("aria-describedby")).toBe(false);
  });

  it("saves at once without a barcode", async () => {
    renderSheet({ start: { ...copy, per100g: { energyKcal: 59, proteinG: 10, carbsG: 3.6, fatG: 0.2 } } });
    save();
    await waitFor(() => expect(createFood).toHaveBeenCalledTimes(1));
    expect(jest.mocked(createFood).mock.calls[0][0].barcode ?? null).toBeNull();
  });
});

describe("startOf", () => {
  it("leaves out a value that is not a finite number", () => {
    const { values, ...baseline } = startOf({ per100g: { energyKcal: Number.NaN, proteinG: null, fatG: 2 } });
    expect([values.energy, values.protein, values.carbs, values.fat]).toEqual(["", "", "", "2"]);
    expect(baseline.per100g).toEqual({ fatG: 2 });
    expect(baseline.saved).toBe(false);
  });
});
