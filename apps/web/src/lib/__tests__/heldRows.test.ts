import { keepShownRows } from "../heldRows";

// ---------------------------------------------------------------------------
// The one row rule of a list that holds what it showed: shown order, latest
// data, rows that leave unless `gone` keeps them, new rows at the end only
// when asked, and the very same array back when nothing changed.
// ---------------------------------------------------------------------------

interface Row {
  id: string;
  v: number;
}
const idOf = (row: Row): string => row.id;
const row = (id: string, v = 0): Row => ({ id, v });
const ids = (rows: readonly Row[]): string[] => rows.map((r) => r.id);
const LEAVE = { gone: () => undefined, join: false };

describe("keepShownRows", () => {
  it("keeps the shown order while the items come in another, each row with its latest data", () => {
    const shown = [row("a"), row("b"), row("c")];
    const next = keepShownRows(shown, [row("c", 3), row("a", 1), row("b", 2)], idOf, LEAVE);
    expect(next).toEqual([row("a", 1), row("b", 2), row("c", 3)]);
  });

  it("lets a row go that the items no longer hold, unless `gone` answers a row for it", () => {
    const shown = [row("a"), row("b"), row("c")];
    expect(ids(keepShownRows(shown, [row("a"), row("c")], idOf, LEAVE))).toEqual(["a", "c"]);
    const kept = keepShownRows(shown, [row("a"), row("c")], idOf, {
      gone: (_r, id) => (id === "b" ? row("b", 9) : undefined),
      join: false,
    });
    expect(kept).toEqual([row("a"), row("b", 9), row("c")]);
  });

  it("puts rows new to the items at the end only when they join", () => {
    const shown = [row("b"), row("c")];
    const items = [row("a"), row("b"), row("c")];
    expect(ids(keepShownRows(shown, items, idOf, LEAVE))).toEqual(["b", "c"]);
    expect(ids(keepShownRows(shown, items, idOf, { ...LEAVE, join: true }))).toEqual(["b", "c", "a"]);
  });

  it("answers the shown array itself when no row changed, and a new one when any did", () => {
    const a = row("a");
    const b = row("b");
    const shown = [a, b];
    expect(keepShownRows(shown, [b, a], idOf, { ...LEAVE, join: true })).toBe(shown);
    expect(keepShownRows(shown, [a, row("b", 1)], idOf, LEAVE)).not.toBe(shown);
    expect(keepShownRows(shown, [a], idOf, LEAVE)).not.toBe(shown);
  });
});
