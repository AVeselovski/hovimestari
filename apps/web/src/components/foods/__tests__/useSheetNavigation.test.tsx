import { act, fireEvent, render, screen } from "@testing-library/react";
import { useRef, type ReactElement } from "react";
import { useSheetNavigation } from "../useSheetNavigation";

// The stack of views a tall sheet navigates, with the scroll and the focus
// each level returns to. jsdom lays nothing out, so the scroll is set by hand
// as a finger would leave it, and read back after each move.

type View = { name: string };

function Harness(): ReactElement {
  const content = useRef<HTMLDivElement>(null);
  const back = useRef<HTMLButtonElement>(null);
  const field = useRef<HTMLInputElement>(null);
  const nav = useSheetNavigation<View>({ name: "root" }, { content, back, field });
  return (
    <div data-sheet-body="" data-testid="body">
      <div ref={content}>
        <p data-testid="view">{nav.view.name}</p>
        <p data-testid="depth">{nav.depth}</p>
        {nav.depth === 1 ? (
          <input ref={field} aria-label="Field" />
        ) : (
          <button ref={back} onClick={nav.back}>
            Back
          </button>
        )}
        {["a", "b"].map((row) => (
          <button
            key={`${nav.view.name}-${row}`}
            data-row={row}
            onClick={() => nav.open({ name: `${nav.view.name}/${row}` }, `[data-row="${row}"]`)}
          >
            {`Open ${row}`}
          </button>
        ))}
        <button onClick={nav.reset}>Reset</button>
      </div>
    </div>
  );
}

const body = () => screen.getByTestId("body");
const viewName = () => screen.getByTestId("view").textContent;

describe("useSheetNavigation", () => {
  it("opens views three deep and walks back through each, with its scroll and the row that opened the next", () => {
    render(<Harness />);
    body().scrollTop = 120;
    fireEvent.click(screen.getByRole("button", { name: "Open b" }));
    expect(viewName()).toBe("root/b");
    expect(body().scrollTop).toBe(0);
    expect(screen.getByRole("button", { name: "Back" })).toHaveFocus();

    body().scrollTop = 40;
    fireEvent.click(screen.getByRole("button", { name: "Open a" }));
    expect(viewName()).toBe("root/b/a");
    expect(screen.getByTestId("depth").textContent).toBe("3");

    act(() => screen.getByRole("button", { name: "Back" }).click());
    expect(viewName()).toBe("root/b");
    expect(body().scrollTop).toBe(40);
    expect(screen.getByRole("button", { name: "Open a" })).toHaveFocus();

    act(() => screen.getByRole("button", { name: "Back" }).click());
    expect(viewName()).toBe("root");
    expect(body().scrollTop).toBe(120);
    expect(screen.getByRole("button", { name: "Open b" })).toHaveFocus();
  });

  it("resets to the root at its top with focus in the field", () => {
    render(<Harness />);
    body().scrollTop = 80;
    fireEvent.click(screen.getByRole("button", { name: "Open a" }));
    fireEvent.click(screen.getByRole("button", { name: "Open b" }));
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(viewName()).toBe("root");
    expect(body().scrollTop).toBe(0);
    expect(screen.getByRole("textbox", { name: "Field" })).toHaveFocus();
  });
});

// A row that moved while the view over it was open, such as a meal starred
// there that moved up among the favourites. jsdom lays nothing out, so the
// layout is given as the browser computes it: the body's box stays put, and
// a row's box is its place in the content less the body's scroll.
describe("useSheetNavigation, a row that moved", () => {
  const BODY_TOP = 100;
  const BODY_HEIGHT = 500;
  const ROW_HEIGHT = 56;
  /** Where each row starts in the content, by its `data-row`. */
  let places: Record<string, number> = {};

  beforeEach(() => {
    places = { a: 0, b: 600 };
    jest.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
      if (this.hasAttribute("data-sheet-body")) return new DOMRect(0, BODY_TOP, 390, BODY_HEIGHT);
      const row = this.getAttribute("data-row");
      if (row === null) return new DOMRect(0, 0, 0, 0);
      const body = this.closest<HTMLElement>("[data-sheet-body]")!;
      return new DOMRect(0, BODY_TOP + places[row] - body.scrollTop, 390, ROW_HEIGHT);
    });
  });
  afterEach(() => jest.restoreAllMocks());

  it("keeps the scroll when the opened row is still in view", () => {
    render(<Harness />);
    body().scrollTop = 400;
    fireEvent.click(screen.getByRole("button", { name: "Open b" }));
    places.b = 700;
    act(() => screen.getByRole("button", { name: "Back" }).click());
    expect(body().scrollTop).toBe(400);
    expect(screen.getByRole("button", { name: "Open b" })).toHaveFocus();
  });

  it("scrolls a row that moved up out of view just into view, at the body's top", () => {
    render(<Harness />);
    body().scrollTop = 400;
    fireEvent.click(screen.getByRole("button", { name: "Open b" }));
    places.b = 150;
    act(() => screen.getByRole("button", { name: "Back" }).click());
    expect(body().scrollTop).toBe(150);
    expect(screen.getByRole("button", { name: "Open b" })).toHaveFocus();
  });

  it("scrolls a row that moved down out of view just into view, at the body's foot", () => {
    render(<Harness />);
    body().scrollTop = 400;
    fireEvent.click(screen.getByRole("button", { name: "Open b" }));
    places.b = 1200;
    act(() => screen.getByRole("button", { name: "Back" }).click());
    expect(body().scrollTop).toBe(1200 + ROW_HEIGHT - BODY_HEIGHT);
    expect(screen.getByRole("button", { name: "Open b" })).toHaveFocus();
  });
});
