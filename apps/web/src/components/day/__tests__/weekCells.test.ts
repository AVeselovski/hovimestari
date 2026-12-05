import { cellEdge, EDGE_CELL, EDGE_SPAN, groupEdge, MACROS, READINGS } from "../weekCells";

// ---------------------------------------------------------------------------
// The week table's right edge belongs to whatever comes last in the order
// `MACROS` and `READINGS` set, never to a macro named in the code.
// ---------------------------------------------------------------------------

describe("weekCells, the row's edge", () => {
  const lastMacro = MACROS[MACROS.length - 1];
  const lastReading = READINGS[READINGS.length - 1];

  it("spans only the last macro's group into the edge column", () => {
    for (const macro of MACROS) {
      const edge = groupEdge(macro);
      if (macro === lastMacro) expect(edge).toEqual({ colSpan: 2 + EDGE_SPAN, edge: ` ${EDGE_CELL}` });
      else expect(edge).toEqual({ colSpan: 2, edge: "" });
    }
  });

  it("spans only the last figure column into the edge column", () => {
    for (const macro of MACROS) {
      for (const which of READINGS) {
        const edge = cellEdge(macro, which);
        if (macro === lastMacro && which === lastReading) {
          expect(edge).toEqual({ colSpan: 1 + EDGE_SPAN, edge: ` ${EDGE_CELL}` });
        } else expect(edge).toEqual({ colSpan: undefined, edge: "" });
      }
    }
  });

  it("fills the same columns whether a row is cut by groups or by figures", () => {
    const groups = MACROS.reduce((sum, m) => sum + groupEdge(m).colSpan!, 0);
    const figures = MACROS.flatMap((m) => READINGS.map((w) => cellEdge(m, w).colSpan ?? 1)).reduce((a, b) => a + b, 0);
    expect(groups).toBe(figures);
    expect(groups).toBe(MACROS.length * READINGS.length + EDGE_SPAN);
  });
});
