import { expectRowList } from "@/__tests__/helpers/rowForm";
import { rowMain } from "@/components/ui/styles";
import { render, screen } from "@testing-library/react";
import { recipeEntry } from "../../day/__tests__/support";
import { CookServings, type CookServingsProps } from "../CookServings";

// The batch sheet's other servings are checkbox rows. A serving that cannot be ticked any more is a
// disabled row: its label says so with `data-disabled`, which every row variant's guard reads, so a
// press or a hover on it washes nothing.

const BASIS = { energyKcal: 400, proteinG: 30, carbsG: 40, fatG: 10 };

function props(overrides: Partial<CookServingsProps>): CookServingsProps {
  return {
    idPrefix: "cook",
    recipeName: "Chili",
    today: "2026-12-05",
    opening: null,
    onOpeningStatus: jest.fn(),
    rows: [],
    firstStands: false,
    rowErrors: {},
    onRow: jest.fn(),
    onRemoveRow: jest.fn(),
    onAddRow: jest.fn(),
    canAdd: true,
    others: [],
    ticked: new Set(),
    canTick: true,
    onTick: jest.fn(),
    error: null,
    hint: null,
    ...overrides,
  };
}

describe("CookServings other servings", () => {
  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(new Date("2026-12-05T12:00:00Z").getTime());
  });
  afterEach(() => jest.restoreAllMocks());

  it("keeps a serving that cannot be ticked from washing its row", () => {
    const ticked = recipeEntry("Chili", 1, BASIS, { date: "2026-12-03" });
    const unticked = recipeEntry("Chili", 2, BASIS, { date: "2026-12-04" });
    render(<CookServings {...props({ others: [ticked, unticked], ticked: new Set([ticked.id]), canTick: false })} />);

    const boxes = screen.getAllByRole("checkbox");
    expect(boxes).toHaveLength(2);
    const [on, off] = boxes.map((box) => box.closest("label")!);
    expectRowList(on!.closest("ul")!);

    // The ticked one can still be unticked: a live row.
    expect(boxes[0]).toBeEnabled();
    expect(on).not.toHaveAttribute("data-disabled");
    // The other is disabled, and its label carries the marker the row variants' guard reads.
    expect(boxes[1]).toBeDisabled();
    expect(off).toHaveAttribute("data-disabled");
    // It is still the row's main control: the guard, not a missing recipe, keeps it clear.
    expect(off).toHaveAttribute("data-row-main");
    expect(off!.className.split(/\s+/)).toEqual(expect.arrayContaining(rowMain.split(" ")));
  });
});
