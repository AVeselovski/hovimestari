import { AddEntryBodySchema, CookAsRecipeBodySchema, CookEditBodySchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { asMade, cookBody, cooksApi, editBodyOf } from "../../__tests__/support/cooksApi.js";
import { addDays, daysApi, helsinkiToday } from "../../__tests__/support/daysApi.js";
import { serviceHolder, sqlHolder } from "../../__tests__/support/holder.js";
import { counted, recipeBody, recipeEntryBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { sessionApi } from "../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { updateCook, updateEntryCook } from "../writes/cookEdits.js";
import { saveCookAsRecipe } from "../writes/cooks.js";
import { addEntry, removeEntry, restoreEntry } from "../writes/entries.js";

// The races a change of one entry's batch meets, run on two connections. One
// side holds a real service call's transaction open, the other goes through
// the API, and pg_locks shows the API request waiting before the holder
// commits, so no test depends on a sleep. Whichever side went first, both
// finish, the entries nobody named are byte-equal, every entry carries the
// basis of the batch it is on, and every batch feeds an entry or a removed
// one (`settled`).

const OWN = { energyKcal: 100, proteinG: 10, carbsG: 0, fatG: 0 };

await describeWithDb("entryCookRaces", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const c = cooksApi(d);
  const sessions = sessionApi(suite);
  const today = () => helsinkiToday();
  const rows = async (text: string, values: unknown[]) => (await suite.client.query(text, values)).rows;
  const entryRow = async (id: string) => (await rows("SELECT * FROM entries WHERE id = $1", [id]))[0];
  const cookRow = async (id: string) => (await rows("SELECT * FROM cooks WHERE id = $1", [id]))[0];

  /** A batch of a one-line recipe serving 2, 100 kcal a serving, with `n` planned servings today. */
  async function batch(user: ApiUser, n: number) {
    const food = await d.ownFood(user, OWN);
    const recipe = recipeBody([counted(food, { grams: 200 })]);
    await r.created(user, recipe);
    const add = Array.from({ length: n }, () => ({ date: today(), status: "planned" as const }));
    const logged = await c.created(user, cookBody(recipe.id, today(), asMade(recipe.lines), { add }));
    const cook = (await c.get(user, logged.cook.id)).body;
    return { recipe, cook, ids: logged.entries.map((e: { id: string }) => e.id) as string[] };
  }

  /** The batch giving `servings`: 200 kcal over 4 is 50 a serving, over 5 is 40. */
  const giving = (cook: Parameters<typeof editBodyOf>[0], servings: number) =>
    CookEditBodySchema.parse({ ...editBodyOf(cook), servings });

  /** Runs `edit` of the entry through the service and holds it open. */
  const held = async (user: ApiUser, entryId: string, body: ReturnType<typeof giving>) =>
    serviceHolder(await d.contextAt(user.id), (ctx) => updateEntryCook(ctx, entryId, body));

  /** The kcal of a serving of each entry, by the order of `ids`. */
  const kcalOf = async (ids: string[]) =>
    Promise.all(ids.map(async (id) => Number((await entryRow(id)).basis_energy_kcal)));
  const cookIdOf = async (id: string) => (await entryRow(id)).cook_id as string;

  /** Every entry of the user's carries its batch's basis, and no batch is left that nothing names. */
  async function settled(user: ApiUser, cookCount: number) {
    const apart = await rows(
      `SELECT e.id FROM entries e JOIN cooks c ON c.id = e.cook_id
        WHERE e.user_id = $1 AND (e.basis_energy_kcal, e.basis_protein_g, e.basis_carbs_g, e.basis_fat_g)
              IS DISTINCT FROM (c.basis_energy_kcal, c.basis_protein_g, c.basis_carbs_g, c.basis_fat_g)`,
      [user.id],
    );
    const idle = await rows(
      `SELECT id FROM cooks c WHERE user_id = $1
          AND NOT EXISTS (SELECT 1 FROM entries e WHERE e.cook_id = c.id)
          AND NOT EXISTS (SELECT 1 FROM removed_entries x WHERE x.row->>'cook_id' = c.id::text)`,
      [user.id],
    );
    const cooks = await rows("SELECT id FROM cooks WHERE user_id = $1", [user.id]);
    expect({ apart, idle, cooks: cooks.length }).toEqual({ apart: [], idle: [], cooks: cookCount });
  }

  describe("two entries of one batch edited at once", () => {
    it("the second waits, finds its entry alone, and changes the batch in place", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const first = await held(user, ids[0]!, giving(cook, 4));

      const second = c.editEntry(user, ids[1]!, giving(cook, 5)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await first.commit();
      const firstRow = await entryRow(ids[0]!);
      const res = await second;

      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(res.body.cook.id).toBe(cook.id);
      expect(await entryRow(ids[0]!)).toEqual(firstRow);
      expect(await kcalOf(ids)).toEqual([50, 40]);
      await settled(user, 2);
    });

    it("both split with a third entry there, which stays byte-equal, and neither deadlocks behind a held food", async () => {
      const user = await signUp(suite.client);
      const { recipe, cook, ids } = await batch(user, 3);
      const before = [await entryRow(ids[2]!), await cookRow(cook.id)];
      // The first parks on the food after taking the batch, the second on the batch itself.
      const holder = await sqlHolder(suite.url);
      await holder.query("SELECT id FROM foods WHERE id = $1 FOR UPDATE", [recipe.lines[0]!.foodId]);

      const first = c.editEntry(user, ids[0]!, giving(cook, 4)).then((res) => res);
      expect(await sessions.queuedOnLock(1)).toBe(1);
      const second = c.editEntry(user, ids[1]!, giving(cook, 5)).then((res) => res);
      const waited = await sessions.queuedOnLock(2);
      await holder.commit();
      const [one, two] = [await first, await second];

      expect(waited).toBe(2);
      expect([one.status, two.status]).toEqual([200, 200]);
      expect(await kcalOf(ids)).toEqual([50, 40, 100]);
      expect([await entryRow(ids[2]!), await cookRow(cook.id)]).toEqual(before);
      await settled(user, 3);
    });
  });

  describe("one entry edited twice at once", () => {
    it.each([
      { sent: "the same body", servings: 4, outcome: "unchanged", kcal: 50 },
      { sent: "another body", servings: 5, outcome: "changed", kcal: 40 },
    ])("$sent is judged against the batch the first edit made, and one batch is split off", async (t) => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const other = await entryRow(ids[1]!);
      const first = await held(user, ids[0]!, giving(cook, 4));

      const second = c.editEntry(user, ids[0]!, giving(cook, t.servings)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await first.commit();
      const res = await second;

      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(res.body.outcome).toBe(t.outcome);
      expect(res.body.cook.id).toBe(first.value.value.cook.id);
      expect(await kcalOf(ids)).toEqual([t.kcal, 100]);
      expect(await entryRow(ids[1]!)).toEqual(other);
      await settled(user, 2);
    });

    it("an edit waiting on a batch its entry left, and that is gone, changes the batch the entry is on now", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 1);
      const own = randomUUID();
      const holder = await sqlHolder(suite.url);
      await holder.query(
        `INSERT INTO cooks SELECT (jsonb_populate_record(NULL::cooks, to_jsonb(c) || jsonb_build_object('id', $2::text))).*
           FROM cooks c WHERE id = $1`,
        [cook.id, own],
      );
      await holder.query("UPDATE entries SET cook_id = $2 WHERE id = $1", [ids[0], own]);
      await holder.query("DELETE FROM cooks WHERE id = $1", [cook.id]);

      const editing = c.editEntry(user, ids[0]!, giving(cook, 4)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await holder.commit();
      const res = await editing;

      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(res.body.cook.id).toBe(own);
      expect(await kcalOf(ids)).toEqual([50]);
      await settled(user, 1);
    });
  });

  describe("against a restore of another serving", () => {
    it("an edit that comes while the restore holds the batch waits, then splits, and the restored serving is as it was", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const before = await entryRow(ids[0]!);
      expect((await d.remove(user, ids[0]!)).status).toBe(200);
      const restore = await serviceHolder(await d.contextAt(user.id), (ctx) => restoreEntry(ctx, ids[0]!));

      const editing = c.editEntry(user, ids[1]!, giving(cook, 4)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await restore.commit();
      const res = await editing;

      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await entryRow(ids[0]!)).toEqual(before);
      expect(await kcalOf(ids)).toEqual([100, 50]);
      await settled(user, 2);
    });

    it("a restore that comes while the edit holds the batch waits, and comes back as it was", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const before = await entryRow(ids[0]!);
      expect((await d.remove(user, ids[0]!)).status).toBe(200);
      const edit = await held(user, ids[1]!, giving(cook, 4));

      const restoring = d.restore(user, ids[0]!).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();

      expect((await restoring).status).toBe(201);
      expect(waited).toBe(1);
      expect(await entryRow(ids[0]!)).toEqual(before);
      await settled(user, 2);
    });
  });

  describe("against a removal of the entry itself", () => {
    it("a removal that comes while the edit holds the entry keeps the new batch, and an undo returns to it", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const edit = await held(user, ids[0]!, giving(cook, 4));

      const removing = d.remove(user, ids[0]!).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      expect((await removing).status).toBe(200);
      expect(waited).toBe(1);
      await settled(user, 2);

      expect((await d.restore(user, ids[0]!)).status).toBe(201);
      expect(await cookIdOf(ids[0]!)).toBe(edit.value.value.cook.id);
      expect(await kcalOf(ids)).toEqual([50, 100]);
      await settled(user, 2);
    });

    it.each([
      { batchOf: "a shared batch", n: 2, body: { servings: 4 } },
      { batchOf: "its own batch", n: 1, body: { servings: 4 } },
      { batchOf: "its own batch, the day alone", n: 1, body: { date: addDays(helsinkiToday(), -1) } },
    ])("an edit of $batchOf that waits on the removal answers entry_not_found and stores nothing", async (t) => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, t.n);
      const before = await cookRow(cook.id);
      const removal = await serviceHolder(await d.contextAt(user.id), (ctx) => removeEntry(ctx, ids[0]!));

      const editing = c.editEntry(user, ids[0]!, { ...editBodyOf(cook), ...t.body }).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await removal.commit();
      const res = await editing;

      expect(waited).toBe(1);
      expect([res.status, res.body.code]).toEqual([404, "entry_not_found"]);
      expect(await cookRow(cook.id)).toEqual(before);
      await settled(user, 1);
      expect((await d.restore(user, ids[0]!)).status).toBe(201);
      await settled(user, 1);
    });
  });

  describe("against a removal of another serving", () => {
    it("an edit while that serving is being removed splits, and the serving comes back as it was", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const before = await entryRow(ids[1]!);
      const removal = await serviceHolder(await d.contextAt(user.id), (ctx) => removeEntry(ctx, ids[1]!));

      // The two touch no row in common, so the edit does not wait.
      const res = await c.editEntry(user, ids[0]!, giving(cook, 4));
      await removal.commit();

      expect(res.status).toBe(200);
      expect(res.body.cook.id).not.toBe(cook.id);
      expect((await d.restore(user, ids[1]!)).status).toBe(201);
      expect(await entryRow(ids[1]!)).toEqual(before);
      await settled(user, 2);
    });
  });

  describe("against servings added from the batch", () => {
    const addBody = (recipeId: string, cookId: string) =>
      AddEntryBodySchema.parse({ ...recipeEntryBody(recipeId, today()), cookId });

    it("an add first: the edit waits, counts the new serving, splits, and leaves it as added", async () => {
      const user = await signUp(suite.client);
      const { recipe, cook, ids } = await batch(user, 1);
      const body = addBody(recipe.id, cook.id);
      const add = await serviceHolder(await d.contextAt(user.id), (ctx) => addEntry(ctx, body));

      const editing = c.editEntry(user, ids[0]!, giving(cook, 4)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await add.commit();
      const added = await entryRow(body.id);
      const res = await editing;

      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await entryRow(body.id)).toEqual(added);
      expect(await kcalOf([ids[0]!, body.id])).toEqual([50, 100]);
      await settled(user, 2);
    });

    it("an edit in place first: the add waits, and takes the batch as it is then", async () => {
      const user = await signUp(suite.client);
      const { recipe, cook, ids } = await batch(user, 1);
      const body = addBody(recipe.id, cook.id);
      const edit = await held(user, ids[0]!, giving(cook, 4));

      const adding = d.add(user, body).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();

      expect((await adding).status).toBe(201);
      expect(waited).toBe(1);
      expect(await kcalOf([ids[0]!, body.id])).toEqual([50, 50]);
      await settled(user, 1);
    });
  });

  describe("against the purge", () => {
    it("keeps both batches while one feeds a removed serving, and drops the old one once that expires", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const spare = await d.added(user, d.estimateBody(OWN));
      const now = new Date();
      await removeEntry(await d.contextAt(user.id, new Date(now.getTime() - 11 * 60 * 1000)), ids[1]!);
      const edit = await held(user, ids[0]!, giving(cook, 4));

      // This removal purges the expired serving. The batch still feeds the entry, whose move is not committed.
      expect((await d.remove(user, spare.id)).status).toBe(200);
      expect(await cookRow(cook.id)).toBeDefined();
      await edit.commit();
      const after = await entryRow(ids[0]!);
      expect((await d.restore(user, spare.id)).status).toBe(201);

      expect(await cookRow(cook.id)).toBeUndefined();
      expect(await entryRow(ids[0]!)).toEqual(after);
      await settled(user, 1);
    });
  });

  describe("against saving the batch as a recipe", () => {
    it("the copy first: the edit waits, and the copy holds the batch as it was", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 1);
      const body = CookAsRecipeBodySchema.parse({ id: randomUUID(), name: "Shakshuka, mine" });
      const save = await serviceHolder(await d.contextAt(user.id), (ctx) => saveCookAsRecipe(ctx, cook.id, body));

      const editing = c.editEntry(user, ids[0]!, giving(cook, 4)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await save.commit();

      expect((await editing).status).toBe(200);
      expect(waited).toBe(1);
      expect(save.value.value.servings).toBe(2);
      await settled(user, 1);
    });

    it("the edit first: the copy waits, and holds the batch as edited", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 1);
      const edit = await held(user, ids[0]!, giving(cook, 4));

      const saving = c.saveAsRecipe(user, cook.id, { id: randomUUID(), name: "Shakshuka, mine" }).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      const res = await saving;

      expect(waited).toBe(1);
      expect([res.status, res.body.servings]).toEqual([201, 4]);
      await settled(user, 1);
    });
  });

  describe("against an installed old web app's change of the whole batch", () => {
    it("the split first: the old app's change waits, and reaches only the entries still on the batch", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 3);
      const edit = await held(user, ids[0]!, giving(cook, 4));

      const old = c.edit(user, cook.id, giving(cook, 5)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await edit.commit();
      const row = await entryRow(ids[0]!);

      expect((await old).status).toBe(200);
      expect(waited).toBe(1);
      expect(await entryRow(ids[0]!)).toEqual(row);
      expect(await kcalOf(ids)).toEqual([50, 40, 40]);
      await settled(user, 2);
    });

    it("the old app's change first: the edit waits, and splits off the batch as it is then", async () => {
      const user = await signUp(suite.client);
      const { cook, ids } = await batch(user, 2);
      const old = await serviceHolder(await d.contextAt(user.id), (ctx) => updateCook(ctx, cook.id, giving(cook, 5)));

      const editing = c.editEntry(user, ids[0]!, giving(cook, 4)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await old.commit();

      expect((await editing).status).toBe(200);
      expect(waited).toBe(1);
      expect(await kcalOf(ids)).toEqual([50, 40]);
      await settled(user, 2);
    });
  });
});
