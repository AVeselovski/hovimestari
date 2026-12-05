import { cookLinesOf, lineMarks, resetLine, type CookDraftLine } from "../cookDraft";
import { EGG, FETA, OIL, TOMATO, recipeOf } from "./recipeFixtures";

// ---------------------------------------------------------------------------
// resetLine: a batch's line put back to the whole recipe line it started as,
// under its own id. Each change a line can take in the batch sheet is made
// on a fresh batch's lines, reset, and compared with the line the batch
// started with.
// ---------------------------------------------------------------------------

const PORTION = { id: "portion-medium", unit: null, name: "Medium piece", count: 4 };

function recipe() {
  return recipeOf("Shakshuka", 2, [
    { food: EGG, grams: 240, portion: PORTION, written: { amount: 4, unit: "piece" } },
    { food: TOMATO, grams: 400, note: "a tin" },
    { food: FETA, grams: 60 },
    { name: "Salt" },
  ]);
}

/** A batch's lines with the line at `index` changed by `edit`. */
function changed(lines: CookDraftLine[], index: number, edit: (l: CookDraftLine) => CookDraftLine): CookDraftLine[] {
  return lines.map((l, i) => (i === index ? edit(l) : l));
}

describe("resetLine", () => {
  const cases: [string, number, (l: CookDraftLine) => CookDraftLine][] = [
    ["its grams", 2, (l) => (l.kind === "counted" ? { ...l, grams: 100 } : l)],
    ["its portion, to grams", 0, (l) => (l.kind === "counted" ? { ...l, portion: null, grams: 300 } : l)],
    [
      "its portion's count",
      0,
      (l) => (l.kind === "counted" ? { ...l, portion: { ...PORTION, count: 5 }, grams: 300 } : l),
    ],
    [
      "its food",
      2,
      (l) => (l.kind === "counted" ? { ...l, food: { ...OIL, source: "fineli", retired: false, deleted: false } } : l),
    ],
    ["its written amount", 0, (l) => ({ ...l, written: { amount: 5, unit: "piece" } })],
    ["the name of a line not counted", 3, (l) => (l.kind === "plain" ? { ...l, name: "Sea salt" } : l)],
  ];

  it.each(cases)("puts back %s, under the line's own id, with no mark left", (_what, index, edit) => {
    const r = recipe();
    const start = cookLinesOf(r);
    const lines = changed(start, index, edit);
    expect(lineMarks(r, lines).get(lines[index].id)?.kind).toBe("changed");

    const back = resetLine(r, lines[index]);
    expect(back).toEqual(start[index]);
    expect(back.id).toBe(lines[index].id);
    const after = changed(lines, index, () => back);
    expect(lineMarks(r, after).size).toBe(0);
    // The draft as a whole is the one the batch started with, so the sheet holds nothing to discard.
    expect(JSON.stringify(after)).toBe(JSON.stringify(start));
  });

  it("puts back a changed note, which shows no mark, since a note is no difference", () => {
    const r = recipe();
    const start = cookLinesOf(r);
    const lines = changed(start, 1, (l) => ({ ...l, note: "two tins" }));
    expect(lineMarks(r, lines).size).toBe(0);
    expect(resetLine(r, lines[1])).toEqual(start[1]);
  });

  it("puts back every change of one line at once", () => {
    const r = recipe();
    const start = cookLinesOf(r);
    const lines = changed(start, 0, (l) =>
      l.kind === "counted" ? { ...l, grams: 120, portion: null, written: null, note: "only two" } : l,
    );
    expect(resetLine(r, lines[0])).toEqual(start[0]);
  });

  it("keeps whether the line is left out", () => {
    const r = recipe();
    const start = cookLinesOf(r);
    const line = { ...start[2], grams: 100, leftOut: true } as CookDraftLine;
    expect(resetLine(r, line)).toEqual({ ...start[2], leftOut: true });
  });

  it("returns a line the batch added as it is, since the recipe has nothing to put back", () => {
    const r = recipe();
    const added: CookDraftLine = { ...cookLinesOf(r)[2], id: "added", fromLineId: null };
    expect(resetLine(r, added)).toBe(added);
  });

  it("returns a line whose recipe line is gone as it is", () => {
    const r = recipe();
    const line: CookDraftLine = { ...cookLinesOf(r)[2], fromLineId: "gone" };
    expect(resetLine(r, line)).toBe(line);
  });
});
