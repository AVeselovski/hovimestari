import { expectKindSlots } from "@/__tests__/helpers/kindSlots";
import { expectRowList } from "@/__tests__/helpers/rowForm";
import { fineliFood, ownFood } from "@/components/foods/__tests__/support";
import { rowList } from "@/components/ui/styles";
import type { Suggestion } from "@hovimestari/types";
import { render, screen } from "@testing-library/react";
import { SuggestionRow } from "../SuggestionRow";

// ---------------------------------------------------------------------------
// What kind a row of "From your library" is: the kind slot at the start of
// its amount line, and the kind in its spoken sentence. Only the fields the
// row reads are filled in.
// ---------------------------------------------------------------------------

const FIGURES = { energyKcal: 620, proteinG: 48, carbsG: 50, fatG: 20 };

function suggestion(item: Record<string, unknown>): Suggestion {
  return {
    figures: FIGURES,
    after: { figures: FIGURES, includesEstimate: false },
    ...item,
  } as unknown as Suggestion;
}

const ITEMS: [string, Suggestion, string][] = [
  ["recipe", suggestion({ kind: "recipe", recipe: { id: "r", name: "Chicken curry" } }), "1 serving"],
  ["meal", suggestion({ kind: "saved_meal", meal: { id: "m", name: "Salmon bowl" } }), "1 meal · Calori"],
  ["own", suggestion({ kind: "food", food: { ...ownFood("Oma rahka"), lastAmount: null } }), "250 g"],
  [
    "food",
    suggestion({ kind: "food", food: { ...fineliFood("Ruisleipä"), lastAmount: null } }),
    "2 × Medium piece · 110 g",
  ],
];

function renderList() {
  return render(
    <ul data-testid="list" className={rowList}>
      {ITEMS.map(([key, item, amount]) => (
        <SuggestionRow
          key={key}
          suggestion={item}
          rowKey={key}
          amount={amount}
          afterShown={false}
          busy={false}
          unavailable={false}
          onOpen={jest.fn()}
          onAdd={jest.fn()}
        />
      ))}
    </ul>,
  );
}

describe("SuggestionRow, what kind a row is", () => {
  it("starts every marked line with one slot of one class", () => {
    renderList();
    const list = screen.getByTestId("list");
    expectRowList(list);
    expect(expectKindSlots(list)).toEqual(["recipe", "meal", "ownFood", "food"]);
  });

  it("names the kind after the name in the row's sentence, and no kind for a catalogue food", () => {
    renderList();
    const body = (key: string) => document.querySelector<HTMLElement>(`[data-gap-row="${key}"]`)!;
    expect(body("recipe")).toHaveAccessibleName("Chicken curry, Recipe, 1 serving, 620 kcal, 48 g protein.");
    expect(body("meal")).toHaveAccessibleName("Salmon bowl, Saved meal, 1 meal · Calori, 620 kcal, 48 g protein.");
    expect(body("own")).toHaveAccessibleName("Oma rahka, Your food, 250 g, 620 kcal, 48 g protein.");
    expect(body("food")).toHaveAccessibleName("Ruisleipä, 2 × Medium piece · 110 g, 620 kcal, 48 g protein.");
    expect(body("food").querySelector("[data-kind-slot]")).toBeNull();
  });
});
