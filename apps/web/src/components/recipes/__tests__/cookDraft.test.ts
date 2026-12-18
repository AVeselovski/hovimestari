import {
  cookLinesOf,
  editLinesOf,
  keptLines,
  lineMarks,
  readCookEdit,
  renewLineIds,
  resetLine,
  startState,
  startsInRecipe,
  type CookDraftLine,
} from "../cookDraft";
import { EGG, FETA, OIL, TOMATO, cookOf, recipeOf } from "./recipeFixtures";

// ---------------------------------------------------------------------------
// resetLine: a batch's line put back to the whole recipe line it started as,
// under its own id. Each change a line can take in the batch sheet is made
// on a fresh batch's lines, reset, and compared with the line the batch
// started with.
// ---------------------------------------------------------------------------

const PORTION = { id: "7d0c0a1e-0000-4000-8000-0000000000a1", unit: null, name: "Medium piece", count: 4 };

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

describe("editLinesOf", () => {
  /** The marks the sheet draws, in the shape of the batch's own diff. */
  function marksAsDiff(lines: CookDraftLine[], r: ReturnType<typeof recipe>) {
    const marks = lineMarks(r, lines);
    return {
      changed: [...marks].flatMap(([id, m]) => (m.kind === "added" ? [] : [{ lineId: id, fromLineId: m.from.id }])),
      added: [...marks].flatMap(([id, m]) => (m.kind === "added" ? [id] : [])),
      leftOut: lines.filter((l) => l.leftOut).map((l) => l.fromLineId),
    };
  }

  it("starts from the batch's own lines, with marks equal to the batch's diff: a changed, a left-out and an added line", () => {
    const r = recipe();
    const [egg, tomato, feta, salt] = r.lines;
    const cook = cookOf(r, [
      { line: { food: EGG, grams: 240, portion: PORTION, written: { amount: 4, unit: "piece" } }, from: egg.id },
      { line: { food: FETA, grams: 120 }, from: feta.id },
      { line: { name: "Salt" }, from: salt.id },
      { line: { food: OIL, grams: 15 }, from: null },
    ]);
    const lines = editLinesOf(r, cook);
    // The recipe's order, the left-out tomato in its place, then the added oil.
    expect(lines.map((l) => [l.fromLineId, l.leftOut])).toEqual([
      [egg.id, false],
      [tomato.id, true],
      [feta.id, false],
      [salt.id, false],
      [null, false],
    ]);
    // Each kept line keeps the batch's id, so a save sends the batch's lines back as they are stored.
    expect(lines.filter((l) => !l.leftOut).map((l) => l.id)).toEqual([0, 1, 2, 3].map((i) => cook.lines[i].id));
    expect(lines[2]).toMatchObject({ kind: "counted", grams: 120 });
    const marks = marksAsDiff(lines, r);
    expect(marks.changed).toEqual(cook.diff.changed.map(({ lineId, fromLineId }) => ({ lineId, fromLineId })));
    expect(marks.added).toEqual(cook.diff.added);
    expect(marks.leftOut).toEqual(cook.diff.leftOut);
    // Sent back unchanged, the lines are the batch's in its stored order.
    const read = readCookEdit({ date: cook.date, servings: String(cook.servings), lines, today: null });
    expect(read.ok && read.body.lines.map((l) => [l.id, l.fromLineId])).toEqual(
      cook.lines.map((l) => [l.id, l.fromLineId]),
    );
  });

  it("counts a line whose recipe line is gone since as added, in its stored place, with its fromLineId kept", () => {
    const r = recipe();
    const [egg, tomato, feta, salt] = r.lines;
    const cook = cookOf(r, [
      { line: { food: OIL, grams: 10 }, from: "5a0b0c0d-0000-4000-8000-000000000000" },
      { line: { food: EGG, grams: 240, portion: PORTION, written: { amount: 4, unit: "piece" } }, from: egg.id },
      { line: { food: TOMATO, grams: 400, note: "a tin" }, from: tomato.id },
      { line: { food: FETA, grams: 60 }, from: feta.id },
      { line: { name: "Salt" }, from: salt.id },
    ]);
    const lines = editLinesOf(r, cook);
    expect(lines.map((l) => l.id)).toEqual(cook.lines.map((l) => l.id));
    expect(lines[0].fromLineId).toBe("5a0b0c0d-0000-4000-8000-000000000000");
    expect(startsInRecipe(r, lines[0])).toBe(false);
    expect(startsInRecipe(r, lines[1])).toBe(true);
    expect(marksAsDiff(lines, r).added).toEqual(cook.diff.added);
    expect(cook.diff.added).toEqual([cook.lines[0].id]);
  });

  it("keeps the batch's stored order, with a recipe line it has none of left out before the first later one", () => {
    const r = recipe();
    const [egg, tomato, feta, salt] = r.lines;
    const cook = cookOf(r, [
      { line: { food: OIL, grams: 15 }, from: null },
      { line: { name: "Salt" }, from: salt.id },
      { line: { food: EGG, grams: 240, portion: PORTION, written: { amount: 4, unit: "piece" } }, from: egg.id },
      { line: { food: FETA, grams: 120, note: "crumbled" }, from: feta.id },
    ]);
    const lines = editLinesOf(r, cook);
    // Salt is the recipe's last line, so the tomato, which the batch left out, stands before it.
    expect(lines.map((l) => [l.fromLineId, l.leftOut])).toEqual([
      [null, false],
      [tomato.id, true],
      [salt.id, false],
      [egg.id, false],
      [feta.id, false],
    ]);
    expect(keptLines(lines).map((l) => l.id)).toEqual(cook.lines.map((l) => l.id));
  });

  it("marks nothing for a batch made as written, so the sheet starts with nothing to discard", () => {
    const r = recipe();
    const cook = cookOf(
      r,
      r.lines.map((line) => ({ line, from: line.id, id: undefined })),
    );
    const lines = editLinesOf(r, cook);
    expect(lineMarks(r, lines).size).toBe(0);
    expect(keptLines(lines)).toHaveLength(4);
  });
});

describe("readCookEdit", () => {
  it("sends the day, the servings and the lines kept, in order, each with the recipe line it started as", () => {
    const r = recipe();
    const lines = cookLinesOf(r).map((l, i) => (i === 1 ? { ...l, leftOut: true } : l));
    const read = readCookEdit({ date: "2026-11-21", servings: "3", lines, today: "2026-11-21" });
    expect(read.ok).toBe(true);
    if (!read.ok) return;
    expect(read.body).toMatchObject({ date: "2026-11-21", servings: 3 });
    expect(read.body.lines.map((l) => l.fromLineId)).toEqual([r.lines[0].id, r.lines[2].id, r.lines[3].id]);
    expect(read.lines.map((l) => l.id)).toEqual(read.body.lines.map((l) => l.id));
  });

  it("refuses a day that is not one, servings out of range and a batch with every line left out, by field", () => {
    const lines = cookLinesOf(recipe()).map((l) => ({ ...l, leftOut: true }));
    expect(readCookEdit({ date: "", servings: "0", lines, today: null })).toEqual({
      ok: false,
      errors: { date: "invalid_date", servings: "recipe_servings_invalid", lines: "recipe_lines_required" },
    });
  });
});

describe("startState", () => {
  const DAY = "2026-11-16";

  it("starts a logged batch as it was logged, with no rows", () => {
    const r = recipe();
    const cook = cookOf(
      r,
      r.lines.slice(1).map((line) => ({ line, from: line.id })),
      { servings: 3, date: "2026-11-14" },
    );
    const state = startState({ recipe: r, day: DAY, cook });
    expect(state).toMatchObject({
      date: "2026-11-14",
      servings: "3",
      chosen: null,
      ticked: [],
      rows: [],
      firstStands: false,
    });
    // The line the batch has none of stands left out, under an id of its own.
    expect(state.lines.map((l) => [l.fromLineId, l.leftOut])).toEqual(r.lines.map((l, i) => [l.id, i === 0]));
    expect(state.lines.slice(1).map((l) => l.id)).toEqual(cook.lines.map((l) => l.id));
  });

  it("starts a new batch from an entry on the entry's day, with the recipe's servings and no rows", () => {
    const r = recipe();
    const entry = { id: "5a0b0c0d-0000-4000-8000-0000000000f1", date: "2026-11-12" } as Parameters<
      typeof startState
    >[0]["entry"];
    const state = startState({ recipe: r, day: DAY, entry });
    expect(state).toMatchObject({ date: "2026-11-12", servings: "2", rows: [], firstStands: false });
    expect(state.lines.map((l) => [l.fromLineId, l.leftOut])).toEqual(r.lines.map((l) => [l.id, false]));
  });

  it("starts a new batch with no entry with one row on the day, from the start given", () => {
    const r = recipe();
    expect(startState({ recipe: r, day: DAY }).rows).toEqual([
      { id: expect.any(String), date: DAY, servings: "1", chosen: null },
    ]);
    const state = startState({ recipe: r, day: DAY, start: { servings: "2", status: "planned" } });
    expect(state.rows).toEqual([{ id: expect.any(String), date: DAY, servings: "2", chosen: "planned" }]);
    expect(state.firstStands).toBe(true);
    expect(startState({ recipe: r, day: DAY, start: { servings: "2", status: "eaten" } }).rows[0].chosen).toBeNull();
  });
});

describe("renewLineIds", () => {
  it("gives every line a new id for a new batch", () => {
    const lines = cookLinesOf(recipe());
    const renewed = renewLineIds(lines);
    expect(renewed.some((l, i) => l.id === lines[i].id)).toBe(false);
    expect(renewed.map(({ id: _, ...rest }) => rest)).toEqual(lines.map(({ id: _, ...rest }) => rest));
  });

  it("keeps a logged batch's stored ids, and renews the rest", () => {
    const r = recipe();
    const cook = cookOf(
      r,
      r.lines.slice(1).map((line) => ({ line, from: line.id })),
    );
    const lines = editLinesOf(r, cook);
    const renewed = renewLineIds(lines, cook);
    expect(renewed.slice(1).map((l) => l.id)).toEqual(cook.lines.map((l) => l.id));
    expect(renewed[0].id).not.toBe(lines[0].id);
  });
});
