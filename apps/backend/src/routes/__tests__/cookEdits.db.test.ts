import { CookBodySchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { cookEditFixture, EGG, FETA, OWN, type Figures } from "../../__tests__/support/cookEditFixture.js";
import { asMade, cookBody, editBodyOf } from "../../__tests__/support/cooksApi.js";
import { addDays } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { counted, recipeEntryBody } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { createCook } from "../../services/writes/cooks.js";
import { removeEntry, restoreEntry } from "../../services/writes/entries.js";
import { deleteOwnFood } from "../../services/writes/foods.js";

// Changing a logged batch: PUT /cooks/:id sends the batch whole and reaches
// every entry from it, and none of another batch. PUT /entries/:id/cook, for
// one entry's batch, is in entryCook.db.test.ts. The two routes share what
// counts as a change and the checks. A change of
// its servings or a line works out one serving from its lines and their
// foods now, and every entry from it, eaten and on past days too, takes it.
// A change of the day alone recomputes nothing. Nothing else on the days
// changes, and the recipe, its plain servings and the grocery list stay as
// they were. Dates are relative to the suite's Helsinki today, except where a
// fixed instant pins the ten minutes a removed entry is kept. What decides
// that a batch sent back changed is in cookEditFields.db.test.ts.

const NOON = new Date("2026-11-19T10:00:00.000Z");
const LATER = new Date(NOON.getTime() + 11 * 60 * 1000);
const SOON = new Date(NOON.getTime() + 60 * 1000);
const NOON_DAY = "2026-11-19";

await describeWithDb("cookEdits", (suite) => {
  const { d, r, c, today, yesterday, shakshuka, batch, withLine, rowsOf, entryRows, lineRows, cookRow, basisOfRow } =
    cookEditFixture(suite);
  const g = groceriesApi(d, r);

  const readingsOf = async (user: ApiUser, date: string) => {
    const day = (await d.day(user, date)).body;
    return { eaten: day.eaten.figures as Figures, withPlan: day.withPlan.figures as Figures };
  };
  const minus = (a: Figures, b: Figures) => ({
    energyKcal: a.energyKcal - b.energyKcal,
    proteinG: a.proteinG - b.proteinG,
    carbsG: a.carbsG - b.carbsG,
    fatG: a.fatG - b.fatG,
  });
  const expectClose = (a: Figures, b: Figures) => {
    for (const key of Object.keys(b) as (keyof Figures)[]) expect(a[key]).toBeCloseTo(b[key], 5);
  };

  describe("the Shakshuka invariant", () => {
    it("feta to 120 g: every serving takes the new figures, and nothing else on their days moves", async () => {
      const user = await signUp(suite.client);
      const { cook, plain, entryIds, recipe } = await batch(user);
      const plainBefore = await entryRows(plain.map((p) => p.id));
      const readingsBefore = [await readingsOf(user, yesterday()), await readingsOf(user, today())];
      const servingBefore = cook.perServing as Figures;
      const feta = recipe.lines[2]!.id;

      const res = await c.edit(user, cook.id, withLine(editBodyOf(cook), feta, { amount: { grams: 120 } }));

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      const after = res.body.cook;
      // 888.6 kcal, 52.08 g protein, 22.2 g carbohydrates, 64.16 g fat over 2 servings.
      expect(after.basis).toEqual({ energyKcal: 444.3, proteinG: 26.04, carbsG: 11.1, fatG: 32.08 });
      expect(after.diff.changed).toEqual([{ lineId: expect.any(String), fromLineId: feta, fields: ["amount"] }]);
      // Every serving, the eaten one on a past day too, carries the batch's basis, neither the old one nor the recipe's.
      const servings = await entryRows(entryIds);
      expect(servings.map(basisOfRow)).toEqual([after.basis, after.basis]);
      expect(servings.map(basisOfRow)).not.toContainEqual(cook.basis);
      expect(after.entries.map((e: { figures: Figures }) => e.figures)).toEqual([after.perServing, after.perServing]);
      expect(after.entries.map((e: { status: string }) => e.status)).toEqual(["eaten", "planned"]);
      // Both days answered, each reading moved by exactly one serving's difference.
      expect(res.body.days.map((day: { date: string }) => day.date)).toEqual([yesterday(), today()]);
      const diff = minus(after.perServing, servingBefore);
      const readingsAfter = [await readingsOf(user, yesterday()), await readingsOf(user, today())];
      expectClose(minus(readingsAfter[0]!.eaten, readingsBefore[0]!.eaten), diff);
      expectClose(minus(readingsAfter[0]!.withPlan, readingsBefore[0]!.withPlan), diff);
      expectClose(minus(readingsAfter[1]!.withPlan, readingsBefore[1]!.withPlan), diff);
      expect(readingsAfter[1]!.eaten).toEqual(readingsBefore[1]!.eaten);
      // The plain entries on those days are byte-equal.
      expect(await entryRows(plain.map((p) => p.id))).toEqual(plainBefore);
    });

    it("reaches every serving of the batch, on three days, and leaves another batch of the same recipe byte-equal", async () => {
      const user = await signUp(suite.client);
      const days = [
        { date: yesterday(), status: "eaten" as const },
        { date: today(), status: "eaten" as const },
        { date: addDays(today(), 1), status: "planned" as const },
      ];
      const { cook, recipe, entryIds } = await batch(user, days);
      const other = await c.created(user, cookBody(recipe.id, yesterday(), asMade(recipe.lines), { add: days }));
      const otherIds = other.entries.map((e: { id: string }) => e.id) as string[];
      const otherRows = async () => ({
        cook: await cookRow(other.cook.id),
        lines: await lineRows(other.cook.id),
        entries: await entryRows(otherIds),
      });
      const before = await otherRows();
      expect(before.entries).toHaveLength(3);

      const res = await c.edit(user, cook.id, { ...editBodyOf(cook), servings: 3 });

      expect(res.status).toBe(200);
      expect(res.body.cook.id).toBe(cook.id);
      expect(res.body.cook.basis).not.toEqual(cook.basis);
      const { basis } = res.body.cook;
      expect((await entryRows(entryIds)).map(basisOfRow)).toEqual([basis, basis, basis]);
      expect(res.body.days.map((day: { date: string }) => day.date)).toEqual(days.map((day) => day.date));
      expect(await otherRows()).toEqual(before);
    });
  });

  describe("what an edit recomputes", () => {
    it("servings 2 to 3: every entry keeps its servings and status, and its basis is the whole over 3", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds } = await batch(user);
      const before = await entryRows(entryIds);

      const res = await c.edit(user, cook.id, { ...editBodyOf(cook), servings: 3 });

      expect(res.status).toBe(200);
      expect(res.body.cook.servings).toBe(3);
      // 730.2 kcal, 43.56 g protein, 19.74 g carbohydrates, 51.38 g fat over 3.
      expect(res.body.cook.basis).toEqual({ energyKcal: 243.4, proteinG: 14.52, carbsG: 6.58, fatG: 17.127 });
      const after = await entryRows(entryIds);
      expect(after.map(basisOfRow)).toEqual([res.body.cook.basis, res.body.cook.basis]);
      const kept = (rows: Record<string, unknown>[]) =>
        rows.map((row) => [row.servings, row.status, row.date, row.position, row.eaten_at]);
      expect(kept(after)).toEqual(kept(before));
    });

    it("the day alone, with a food on a line edited since: no figure and no entry changes", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds, foods } = await batch(user);
      const entriesBefore = await entryRows(entryIds);
      const cookBefore = await cookRow(cook.id);
      const edited = await d
        .api()
        .put(d.v1(`/foods/${foods.feta}`))
        .set(user.auth)
        .send({ name: "Fetajuusto", per100g: { ...FETA, energyKcal: 300 }, barcode: null });
      expect(edited.status).toBe(200);

      const res = await c.edit(user, cook.id, { ...editBodyOf(cook), date: addDays(yesterday(), -1) });

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("changed");
      const cookAfter = await cookRow(cook.id);
      expect(cookAfter.day).toBe(addDays(yesterday(), -1));
      expect(basisOfRow(cookAfter)).toEqual(basisOfRow(cookBefore));
      expect(await entryRows(entryIds)).toEqual(entriesBefore);
    });

    it("the same batch sent back answers unchanged and moves no row's updated_at, even with a food changed since", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds, foods } = await batch(user);
      await d
        .api()
        .put(d.v1(`/foods/${foods.egg}`))
        .set(user.auth)
        .send({ name: "Kananmuna", per100g: { ...EGG, energyKcal: 150 }, barcode: null });
      const entriesBefore = await entryRows(entryIds);
      const cookBefore = await cookRow(cook.id);
      const linesBefore = await rowsOf("cook_ingredients", "cook_id = $1", [cook.id]);

      const res = await c.edit(user, cook.id, editBodyOf(cook));

      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe("unchanged");
      expect(await cookRow(cook.id)).toEqual(cookBefore);
      expect(await entryRows(entryIds)).toEqual(entriesBefore);
      expect(await rowsOf("cook_ingredients", "cook_id = $1", [cook.id])).toEqual(linesBefore);
    });

    it("replaces the lines whole: a line left out is gone, a new line is in under an id of the server's", async () => {
      const user = await signUp(suite.client);
      const { cook, recipe } = await batch(user);
      const extra = await d.ownFood(user, OWN);
      const body = editBodyOf(cook);
      const oil = recipe.lines[3]!.id;
      const added = { ...counted(extra, { grams: 50 }), fromLineId: null, written: null, note: "fresh" };
      const lines = [...body.lines.filter((l) => l.fromLineId !== oil), added];

      const res = await c.edit(user, cook.id, { ...body, lines });

      expect(res.status).toBe(200);
      const ids = res.body.cook.lines.map((l: { id: string }) => l.id);
      expect(ids.slice(0, -1)).toEqual(lines.slice(0, -1).map((l) => l.id));
      expect(ids.at(-1)).not.toBe(added.id);
      expect(res.body.cook.diff.leftOut).toEqual([oil]);
      expect(res.body.cook.diff.added).toEqual([ids.at(-1)]);
    });
  });

  it("the grams of a line whose portion was removed since are the line as it is, sent back or on another day", async () => {
    const user = await signUp(suite.client);
    const { cook, recipe, foods, portions, entryIds } = await batch(user);
    const gone = await d
      .api()
      .delete(d.v1(`/foods/${foods.egg}/portions/${portions.piece}`))
      .set(user.auth);
    expect(gone.status).toBe(204);
    const [lines, servings] = [await lineRows(cook.id), await entryRows(entryIds)];
    const body = withLine(editBodyOf(cook), recipe.lines[0]!.id, { amount: { grams: 240 } });

    expect((await c.edit(user, cook.id, body)).body.outcome).toBe("unchanged");
    expect((await c.edit(user, cook.id, { ...body, date: today() })).body.outcome).toBe("changed");

    expect(await lineRows(cook.id)).toEqual(lines);
    expect(await entryRows(entryIds)).toEqual(servings);
  });

  describe("lines the edit checks", () => {
    it("keeps a hidden own food on its line, and refuses a new line on a hidden food with its line", async () => {
      const user = await signUp(suite.client);
      const { cook, foods } = await batch(user);
      // Feta is on the recipe and the batch, so a delete hides it.
      await deleteOwnFood(await d.contextAt(user.id), foods.feta);
      const other = await d.ownFood(user, OWN, "Piilotettu");
      await d.added(user, d.foodBody(other, { grams: 10 }));
      await deleteOwnFood(await d.contextAt(user.id), other);

      const kept = await c.edit(user, cook.id, { ...editBodyOf(cook), servings: 3 });
      expect(kept.status).toBe(200);

      const body = editBodyOf(kept.body.cook);
      const line = { ...counted(other, { grams: 10 }), fromLineId: null, written: null, note: null };
      const refused = await c.edit(user, cook.id, { ...body, lines: [...body.lines, line] });
      expect(refused.status).toBe(404);
      expect(refused.body).toMatchObject({ code: "food_not_found", line: body.lines.length });
    });

    it("refuses a serving past what an entry holds, and writes nothing", async () => {
      const user = await signUp(suite.client);
      const { cook, recipe, entryIds } = await batch(user);
      const cookBefore = await cookRow(cook.id);
      const entriesBefore = await entryRows(entryIds);
      const body = withLine(editBodyOf(cook), recipe.lines[3]!.id, { amount: { grams: 5000 } });

      const res = await c.edit(user, cook.id, { ...body, servings: 1 });

      expect(res.status).toBe(400);
      expect(res.body.code).toBe("recipe_serving_too_large");
      expect(await cookRow(cook.id)).toEqual(cookBefore);
      expect(await entryRows(entryIds)).toEqual(entriesBefore);
    });

    it("refuses a body the shared schema refuses", async () => {
      const user = await signUp(suite.client);
      const { cook } = await batch(user);
      const res = await c.edit(user, cook.id, { ...editBodyOf(cook), lines: [] });
      expect(res.status).toBe(400);
      expect(res.body.code).toBe("recipe_lines_required");
    });
  });

  describe("whose batch", () => {
    it("answers cook_not_found for another user's batch, a non-uuid and a purged batch", async () => {
      const owner = await signUp(suite.client);
      const other = await signUp(suite.client);
      const { cook } = await batch(owner);
      const body = editBodyOf(cook);
      expect((await c.edit(other, cook.id, body)).body.code).toBe("cook_not_found");
      expect((await c.edit(owner, "not-a-uuid", body)).status).toBe(404);

      const { body: recipe } = await shakshuka(owner);
      const logged = await createCook(
        await d.contextAt(owner.id, NOON),
        CookBodySchema.parse(
          cookBody(recipe.id, NOON_DAY, asMade(recipe.lines), { add: [{ date: NOON_DAY, status: "eaten" }] }),
        ),
      );
      await removeEntry(await d.contextAt(owner.id, NOON), logged.value.entries[0]!.id);
      // A write past the ten minutes purges the removed entry, and the batch no entry names.
      await removeEntry(await d.contextAt(owner.id, LATER), cook.entries[0]!.id);
      expect(await cookRow(logged.value.cook.id)).toBeUndefined();
      const purged = await c.edit(owner, logged.value.cook.id, editBodyOf(logged.value.cook));
      expect(purged.status).toBe(404);
      expect(purged.body.code).toBe("cook_not_found");
    });

    it("gives a line sent under an id another account's batch holds a new one, and leaves theirs alone", async () => {
      const owner = await signUp(suite.client);
      const other = await signUp(suite.client);
      const { cook } = await batch(owner);
      const { cook: theirs } = await batch(other);
      const body = editBodyOf(cook);
      const line = { ...body.lines[0]!, id: theirs.lines[0].id };
      const theirLines = await rowsOf("cook_ingredients", "cook_id = $1", [theirs.id]);

      const res = await c.edit(owner, cook.id, { ...body, servings: 3, lines: [line, ...body.lines.slice(1)] });

      expect(res.status).toBe(200);
      expect(res.body.cook.lines).toHaveLength(body.lines.length);
      expect(res.body.cook.lines[0].id).not.toBe(line.id);
      expect(await rowsOf("cook_ingredients", "cook_id = $1", [theirs.id])).toEqual(theirLines);
    });
  });

  it("a batch of a deleted recipe can be changed, and its entries take the new figures", async () => {
    const user = await signUp(suite.client);
    const { cook, recipe, entryIds } = await batch(user);
    expect((await r.remove(user, recipe.id)).status).toBe(204);

    const res = await c.edit(user, cook.id, { ...editBodyOf(cook), servings: 3 });

    expect(res.status).toBe(200);
    expect(res.body.outcome).toBe("changed");
    expect(res.body.cook.recipe.deleted).toBe(true);
    expect(res.body.cook.basis).not.toEqual(cook.basis);
    expect((await entryRows(entryIds)).map(basisOfRow)).toEqual([res.body.cook.basis, res.body.cook.basis]);
  });

  describe("what an edit leaves alone", () => {
    it("the recipe, its lines and its plain planned servings stay byte-equal, and the grocery list reads the same", async () => {
      const user = await signUp(suite.client);
      const { cook, recipe } = await batch(user);
      const plain = await d.added(user, recipeEntryBody(recipe.id, addDays(today(), 1), { status: "planned" }));
      await g.started(user);
      const recipeBefore = await rowsOf("recipes", "id = $1", [recipe.id]);
      const linesBefore = await rowsOf("recipe_ingredients", "recipe_id = $1", [recipe.id]);
      const plainBefore = await entryRows([plain.id]);
      const listBefore = await g.read(user);

      const res = await c.edit(user, cook.id, { ...editBodyOf(cook), servings: 4 });

      expect(res.status).toBe(200);
      expect(await rowsOf("recipes", "id = $1", [recipe.id])).toEqual(recipeBefore);
      expect(await rowsOf("recipe_ingredients", "recipe_id = $1", [recipe.id])).toEqual(linesBefore);
      expect(await entryRows([plain.id])).toEqual(plainBefore);
      expect(await g.read(user)).toEqual(listBefore);
    });
  });

  describe("restoring an entry from a batch", () => {
    it("a serving removed before an edit comes back with the batch's figures after it", async () => {
      const user = await signUp(suite.client);
      const { body: recipe } = await shakshuka(user);
      const ctx = await d.contextAt(user.id, NOON);
      const logged = await createCook(
        ctx,
        CookBodySchema.parse(
          cookBody(recipe.id, NOON_DAY, asMade(recipe.lines), {
            add: [
              { date: NOON_DAY, status: "eaten" },
              { date: NOON_DAY, status: "eaten" },
            ],
          }),
        ),
      );
      const [gone, stays] = logged.value.entries.map((e) => e.id);
      await removeEntry(ctx, gone!);
      const res = await c.edit(user, logged.value.cook.id, { ...editBodyOf(logged.value.cook), servings: 4 });
      expect(res.status).toBe(200);

      const back = await restoreEntry(await d.contextAt(user.id, SOON), gone!);

      expect(back.outcome).toBe("created");
      expect(back.value.entry!.basis).toEqual(res.body.cook.basis);
      expect((await entryRows([gone!, stays!])).map(basisOfRow)).toEqual([res.body.cook.basis, res.body.cook.basis]);
    });

    it("a plain entry still comes back exactly as it was", async () => {
      const user = await signUp(suite.client);
      const food = await d.ownFood(user, OWN);
      const ctx = await d.contextAt(user.id, NOON);
      const entry = await d.added(user, d.foodBody(food, { grams: 80 }, { date: NOON_DAY }));
      const before = await entryRows([entry.id]);
      await removeEntry(ctx, entry.id);
      await restoreEntry(await d.contextAt(user.id, SOON), entry.id);
      expect(await entryRows([entry.id])).toEqual(before);
    });
  });

  it("the route answers a body with a line that has no id as a refusal", async () => {
    const user = await signUp(suite.client);
    const { cook } = await batch(user);
    const body = editBodyOf(cook);
    const noId = Object.fromEntries(Object.entries(body.lines[0]!).filter(([key]) => key !== "id"));
    const res = await c.edit(user, cook.id, { ...body, lines: [noId, ...body.lines.slice(1)] });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe("invalid_request");
  });
});
