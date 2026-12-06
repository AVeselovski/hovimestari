import { render } from "@testing-library/react";
import { IngredientRows, type IngredientRowLine } from "../IngredientRows";

// ---------------------------------------------------------------------------
// Ingredient lines are lines of a recipe, not items of the library: they
// carry no kind mark and say no kind, whatever their food's source, in each
// of the forms the recipe page, the editor and the batch sheet draw.
// ---------------------------------------------------------------------------

const line = (id: string, source: "fineli" | "open_food_facts" | "user"): IngredientRowLine => ({
  id,
  food: { name: `Food ${id}`, source, retired: false, deleted: false },
  name: null,
  note: null,
  grams: 100,
  portion: null,
  written: null,
});

const LINES = [line("a", "user"), line("b", "fineli"), line("c", "open_food_facts")];

describe("IngredientRows, kind", () => {
  it.each([
    ["static, on the recipe page", {}],
    ["one target, in the editor", { onOpen: jest.fn() }],
    ["with Put back, in the batch sheet", { onOpen: jest.fn(), onPutBack: jest.fn() }],
  ])("draws no kind slot and says no kind on any line, %s", (_n, props) => {
    const { container } = render(<IngredientRows lines={LINES} idPrefix="t" {...props} />);
    expect(container.querySelectorAll("li")).toHaveLength(3);
    expect(
      container.querySelector("[data-kind-slot], [data-kind-line], [data-kind-word], [data-kind-label]"),
    ).toBeNull();
    expect(container).not.toHaveTextContent(/Your food|Recipe|Saved meal/);
  });
});
