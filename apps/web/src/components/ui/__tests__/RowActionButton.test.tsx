import { RowActionButton } from "@/components/ui/RowActionButton";
import { iconButtonOff, iconButtonOn, rowActionButton, rowActionIcon } from "@/components/ui/styles";
import { fireEvent, render, screen } from "@testing-library/react";

// RowActionButton: an icon and a word in one outline. Its size is the
// `rowActionButton` recipe in both colours, so it is one box plain and on.

const tokens = (classes: string | null): string[] => (classes ?? "").split(/\s+/).filter(Boolean).sort();

describe("RowActionButton", () => {
  it("swaps only its colours when it is on, never its shape", () => {
    const { rerender } = render(<RowActionButton icon="filter">Filter</RowActionButton>);
    const button = screen.getByRole("button", { name: "Filter" });
    expect(tokens(button.getAttribute("class"))).toEqual(tokens(`${rowActionButton} ${iconButtonOff}`));

    rerender(
      <RowActionButton icon="filter" on>
        Filter
      </RowActionButton>,
    );
    expect(screen.getByRole("button", { name: "Filter" })).toBe(button);
    expect(tokens(button.getAttribute("class"))).toEqual(tokens(`${rowActionButton} ${iconButtonOn}`));
  });

  it("is a plain button, not a submit, inside a form", () => {
    const onSubmit = jest.fn((e: React.FormEvent) => e.preventDefault());
    render(
      <form onSubmit={onSubmit}>
        <RowActionButton icon="squaresPlus">Fill</RowActionButton>
      </form>,
    );
    const button = screen.getByRole("button", { name: "Fill" });
    expect(button).toHaveAttribute("type", "button");
    fireEvent.click(button);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("passes its other props to the button", () => {
    const onClick = jest.fn();
    render(
      <RowActionButton
        icon="squaresPlus"
        aria-label="Fill days"
        aria-haspopup="dialog"
        aria-disabled
        data-fill-days=""
        onClick={onClick}
      >
        Fill
      </RowActionButton>,
    );
    const button = screen.getByRole("button", { name: "Fill days" });
    expect(button).toHaveAttribute("aria-haspopup", "dialog");
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(button).toHaveAttribute("data-fill-days", "");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("draws its icon first, then the word and whatever follows it", () => {
    render(
      <RowActionButton icon="filter">
        Filter
        <span data-count="">2</span>
      </RowActionButton>,
    );
    const nodes = [...screen.getByRole("button").childNodes];
    expect(nodes.map((n) => n.nodeName)).toEqual(["svg", "#text", "SPAN"]);
    expect(tokens((nodes[0] as Element).getAttribute("class"))).toEqual(tokens(rowActionIcon));
    expect(nodes[1].textContent).toBe("Filter");
  });
});
