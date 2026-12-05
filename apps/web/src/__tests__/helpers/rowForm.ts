import { listRow, rowEdges, rowList } from "@/components/ui/styles";

// ---------------------------------------------------------------------------
// The row form's structure, as a list renders it: the list bleeds by
// `rowList` and no list around it does, every row is a `listRow`, and every
// row has exactly one main control with no second control inside it. A
// static list's rows have no main control and pad their own content by the
// row's edges. A list that holds both kinds, such as a food's portions,
// passes `still: "mixed"`: each row is one or the other. A second control sits flush against the main control, with
// no gap between them. jsdom lays nothing out: the edges themselves are measured in
// a real browser.
// ---------------------------------------------------------------------------

const tokens = (el: Element): string[] => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
const BLEED = rowList.split(" ");
const PAD_BACK = rowEdges.split(" ");

export function expectRowList(list: HTMLElement, { still = false }: { still?: boolean | "mixed" } = {}): void {
  expect(tokens(list)).toEqual(expect.arrayContaining(BLEED));
  // Only the outermost list of rows bleeds, or it bleeds twice. A box that bleeds and pads its content
  // back by the same (`rowBleedBox`) puts its content on the column's line again, so a list in it bleeds
  // once: the walk stops there. A box that bleeds without padding back still fails.
  for (let up = list.parentElement; up !== null; up = up.parentElement) {
    const own = tokens(up);
    if (BLEED.every((t) => own.includes(t)) && PAD_BACK.every((t) => own.includes(t))) break;
    expect(own.filter((t) => BLEED.includes(t))).toEqual([]);
  }
  const rows = [...list.querySelectorAll<HTMLElement>("li")].filter((li) => li.parentElement?.closest("li") === null);
  expect(rows.length).toBeGreaterThan(0);
  for (const row of rows) {
    expect(tokens(row)).toEqual(expect.arrayContaining(listRow.split(" ")));
    const mains = row.querySelectorAll("[data-row-main]");
    if (still === true || (still === "mixed" && mains.length === 0)) {
      expect(mains).toHaveLength(0);
      expect(tokens(row)).toEqual(expect.arrayContaining(rowEdges.split(" ")));
    } else {
      expect(mains).toHaveLength(1);
      expect(mains[0]!.querySelector("[data-row-control], [data-row-main]")).toBeNull();
      // A second control pads its own side instead of a gap between the two, so no strip of the row presses
      // nothing. The main and the control may sit one wrapper down, so the gap is looked for on their parents.
      for (const control of row.querySelectorAll("[data-row-control]")) {
        const parents = new Set([control.parentElement!, mains[0]!.parentElement!]);
        for (const parent of parents) expect(tokens(parent).filter((t) => /^gap-/.test(t))).toEqual([]);
      }
    }
  }
}
