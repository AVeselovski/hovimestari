import { describe, expect, it } from "@jest/globals";
import { signUp } from "../../__tests__/support/apiUser.js";
import { cookEditFixture, FETA, type EditBody } from "../../__tests__/support/cookEditFixture.js";
import { editBodyOf } from "../../__tests__/support/cooksApi.js";
import { addDays } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// What decides whether a batch sent back to PUT /cooks/:id changed. Any one
// part of a line a person can change is a change, stored and answered as
// `changed`. A line's fromLineId is a hint of which recipe line it started
// as: a difference in it alone answers `unchanged`, stores nothing and
// recomputes nothing. An entry's row moves only when its basis differs from
// the batch's.

type Row = Record<string, unknown>;
type Fixture = Awaited<ReturnType<ReturnType<typeof cookEditFixture>["batch"]>>;

await describeWithDb("cookEditFields", (suite) => {
  const { d, c, yesterday, batch, withLine, entryRows, lineRows, cookRow, basisOfRow } = cookEditFixture(suite);

  /** The stored line that started as recipe line `index`. */
  const lineFrom = (rows: Row[], f: Fixture, index: number) =>
    rows.find((r) => r.from_line_id === f.recipe.lines[index]!.id)!;

  const oneField: {
    field: string;
    edit: (body: EditBody, f: Fixture) => EditBody;
    stored: (rows: Row[], f: Fixture) => void;
  }[] = [
    {
      field: "a note",
      edit: (body, f) => withLine(body, f.recipe.lines[2]!.id, { note: "cubed" }),
      stored: (rows, f) => expect(lineFrom(rows, f, 2).note).toBe("cubed"),
    },
    {
      field: "a written amount",
      edit: (body, f) => withLine(body, f.recipe.lines[1]!.id, { written: { amount: 2, unit: "can" } }),
      stored: (rows, f) => expect(Number(lineFrom(rows, f, 1).written_amount)).toBe(2),
    },
    {
      field: "a written unit",
      edit: (body, f) => withLine(body, f.recipe.lines[1]!.id, { written: { amount: 1, unit: "jar" } }),
      stored: (rows, f) => expect(lineFrom(rows, f, 1).written_unit).toBe("jar"),
    },
    {
      field: "a portion count",
      edit: (body, f) => withLine(body, f.recipe.lines[0]!.id, { amount: { portionId: f.portions.piece, count: 5 } }),
      stored: (rows, f) => expect(Number(lineFrom(rows, f, 0).portion_count)).toBe(5),
    },
    {
      field: "a portion, the grams the same",
      edit: (body, f) => withLine(body, f.recipe.lines[0]!.id, { amount: { portionId: f.portions.pair, count: 2 } }),
      stored: (rows, f) => expect(lineFrom(rows, f, 0).portion_id).toBe(f.portions.pair),
    },
    {
      field: "the name of a line not counted",
      edit: (body, f) => withLine(body, f.recipe.lines[4]!.id, { name: "Sea salt" }),
      stored: (rows, f) => expect(lineFrom(rows, f, 4).name).toBe("Sea salt"),
    },
    {
      field: "the order of the lines",
      edit: (body) => ({ ...body, lines: [...body.lines].reverse() }),
      stored: (rows, f) =>
        expect(rows.map((r) => r.id)).toEqual(f.cook.lines.map((l: { id: string }) => l.id).reverse()),
    },
  ];

  describe("one part of a line changed", () => {
    it.each(oneField)("$field answers changed and is stored", async ({ edit, stored }) => {
      const user = await signUp(suite.client);
      const f = await batch(user);

      const res = await c.edit(user, f.cook.id, edit(editBodyOf(f.cook), f));

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      stored(await lineRows(f.cook.id), f);
    });

    it("a note alone leaves every entry from the batch byte-equal, updated_at too", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const before = await entryRows(f.entryIds);

      const res = await c.edit(user, f.cook.id, withLine(editBodyOf(f.cook), f.recipe.lines[2]!.id, { note: "cubed" }));

      expect(res.body.outcome).toBe("changed");
      expect(await entryRows(f.entryIds)).toEqual(before);
    });

    it("an entry whose basis drifted from the batch's takes the batch's basis at the next recompute", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      await suite.client.query("UPDATE entries SET basis_energy_kcal = 1 WHERE id = $1", [f.entryIds[0]]);

      const res = await c.edit(user, f.cook.id, { ...editBodyOf(f.cook), servings: 3 });

      expect(res.status).toBe(200);
      expect((await entryRows(f.entryIds)).map(basisOfRow)).toEqual([res.body.cook.basis, res.body.cook.basis]);
    });
  });

  describe("a line's fromLineId is a hint", () => {
    it("a body that differs only in fromLineId answers unchanged, and every row stays byte-equal", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const entriesBefore = await entryRows(f.entryIds);
      const linesBefore = await lineRows(f.cook.id);
      const cookBefore = await cookRow(f.cook.id);

      const res = await c.edit(
        user,
        f.cook.id,
        withLine(editBodyOf(f.cook), f.recipe.lines[2]!.id, { fromLineId: null }),
      );

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("unchanged");
      expect(await entryRows(f.entryIds)).toEqual(entriesBefore);
      expect(await lineRows(f.cook.id)).toEqual(linesBefore);
      expect(await cookRow(f.cook.id)).toEqual(cookBefore);
    });

    it("a fromLineId changed beside a servings change is stored with the lines", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const feta = f.recipe.lines[2]!.id;
      const body = withLine(editBodyOf(f.cook), feta, { fromLineId: null });

      const res = await c.edit(user, f.cook.id, { ...body, servings: 3 });

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      const hints = (await lineRows(f.cook.id)).map((row) => row.from_line_id);
      const sent = body.lines.map((l: { fromLineId: string | null }) => l.fromLineId);
      expect(hints).toEqual(sent);
      expect(hints).not.toContain(feta);
    });

    it("a new day with a fromLineId changed, a food edited since, recomputes nothing", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const entriesBefore = await entryRows(f.entryIds);
      const cookBefore = await cookRow(f.cook.id);
      const edited = await d
        .api()
        .put(d.v1(`/foods/${f.foods.feta}`))
        .set(user.auth)
        .send({ name: "Fetajuusto", per100g: { ...FETA, energyKcal: 300 }, barcode: null });
      expect(edited.status).toBe(200);
      const body = withLine(editBodyOf(f.cook), f.recipe.lines[2]!.id, { fromLineId: null });

      const res = await c.edit(user, f.cook.id, { ...body, date: addDays(yesterday(), -1) });

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      const cookAfter = await cookRow(f.cook.id);
      expect(cookAfter.day).toBe(addDays(yesterday(), -1));
      expect(basisOfRow(cookAfter)).toEqual(basisOfRow(cookBefore));
      expect(await entryRows(f.entryIds)).toEqual(entriesBefore);
    });
  });
});
