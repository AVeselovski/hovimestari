import { AddEntryBodySchema, CookAsRecipeBodySchema, CookEditBodySchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { asMade, cookBody, cooksApi, editBodyOf } from "../../__tests__/support/cooksApi.js";
import { daysApi, helsinkiToday } from "../../__tests__/support/daysApi.js";
import { serviceHolder, sqlHolder } from "../../__tests__/support/holder.js";
import { counted, recipeBody, recipeEntryBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { sessionApi } from "../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { updateCook } from "../writes/cookEdits.js";
import { saveCookAsRecipe } from "../writes/cooks.js";
import { addEntry, removeEntry, restoreEntry } from "../writes/entries.js";

// The races an edit of a whole batch meets, `updateCook` behind PUT
// /cooks/:id for installed web apps that have not updated. The races of an
// edit of one entry's batch are in entryCookRaces.db.test.ts. Each runs on
// two connections. One side holds a real service call's transaction open, the other goes through the API,
// and pg_locks shows the API request waiting before the holder commits, so
// no test depends on a sleep. After both commit, every entry from the batch
// carries the batch's basis, whichever side went first, and neither side
// deadlocks:
//
// - an edit against a restore: the restore reads the batch FOR SHARE, so it
//   waits for an edit and takes its figures, or the edit waits and rewrites it.
// - an edit against a removal then a restore: a removal the edit waits for
//   leaves a row the edit never sees, and the restore takes the batch's figures.
// - an edit against an add from the batch: the add holds the batch FOR SHARE.
// - an edit against saving the batch as a recipe: the copy holds it FOR SHARE.
// - two edits: the second waits on the batch, and the last one saved wins.

const OWN = { energyKcal: 100, proteinG: 10, carbsG: 0, fatG: 0 };

await describeWithDb("cookEditRaces", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const c = cooksApi(d);
  const sessions = sessionApi(suite);
  const today = () => helsinkiToday();

  /** A batch of a one-line recipe serving 2, with two planned servings today. */
  async function batch(user: ApiUser) {
    const food = await d.ownFood(user, OWN);
    const recipe = recipeBody([counted(food, { grams: 200 })]);
    await r.created(user, recipe);
    const logged = await c.created(
      user,
      cookBody(recipe.id, today(), asMade(recipe.lines), {
        add: [
          { date: today(), status: "planned" },
          { date: today(), status: "planned" },
        ],
      }),
    );
    const cook = (await c.get(user, logged.cook.id)).body;
    return { recipe, cook, entryIds: logged.entries.map((e: { id: string }) => e.id) as string[] };
  }

  /** The edit every race makes: the batch now gives 4 servings, so one serving is 50 kcal. */
  const toFour = (cook: Parameters<typeof editBodyOf>[0]) =>
    CookEditBodySchema.parse({ ...editBodyOf(cook), servings: 4 });

  /** Every entry from the cook beside the cook's own basis, as stored. */
  async function basesOf(cookId: string) {
    const cook = await suite.client.query("SELECT basis_energy_kcal FROM cooks WHERE id = $1", [cookId]);
    const rows = await suite.client.query("SELECT basis_energy_kcal FROM entries WHERE cook_id = $1 ORDER BY id", [
      cookId,
    ]);
    return { cook: Number(cook.rows[0].basis_energy_kcal), entries: rows.rows.map((e) => Number(e.basis_energy_kcal)) };
  }

  describe("an edit against a restore", () => {
    it("a restore that comes while the edit holds the batch waits, and comes back with the new figures", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds } = await batch(user);
      expect((await d.remove(user, entryIds[0]!)).status).toBe(200);
      const edit = await serviceHolder(await d.contextAt(user.id), (ctx) => updateCook(ctx, cook.id, toFour(cook)));

      const restoring = d.restore(user, entryIds[0]!).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      const res = await restoring;

      expect(waited).toBe(1);
      expect(res.status).toBe(201);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50] });
    });

    it("an edit that comes while a restore holds the batch waits, and rewrites the restored entry", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds } = await batch(user);
      expect((await d.remove(user, entryIds[0]!)).status).toBe(200);
      const restore = await serviceHolder(await d.contextAt(user.id), (ctx) => restoreEntry(ctx, entryIds[0]!));

      const editing = c.edit(user, cook.id, toFour(cook)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await restore.commit();
      const res = await editing;

      expect(restore.value.outcome).toBe("created");
      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50] });
    });
  });

  describe("an edit against a removal, then a restore", () => {
    it("an edit that waits on a removal skips the removed row, and the restore after takes the new figures", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds } = await batch(user);
      const removal = await serviceHolder(await d.contextAt(user.id), (ctx) => removeEntry(ctx, entryIds[0]!));

      const editing = c.edit(user, cook.id, toFour(cook)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await removal.commit();
      const res = await editing;
      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect((await basesOf(cook.id)).entries).toHaveLength(1);

      expect((await d.restore(user, entryIds[0]!)).status).toBe(201);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50] });
    });

    it("a removal that comes while the edit holds its entries waits, and removes the rewritten row", async () => {
      const user = await signUp(suite.client);
      const { cook, entryIds } = await batch(user);
      const edit = await serviceHolder(await d.contextAt(user.id), (ctx) => updateCook(ctx, cook.id, toFour(cook)));

      const removing = d.remove(user, entryIds[0]!).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      expect((await removing).status).toBe(200);
      expect(waited).toBe(1);

      expect((await d.restore(user, entryIds[0]!)).status).toBe(201);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50] });
    });
  });

  describe("an edit against an add from the batch", () => {
    const addBody = (recipeId: string, cookId: string) =>
      AddEntryBodySchema.parse({ ...recipeEntryBody(recipeId, today()), cookId });

    it("an add that holds the batch FOR SHARE makes the edit wait, and the edit rewrites the new serving", async () => {
      const user = await signUp(suite.client);
      const { recipe, cook } = await batch(user);
      const body = addBody(recipe.id, cook.id);
      const add = await serviceHolder(await d.contextAt(user.id), (ctx) => addEntry(ctx, body));

      const editing = c.edit(user, cook.id, toFour(cook)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await add.commit();
      const res = await editing;

      expect(add.value.outcome).toBe("created");
      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50, 50] });
    });

    it("an add that comes while the edit holds the batch waits, and takes the new figures", async () => {
      const user = await signUp(suite.client);
      const { recipe, cook } = await batch(user);
      const edit = await serviceHolder(await d.contextAt(user.id), (ctx) => updateCook(ctx, cook.id, toFour(cook)));

      const adding = d.add(user, addBody(recipe.id, cook.id)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      const res = await adding;

      expect(waited).toBe(1);
      expect(res.status).toBe(201);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50, 50] });
    });
  });

  describe("two edits of one batch", () => {
    it("the second waits for the first, and the last one saved wins", async () => {
      const user = await signUp(suite.client);
      const { cook } = await batch(user);
      const first = await serviceHolder(await d.contextAt(user.id), (ctx) => updateCook(ctx, cook.id, toFour(cook)));

      const second = c.edit(user, cook.id, { ...editBodyOf(cook), servings: 5 }).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await first.commit();
      const res = await second;

      expect(first.value.outcome).toBe("changed");
      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(res.body.cook.servings).toBe(5);
      expect(await basesOf(cook.id)).toEqual({ cook: 40, entries: [40, 40] });
    });

    it("two edits parked behind a held own food both finish, and the last one saved wins", async () => {
      const user = await signUp(suite.client);
      const { recipe, cook } = await batch(user);
      // The first edit parks on the food after taking the batch. The second
      // parks on the batch itself. Held FOR SHARE, both would hold the batch
      // and deadlock on their UPDATE of it once the food is let go.
      const holder = await sqlHolder(suite.url);
      await holder.query("SELECT id FROM foods WHERE id = $1 FOR UPDATE", [recipe.lines[0]!.foodId]);

      const first = c.edit(user, cook.id, toFour(cook)).then((res) => res);
      expect(await sessions.queuedOnLock(1)).toBe(1);
      const second = c.edit(user, cook.id, { ...editBodyOf(cook), servings: 5 }).then((res) => res);
      const waited = await sessions.queuedOnLock(2);
      await holder.commit();
      const [one, two] = [await first, await second];

      expect(waited).toBe(2);
      expect([one.status, two.status]).toEqual([200, 200]);
      expect(await basesOf(cook.id)).toEqual({ cook: 40, entries: [40, 40] });
    });
  });

  describe("an edit against saving the batch as a recipe", () => {
    it("the copy holds the batch, the edit waits, and both commit", async () => {
      const user = await signUp(suite.client);
      const { cook } = await batch(user);
      const body = CookAsRecipeBodySchema.parse({ id: randomUUID(), name: "Shakshuka, mine" });
      const save = await serviceHolder(await d.contextAt(user.id), (ctx) => saveCookAsRecipe(ctx, cook.id, body));

      const editing = c.edit(user, cook.id, toFour(cook)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await save.commit();
      const res = await editing;

      expect(save.value.outcome).toBe("created");
      // The copy took the batch as it was before the edit.
      expect(save.value.value.servings).toBe(2);
      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50] });
    });

    it("a copy that comes while the edit holds the batch waits, and copies the batch as edited", async () => {
      const user = await signUp(suite.client);
      const { cook } = await batch(user);
      const edit = await serviceHolder(await d.contextAt(user.id), (ctx) => updateCook(ctx, cook.id, toFour(cook)));

      const saving = c.saveAsRecipe(user, cook.id, { id: randomUUID(), name: "Shakshuka, mine" }).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      const res = await saving;

      expect(waited).toBe(1);
      expect(res.status).toBe(201);
      expect(res.body.servings).toBe(4);
      expect(await basesOf(cook.id)).toEqual({ cook: 50, entries: [50, 50] });
    });
  });
});
