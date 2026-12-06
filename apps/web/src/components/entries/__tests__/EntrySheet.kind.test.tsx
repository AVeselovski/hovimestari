import { estimateEntry, fakeEntryActions, foodEntry, mealEntry, recipeEntry } from "@/components/day/__tests__/support";
import { getFood } from "@/lib/api/foods";
import type { Entry } from "@hovimestari/types";
import { render, screen } from "@testing-library/react";
import { EntrySheet } from "../EntrySheet";

jest.mock("@/lib/api/foods", () => ({ getFood: jest.fn() }));

// ---------------------------------------------------------------------------
// The entry sheet's line under its title: the entry's kind in words with its
// glyph, the legend of the marks on the Day tab's rows.
// ---------------------------------------------------------------------------

beforeEach(() => {
  jest.mocked(getFood).mockReturnValue(new Promise(() => {}));
});

const BASIS = { energyKcal: 400, proteinG: 30, carbsG: 30, fatG: 14 };

function kindLine(entry: Entry): HTMLElement {
  render(
    <EntrySheet
      open
      returnFocusTo={null}
      onClose={jest.fn()}
      entry={entry}
      actions={fakeEntryActions()}
      focusAfterRemove={() => null}
    />,
  );
  const dialog = screen.getByRole("dialog", { name: entry.name });
  return dialog.querySelector<HTMLElement>("[data-sheet-header] [data-entry-kind]")!;
}

describe("EntrySheet, the kind line", () => {
  it.each<[string, Entry, string]>([
    ["a recipe", recipeEntry("Shakshuka", 1, BASIS), "Recipe"],
    ["a saved meal", mealEntry("Burrito bowl", 1, BASIS), "Saved meal"],
    [
      "an own food",
      foodEntry("Oma rahka", 200, { food: { id: "own-1", source: "user", retired: false, deleted: false } }),
      "Your food",
    ],
  ])("says %s's kind with its glyph", (_n, entry, word) => {
    const line = kindLine(entry);
    expect(line).toHaveTextContent(new RegExp(`^${word}$`));
    const glyph = line.querySelector("svg")!;
    expect(glyph).not.toBeNull();
    expect(glyph.closest("[aria-hidden]")).not.toBeNull();
  });

  it("says Estimate after ≈ for an estimate", () => {
    const line = kindLine(estimateEntry("Lunch out", BASIS));
    expect(line).toHaveTextContent(/^≈Estimate$/);
    expect(line.querySelector("[aria-hidden] .font-mono")).toHaveTextContent("≈");
  });

  it.each<[string, Entry]>([
    ["a Fineli food", foodEntry("Quark", 250)],
    [
      "an Open Food Facts food",
      foodEntry("Skyr", 150, { food: { id: "off-1", source: "open_food_facts", retired: false, deleted: false } }),
    ],
  ])("says Food for %s, with no glyph", (_n, entry) => {
    const line = kindLine(entry);
    expect(line).toHaveTextContent(/^Food$/);
    expect(line.querySelector("svg")).toBeNull();
    expect(line.querySelector("[aria-hidden]")).toBeNull();
  });

  it("keeps the kind out of the dialog's name: the title alone names it", () => {
    kindLine(recipeEntry("Shakshuka", 1, BASIS));
    expect(screen.getByRole("dialog", { name: "Shakshuka" })).toBeInTheDocument();
  });
});
