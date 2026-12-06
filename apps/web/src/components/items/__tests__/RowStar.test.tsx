import { recipeOf } from "@/components/recipes/__tests__/recipeFixtures";
import { RecipeRow } from "@/components/recipes/RecipeRow";
import { rowControlShape, rowControlWash, rowStarPlaceCentred24 } from "@/components/ui/styles";
import { recipeSummaryOf } from "@/lib/recipeCache";
import { fireEvent, render, screen } from "@testing-library/react";
import { RowStar } from "../RowStar";

// ---------------------------------------------------------------------------
// The row's star as a control: its name and pressed state in each state,
// the wait while writes are held, the wash on its own shape, and on a recipe
// row the place the link keeps for it. jsdom lays nothing out, so the place
// is checked by whole class tokens. The pixels are measured in a browser.
// ---------------------------------------------------------------------------

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn(), replace: jest.fn() }) }));

const tokens = (el: Element | null): string[] => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

describe("RowStar", () => {
  it("names the item and says by aria-pressed whether it is a favourite, the same name in both states", () => {
    const view = render(<RowStar on={false} name="Shakshuka" onToggle={() => {}} place={rowStarPlaceCentred24} />);
    const star = screen.getByRole("button", { name: "Favourite, Shakshuka" });
    expect(star).toHaveAttribute("aria-pressed", "false");
    expect(tokens(star)).toContain("text-ink-muted");
    expect(star.querySelector("svg")).toHaveAttribute("fill", "none");
    view.rerender(<RowStar on name="Shakshuka" onToggle={() => {}} place={rowStarPlaceCentred24} />);
    expect(screen.getByRole("button", { name: "Favourite, Shakshuka" })).toBe(star);
    expect(star).toHaveAttribute("aria-pressed", "true");
    expect(tokens(star)).toContain("text-accent");
    expect(star.querySelector("svg")).not.toHaveAttribute("fill", "none");
  });

  it("turns on a press, and while writes wait dims, says so and sends nothing", () => {
    const onToggle = jest.fn();
    const view = render(<RowStar on name="Puuro" onToggle={onToggle} place={rowStarPlaceCentred24} />);
    const star = screen.getByRole("button", { name: "Favourite, Puuro" });
    fireEvent.click(star);
    expect(onToggle).toHaveBeenCalledTimes(1);
    view.rerender(<RowStar on name="Puuro" held onToggle={onToggle} place={rowStarPlaceCentred24} />);
    expect(star).toHaveAttribute("aria-disabled", "true");
    expect(star).not.toBeDisabled();
    expect(tokens(star)).toEqual(expect.arrayContaining(["aria-disabled:opacity-60"]));
    fireEvent.click(star);
    expect(onToggle).toHaveBeenCalledTimes(1);
  });

  it("is a row's second control that washes its own 44px shape only", () => {
    render(<RowStar on={false} name="Puuro" onToggle={() => {}} place={rowStarPlaceCentred24} />);
    const star = screen.getByRole("button", { name: "Favourite, Puuro" });
    expect(star).toHaveAttribute("data-row-control", "");
    const shape = star.querySelector("[data-star-shape]");
    expect(tokens(shape)).toEqual(
      expect.arrayContaining([...rowControlShape.split(" "), ...rowControlWash.split(" ")]),
    );
    // The button itself draws no wash: a press in the gutter washes the shape, never the row.
    expect(tokens(star).filter((t) => t.includes("bg-"))).toEqual([]);
    expect(tokens(star)).toEqual(
      expect.arrayContaining(["absolute", "right-0", "h-11", ...rowStarPlaceCentred24.split(" ")]),
    );
  });
});

describe("RowStar on a recipe row", () => {
  const recipe = recipeSummaryOf(recipeOf("Shakshuka", 2, [{ name: "Egg" }], { favourite: true }));

  it("lies beside the row's link, not in it, while the link keeps its star slot, empty", () => {
    render(
      <ul>
        <RecipeRow recipe={recipe} onLeave={() => {}} star={{ held: false, onToggle: () => {} }} />
      </ul>,
    );
    const link = document.querySelector("[data-row-main]")!;
    const star = screen.getByRole("button", { name: "Favourite, Shakshuka" });
    expect(link.contains(star)).toBe(false);
    expect(star.parentElement).toBe(link.parentElement);
    const slot = link.querySelector("[data-star-slot]");
    // The slot the static star takes, so the row's text has the same width with the control and without.
    expect(tokens(slot)).toEqual(expect.arrayContaining(["flex", "size-6", "shrink-0"]));
    expect(slot!.childElementCount).toBe(0);
    // The favourite is said by the control alone.
    expect(link.textContent).not.toContain("Favourite");
  });

  it("keeps the same slot, with the static star in it, on a row without the control", () => {
    render(
      <ul>
        <RecipeRow recipe={recipe} onLeave={() => {}} />
      </ul>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    const slot = document.querySelector("[data-row-main] [data-star-slot]");
    expect(tokens(slot)).toEqual(expect.arrayContaining(["flex", "size-6", "shrink-0"]));
    expect(slot!.querySelector("svg")).not.toBeNull();
    expect(slot!.textContent).toBe("Favourite");
  });
});
