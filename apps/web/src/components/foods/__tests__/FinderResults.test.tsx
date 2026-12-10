import { deferred } from "@/__tests__/helpers/queryClient";
import { searchFoods } from "@/lib/api/foods";
import type { FoodSearchResult } from "@hovimestari/types";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { useState, type ReactElement } from "react";
import { FinderResults, type FinderResultsProps } from "../FinderResults";

// Who moves the sheet's scroll when the results mount. Back from a view
// mounts them again, and the scroll is then the sheet navigation's to put
// back. If the mount also sent the body to its top, the outcome would hang
// on which layout effect ran last: in the browser, React's development
// StrictMode runs a new component's layout effect a second time, after the
// navigation's, and Back landed at the top. React under Jest runs it once,
// so this checks the rule itself: a mount leaves the scroll alone, and only
// a change of the text sends the body to its top.

jest.mock("@/lib/api/foods", () => ({ searchFoods: jest.fn() }));

beforeEach(() => {
  jest.mocked(searchFoods).mockReset().mockResolvedValue({ foods: [], near: [] });
});

const base: Omit<FinderResultsProps, "query" | "settled"> = {
  layout: "one",
  guard: {
    onPointerDownCapture: () => {},
    onPointerCancelCapture: () => {},
    onClickCapture: () => {},
    "data-press-guard": undefined,
  },
  carried: <></>,
  notice: null,
  barcode: null,
  browse: <p>Lists</p>,
  lead: undefined,
  onOpen: jest.fn(),
  onAddOwn: jest.fn(),
  onClear: jest.fn(),
};

function Body({ shown, query }: { shown: boolean; query: string }): ReactElement {
  return (
    <div data-sheet-body="" data-testid="body">
      {shown && <FinderResults {...base} query={query} settled={query} />}
    </div>
  );
}

function Harness(): ReactElement {
  const [shown, setShown] = useState(false);
  const [query, setQuery] = useState("");
  return (
    <>
      <button onClick={() => setShown(true)}>Show</button>
      <button onClick={() => setQuery("r")}>Type</button>
      <button onClick={() => setQuery("rahka")}>Search</button>
      <Body shown={shown} query={query} />
    </>
  );
}

const body = () => screen.getByTestId("body");

describe("FinderResults, the sheet's scroll", () => {
  it("leaves the scroll where it is when the results mount", () => {
    render(<Harness />);
    body().scrollTop = 300;
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    expect(screen.getByText("Lists")).toBeInTheDocument();
    expect(body().scrollTop).toBe(300);
  });

  it("sends the body to its top when the text changes", () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    body().scrollTop = 300;
    fireEvent.click(screen.getByRole("button", { name: "Type" }));
    expect(body().scrollTop).toBe(0);
  });

  it("sends the body to its top when the results take the lists' place, the text unchanged", async () => {
    const answer = deferred<FoodSearchResult>();
    jest.mocked(searchFoods).mockReturnValue(answer.promise);
    render(<Harness />);
    fireEvent.click(screen.getByRole("button", { name: "Show" }));
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    // The lists stay while the first answer is out: scrolled down in them, as a person may.
    expect(screen.getByText("Lists")).toBeInTheDocument();
    body().scrollTop = 300;
    await act(async () => answer.resolve({ foods: [], near: [] }));
    await waitFor(() => expect(screen.queryByText("Lists")).toBeNull());
    expect(body().scrollTop).toBe(0);
  });
});
