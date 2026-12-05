import { rowList, rowListTable } from "@/components/ui/styles";
import { render } from "@testing-library/react";
import { WeekTable } from "../WeekTable";
import { EDGE_CELL, WEEK_DATE_CELL } from "../weekCells";

// The week table in the row form, rendered on its own: the table bleeds once by `rowListTable`, each day
// is one `<tbody>` that washes as a whole, its first cell starts on the column's line and its last cell
// ends on it. jsdom lays nothing out: the edges themselves are measured in a real browser.

const tokens = (el: Element): string[] => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

function renderFrame(): HTMLTableElement {
  render(
    <WeekTable
      from="2026-11-30"
      to="2026-12-06"
      kind="current"
      today="2026-12-05"
      shownDate="2026-12-05"
      focusShown={false}
      days={null}
      average={null}
      overview={undefined}
      caption="This week"
      onPick={jest.fn()}
    />,
  );
  return document.querySelector<HTMLTableElement>("[data-week-table]")!;
}

describe("WeekTable, the row form", () => {
  beforeEach(() => {
    jest.spyOn(Date, "now").mockReturnValue(new Date("2026-12-05T12:00:00Z").getTime());
  });
  afterEach(() => jest.restoreAllMocks());

  it("bleeds the table once, and runs every day from the start edge to the end edge", () => {
    const table = renderFrame();
    expect(tokens(table)).toEqual(expect.arrayContaining(rowListTable.split(" ")));
    for (let up = table.parentElement; up !== null; up = up.parentElement) {
      expect(tokens(up).filter((t) => rowList.split(" ").includes(t))).toEqual([]);
    }
    const days = [...table.querySelectorAll<HTMLElement>("tbody[data-week-row]")];
    expect(days).toHaveLength(7);
    for (const day of days) {
      // The day's wash is its own, on a press and on hover.
      expect(tokens(day)).toEqual(expect.arrayContaining(["row-press:bg-(--row-wash)", "row-hover:bg-(--row-wash)"]));
      const [figures] = [...day.querySelectorAll("tr")];
      const cells = [...figures!.children];
      expect(tokens(cells[0]!)).toEqual(expect.arrayContaining(WEEK_DATE_CELL.split(" ")));
      expect(tokens(cells[cells.length - 1]!)).toEqual(expect.arrayContaining(EDGE_CELL.split(" ")));
      // One control in the day: its date.
      expect(day.querySelectorAll("button")).toHaveLength(1);
    }
  });
});
