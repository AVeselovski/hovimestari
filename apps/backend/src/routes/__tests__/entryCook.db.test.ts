import { CookBodySchema, CookEditBodySchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { cookEditFixture, EGG, FETA, OWN, type Figures } from "../../__tests__/support/cookEditFixture.js";
import { asMade, cookBody, editBodyOf } from "../../__tests__/support/cooksApi.js";
import { addDays } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { counted, recipeEntryBody } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { updateEntryCook } from "../../services/writes/cookEdits.js";
import { createCook } from "../../services/writes/cooks.js";
import { removeEntry } from "../../services/writes/entries.js";
import { deleteOwnFood } from "../../services/writes/foods.js";

// Changing the batch of one entry: PUT /entries/:id/cook. The entry named
// changes and no other entry, ever. When its batch feeds another entry, it
// gets a batch of its own, and the old batch, its lines, its other entries
// and their days stay byte-equal. When it is the batch's only entry, the
// batch is changed in place. Dates are relative to the suite's Helsinki
// today, except where a fixed instant pins the ten minutes a removed entry is
// kept. The races are in services/__tests__/entryCookRaces.db.test.ts.

const NOON = new Date("2026-11-19T10:00:00.000Z");
const LATER = new Date(NOON.getTime() + 11 * 60 * 1000);
const NOON_DAY = "2026-11-19";

await describeWithDb("entryCook", (suite) => {
  const { d, r, c, today, yesterday, shakshuka, batch, withLine, rowsOf, entryRows, lineRows, cookRow, basisOfRow } =
    cookEditFixture(suite);
  const g = groceriesApi(d, r);
  const tomorrow = () => addDays(today(), 1);

  /** The Shakshuka batch with a serving eaten yesterday, one planned today and one planned tomorrow. */
  const pot = (user: ApiUser) =>
    batch(user, [
      { date: yesterday(), status: "eaten" },
      { date: today(), status: "planned" },
      { date: tomorrow(), status: "planned" },
    ]);
  type Pot = Awaited<ReturnType<typeof pot>>;

  /** Everything the pot holds but the entry at `index`: the batch, its lines, its other entries and their days. */
  const othersOf = async (user: ApiUser, { cook, entryIds }: Pot, index: number) => ({
    cook: await cookRow(cook.id),
    lines: await lineRows(cook.id),
    entries: await entryRows(entryIds.filter((_, i) => i !== index)),
    days: await Promise.all(
      [yesterday(), today(), tomorrow()]
        .filter((_, i) => i !== index)
        .map(async (date) => (await d.day(user, date)).body),
    ),
  });
  const cooksOf = (user: ApiUser) => rowsOf("cooks", "user_id = $1", [user.id]);
  /** The user's batches that feed no entry. */
  const idleCooks = (user: ApiUser) =>
    rowsOf("cooks", "user_id = $1 AND NOT EXISTS (SELECT 1 FROM entries e WHERE e.cook_id = cooks.id)", [user.id]);
  const editFood = async (user: ApiUser, id: string, name: string, per100g: Figures) => {
    const res = await d
      .api()
      .put(d.v1(`/foods/${id}`))
      .set(user.auth)
      .send({ name, per100g, barcode: null });
    expect(res.status).toBe(200);
  };
  const feta120 = (f: Pot) => withLine(editBodyOf(f.cook), f.recipe.lines[2]!.id, { amount: { grams: 120 } });

  describe("a batch that feeds other entries", () => {
    it("changes the entry named alone: the other two, the old batch, its lines and their days stay byte-equal", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const others = await othersOf(user, f, 1);
      const [entryBefore] = await entryRows([f.entryIds[1]!]);
      const dayBefore = (await d.day(user, today())).body;

      const res = await c.editEntry(user, f.entryIds[1]!, feta120(f));

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      expect(await othersOf(user, f, 1)).toEqual(others);
      const own = res.body.cook;
      expect(own.id).not.toBe(f.cook.id);
      // 888.6 kcal, 52.08 g protein, 22.2 g carbohydrates, 64.16 g fat over 2 servings.
      expect(own.basis).toEqual({ energyKcal: 444.3, proteinG: 26.04, carbsG: 11.1, fatG: 32.08 });
      // The entry took the new batch and its basis, and nothing else on its row moved.
      const [entryAfter] = await entryRows([f.entryIds[1]!]);
      expect(basisOfRow(entryAfter)).toEqual(own.basis);
      const kept = (row: Record<string, unknown>) =>
        Object.fromEntries(Object.entries(row).filter(([key]) => !/^(basis_.*|cook_id|updated_at)$/.test(key)));
      expect(kept(entryAfter)).toEqual(kept(entryBefore));
      // No other entry is on the new batch, by its id or in the answer.
      expect((await rowsOf("entries", "cook_id = $1", [own.id])).map((e) => e.id)).toEqual([f.entryIds[1]]);
      expect(own.entries.map((e: { id: string }) => e.id)).toEqual([f.entryIds[1]]);
      // Its lines have ids of their own, none of the old batch's.
      const oldIds = f.cook.lines.map((l: { id: string }) => l.id);
      for (const line of own.lines) expect(oldIds).not.toContain(line.id);
      // The entry's one day is answered, moved by exactly the serving's difference.
      const day = (await d.day(user, today())).body;
      expect(res.body.days).toEqual([day]);
      expect(day.eaten).toEqual(dayBefore.eaten);
      for (const key of ["energyKcal", "proteinG", "carbsG", "fatG"] as const) {
        expect(day.withPlan.figures[key] - dayBefore.withPlan.figures[key]).toBeCloseTo(
          own.perServing[key] - f.cook.perServing[key],
          5,
        );
      }
    });

    it("changes an eaten entry on a past day the same way", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const others = await othersOf(user, f, 0);

      const res = await c.editEntry(user, f.entryIds[0]!.toUpperCase(), { ...editBodyOf(f.cook), servings: 3 });

      expect(res.status).toBe(200);
      expect(res.body.days.map((day: { date: string }) => day.date)).toEqual([yesterday()]);
      expect(res.body.cook.servings).toBe(3);
      expect(await othersOf(user, f, 0)).toEqual(others);
    });

    it("the same request again makes no second batch, and a further one with the old line ids changes it in place", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const others = await othersOf(user, f, 1);
      const entryId = f.entryIds[1]!;

      const both = await Promise.all([1, 2].map(() => c.editEntry(user, entryId, feta120(f))));
      const again = await c.editEntry(user, entryId, feta120(f));

      expect(both.map((res) => res.status)).toEqual([200, 200]);
      expect(both.map((res) => res.body.outcome).sort()).toEqual(["changed", "unchanged"]);
      expect(again.body.outcome).toBe("unchanged");
      const own = again.body.cook.id;
      expect(both.map((res) => res.body.cook.id)).toEqual([own, own]);
      expect(await cooksOf(user)).toHaveLength(2);

      const further = await c.editEntry(user, entryId, { ...feta120(f), servings: 4 });

      expect(further.status).toBe(200);
      expect(further.body).toMatchObject({ outcome: "changed", cook: { id: own, servings: 4 } });
      expect(await cooksOf(user)).toHaveLength(2);
      expect(await othersOf(user, f, 1)).toEqual(others);
    });

    it("the same batch sent for a shared entry answers unchanged and splits nothing, a food edited since", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      await editFood(user, f.foods.egg, "Kananmuna", { ...EGG, energyKcal: 150 });
      const before = [await cooksOf(user), await lineRows(f.cook.id), await entryRows(f.entryIds)];

      const res = await c.editEntry(user, f.entryIds[1]!, editBodyOf(f.cook));

      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ outcome: "unchanged", cook: { id: f.cook.id }, days: [{ date: today() }] });
      expect([await cooksOf(user), await lineRows(f.cook.id), await entryRows(f.entryIds)]).toEqual(before);
    });

    it("the day alone moves this entry's day and copies the figures as stored, a food edited since", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      await editFood(user, f.foods.feta, "Fetajuusto", { ...FETA, energyKcal: 300 });
      const others = await othersOf(user, f, 1);
      const moved = addDays(yesterday(), -1);

      const res = await c.editEntry(user, f.entryIds[1]!, { ...editBodyOf(f.cook), date: moved });

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      expect(res.body.cook).toMatchObject({ date: moved, servings: 2, basis: f.cook.basis });
      expect(res.body.cook.id).not.toBe(f.cook.id);
      const [entry] = await entryRows([f.entryIds[1]!]);
      expect(entry.cook_id).toBe(res.body.cook.id);
      expect(basisOfRow(entry)).toEqual(f.cook.basis);
      // Every column of a line but its ids is copied as stored.
      const content = (rows: Record<string, unknown>[]) => rows.map(({ id: _id, cook_id: _cook, ...row }) => row);
      expect(content(await lineRows(res.body.cook.id))).toEqual(content(await lineRows(f.cook.id)));
      expect(await othersOf(user, f, 1)).toEqual(others);
      // The others keep their figures and their day, on screen too.
      const other = (await d.day(user, tomorrow())).body.entries[0];
      expect(other.cook).toMatchObject({ id: f.cook.id, date: yesterday() });
    });

    it("takes the grams of a line whose portion was removed since as the line as it is, and the day alone copies it as stored", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const eggs = await d
        .api()
        .delete(d.v1(`/foods/${f.foods.egg}/portions/${f.portions.piece}`))
        .set(user.auth);
      expect(eggs.status).toBe(204);
      await editFood(user, f.foods.feta, "Fetajuusto", OWN);
      const others = await othersOf(user, f, 1);
      const stored = await lineRows(f.cook.id);
      // Four 60 g eggs, as the sheet sends them once the portion is gone.
      const body = withLine(editBodyOf(f.cook), f.recipe.lines[0]!.id, { amount: { grams: 240 } });

      const same = await c.editEntry(user, f.entryIds[1]!, body);
      expect(same.body).toMatchObject({ outcome: "unchanged", cook: { id: f.cook.id, basis: f.cook.basis } });

      const moved = await c.editEntry(user, f.entryIds[1]!, { ...body, date: today() });
      expect(moved.body).toMatchObject({ outcome: "changed", cook: { date: today(), basis: f.cook.basis } });
      expect(await othersOf(user, f, 1)).toEqual(others);
      const content = (rows: Record<string, unknown>[]) => rows.map(({ id: _id, cook_id: _cook, ...row }) => row);
      const copied = await lineRows(moved.body.cook.id);
      expect(content(copied)).toEqual(content(stored));
      expect(copied[0]).toMatchObject({ portion_id: f.portions.piece, portion_count: "4.00" });

      // Other grams are a change, as on any line.
      const fewer = withLine(body, f.recipe.lines[0]!.id, { amount: { grams: 180 } });
      expect((await c.editEntry(user, f.entryIds[2]!, fewer)).body.outcome).toBe("changed");
    });

    it("takes the grams of a count as a change while the portion is there", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const body = withLine(editBodyOf(f.cook), f.recipe.lines[0]!.id, { amount: { grams: 240 } });

      const res = await c.editEntry(user, f.entryIds[1]!, body);

      expect(res.body.outcome).toBe("changed");
      expect(res.body.cook.id).not.toBe(f.cook.id);
      expect(res.body.cook.lines[0]).toMatchObject({ grams: 240, portion: null });
      expect((await c.get(user, f.cook.id)).body.lines).toEqual(f.cook.lines);
    });

    it("keeps a food of the old batch hidden since, and works on a deleted recipe", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const extra = await d.ownFood(user, OWN);
      const body = editBodyOf(f.cook);
      const line = { ...counted(extra, { grams: 50 }), fromLineId: null, written: null, note: null };
      const own = await c.editEntry(user, f.entryIds[1]!, { ...body, lines: [...body.lines, line] });
      expect(own.status).toBe(200);
      // The food is on this entry's batch alone, not on the recipe.
      await deleteOwnFood(await d.contextAt(user.id), extra);
      expect((await r.remove(user, f.recipe.id)).status).toBe(204);

      const res = await c.editEntry(user, f.entryIds[1]!, { ...editBodyOf(own.body.cook), servings: 3 });

      expect(res.status).toBe(200);
      expect(res.body.cook).toMatchObject({ id: own.body.cook.id, servings: 3, recipe: { deleted: true } });
      const shared = await c.editEntry(user, f.entryIds[0]!, { ...body, servings: 3 });
      expect(shared.status).toBe(200);
      expect(shared.body.cook.id).not.toBe(f.cook.id);
    });

    it("the recipe and its plain planned servings stay byte-equal, and the grocery list reads the same", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const plain = await d.added(user, recipeEntryBody(f.recipe.id, tomorrow(), { status: "planned" }));
      await g.started(user);
      const read = async () => [
        await rowsOf("recipes", "id = $1", [f.recipe.id]),
        await rowsOf("recipe_ingredients", "recipe_id = $1", [f.recipe.id]),
        await entryRows([plain.id]),
        await g.read(user),
      ];
      const before = await read();

      expect((await c.editEntry(user, f.entryIds[1]!, feta120(f))).body.outcome).toBe("changed");

      expect(await read()).toEqual(before);
    });
  });

  describe("a batch that feeds this entry alone", () => {
    const only = (user: ApiUser) => batch(user, [{ date: today(), status: "planned" }]);

    it("is changed in place: the same batch id, a line keeps an id the batch holds, and another account's line id is replaced", async () => {
      const user = await signUp(suite.client);
      const f = await only(user);
      const { cook: theirs } = await batch(await signUp(suite.client));
      const theirLines = await lineRows(theirs.id);
      const extra = await d.ownFood(user, OWN);
      const body = feta120(f);
      const added = { ...counted(extra, { grams: 50 }), id: theirs.lines[0].id };
      const sent = [...body.lines, { ...added, fromLineId: null, written: null, note: null }];

      const res = await c.editEntry(user, f.entryIds[0]!, { ...body, lines: sent });

      expect(res.status).toBe(200);
      expect(res.body.cook.id).toBe(f.cook.id);
      expect(await cooksOf(user)).toHaveLength(1);
      const ids = res.body.cook.lines.map((l: { id: string }) => l.id);
      expect(ids.slice(0, -1)).toEqual(body.lines.map((l) => l.id));
      expect(ids.at(-1)).not.toBe(added.id);
      expect(await lineRows(theirs.id)).toEqual(theirLines);
      expect(basisOfRow((await entryRows(f.entryIds))[0])).toEqual(res.body.cook.basis);
      expect(res.body.cook.basis).not.toEqual(f.cook.basis);
    });

    it("moves its day in place with no figure worked out again", async () => {
      const user = await signUp(suite.client);
      const f = await only(user);
      await editFood(user, f.foods.feta, "Fetajuusto", { ...FETA, energyKcal: 300 });

      const res = await c.editEntry(user, f.entryIds[0]!, { ...editBodyOf(f.cook), date: today() });

      expect(res.body).toMatchObject({
        outcome: "changed",
        cook: { id: f.cook.id, date: today(), basis: f.cook.basis },
      });
      expect(basisOfRow((await entryRows(f.entryIds))[0])).toEqual(f.cook.basis);
    });

    it("splits when another serving was just removed, and that serving comes back exactly as it was", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const removedBefore = await entryRows([f.entryIds[0]!]);
      const cookBefore = [await cookRow(f.cook.id), await lineRows(f.cook.id)];
      expect((await d.remove(user, f.entryIds[0]!)).status).toBe(200);

      const res = await c.editEntry(user, f.entryIds[1]!, { ...editBodyOf(f.cook), servings: 4 });

      expect(res.status).toBe(200);
      expect(res.body.cook.id).not.toBe(f.cook.id);
      expect((await d.restore(user, f.entryIds[0]!)).status).toBe(201);
      expect(await entryRows([f.entryIds[0]!])).toEqual(removedBefore);
      expect([await cookRow(f.cook.id), await lineRows(f.cook.id)]).toEqual(cookBefore);
    });

    it("counts a serving removed past the ten minutes while its row is still there", async () => {
      const user = await signUp(suite.client);
      const { body: recipe } = await shakshuka(user);
      const noon = await d.contextAt(user.id, NOON);
      const add = [1, 2].map(() => ({ date: NOON_DAY, status: "eaten" as const }));
      const { value } = await createCook(
        noon,
        CookBodySchema.parse(cookBody(recipe.id, NOON_DAY, asMade(recipe.lines), { add })),
      );
      await removeEntry(noon, value.entries[0]!.id);
      const body = CookEditBodySchema.parse({ ...editBodyOf(value.cook), servings: 4 });

      const res = await updateEntryCook(await d.contextAt(user.id, LATER), value.entries[1]!.id, body);

      expect(res.value.cook.id).not.toBe(value.cook.id);
    });
  });

  describe("what is refused, with nothing written", () => {
    it("a line on a food the user cannot see, by its index, and a serving past what an entry holds", async () => {
      const user = await signUp(suite.client);
      const f = await pot(user);
      const before = [await cooksOf(user), await lineRows(f.cook.id), await entryRows(f.entryIds)];
      const body = editBodyOf(f.cook);
      const unknown = { ...counted(randomUUID(), { grams: 10 }), fromLineId: null, written: null, note: null };

      const line = await c.editEntry(user, f.entryIds[1]!, { ...body, lines: [...body.lines, unknown] });
      const oil = withLine(body, f.recipe.lines[3]!.id, { amount: { grams: 5000 } });
      const large = await c.editEntry(user, f.entryIds[1]!, { ...oil, servings: 1 });

      expect(line.status).toBe(404);
      expect(line.body).toMatchObject({ code: "food_not_found", line: body.lines.length });
      expect(large.status).toBe(400);
      expect(large.body.code).toBe("recipe_serving_too_large");
      expect([await cooksOf(user), await lineRows(f.cook.id), await entryRows(f.entryIds)]).toEqual(before);
      expect(await idleCooks(user)).toEqual([]);
    });

    it("a body the shared schema refuses", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const res = await c.editEntry(user, f.entryIds[0]!, { ...editBodyOf(f.cook), lines: [] });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("recipe_lines_required");
    });

    it("entry_not_found for another user's entry, an unknown one, a non-uuid and a removed one", async () => {
      const owner = await signUp(suite.client);
      const other = await signUp(suite.client);
      const f = await batch(owner);
      const body = { ...editBodyOf(f.cook), servings: 3 };
      expect((await d.remove(owner, f.entryIds[0]!)).status).toBe(200);
      const before = [await cooksOf(owner), await entryRows(f.entryIds)];

      const refused = [
        await c.editEntry(other, f.entryIds[1]!, body),
        await c.editEntry(owner, randomUUID(), body),
        await c.editEntry(owner, "not-a-uuid", body),
        await c.editEntry(owner, f.entryIds[0]!, body),
      ];

      expect(refused.map((res) => [res.status, res.body.code])).toEqual(refused.map(() => [404, "entry_not_found"]));
      expect([await cooksOf(owner), await entryRows(f.entryIds)]).toEqual(before);
    });

    it("entry_kind_mismatch for a food entry and a plain recipe entry", async () => {
      const user = await signUp(suite.client);
      const f = await batch(user);
      const plain = await d.added(user, recipeEntryBody(f.recipe.id, today()));

      for (const id of [f.plain[0]!.id, plain.id]) {
        const res = await c.editEntry(user, id, { ...editBodyOf(f.cook), servings: 3 });
        expect([res.status, res.body.code]).toEqual([400, "entry_kind_mismatch"]);
      }
    });
  });
});
