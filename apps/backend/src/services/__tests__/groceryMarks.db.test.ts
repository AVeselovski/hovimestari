import { expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp } from "../../__tests__/support/apiUser.js";
import { addDays, daysApi, helsinkiToday } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { recipeEntryBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// What a tick or a removal stores on a real database: marks for lines the
// plan does not hold now, the one key that is skipped, the cap of 500, and
// what Clear and an account's deletion take with them.

const PER_100G = { energyKcal: 40, proteinG: 1, carbsG: 9, fatG: 0 };
const GROCERY_TABLES = ["grocery_lists", "grocery_batches", "grocery_marks", "grocery_items", "grocery_choices"];

await describeWithDb("groceryMarks", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const g = groceriesApi(d, r);
  const seen = () => ({ ...g.week(), recipes: [] });
  const marksOf = async (listId: string) =>
    (await suite.client.query("SELECT key, state FROM grocery_marks WHERE list_id = $1 ORDER BY key", [listId]))
      .rows as { key: string; state: string | null }[];
  const rowsOf = async (userId: string) => {
    const counts: Record<string, number> = {};
    for (const t of GROCERY_TABLES) {
      counts[t] = (
        await suite.client.query(`SELECT count(*)::int AS n FROM ${t} WHERE user_id = $1`, [userId])
      ).rows[0].n;
    }
    return counts;
  };

  it("stores a tick for a food the plan does not hold now, and judges the line by it when the food returns", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    const chili = await g.planned(user, onion, { planned: 0 });
    const id = await g.started(user);
    const key = `f:${onion}`;
    const at300 = { ...g.week(), recipes: [{ recipeId: chili.id, amounts: [{ unit: "g", steps: 3000 }] }] };
    expect((await g.ticks(user, id, { ticked: true, lines: [{ key, seen: at300 }] })).status).toBe(204);
    expect(await marksOf(id)).toEqual([{ key, state: "ticked" }]);
    expect(g.lineIn(await g.read(user), key)).toBeUndefined();
    await d.added(user, recipeEntryBody(chili.id, helsinkiToday(), { servings: 4 }));
    expect(g.lineIn(await g.read(user), key)).toMatchObject({ ticked: true, more: null });
  });

  it("keeps the seen of a tick for a food the plan does not hold now, so a second tick with another seen stores nothing", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    const chili = await g.planned(user, onion, { planned: 0 });
    const id = await g.started(user);
    const key = `f:${onion}`;
    const seenOf = async () =>
      (await suite.client.query("SELECT seen FROM grocery_marks WHERE list_id = $1", [id])).rows[0].seen;
    const at = (steps: number) => ({
      ...g.week(),
      recipes: [{ recipeId: chili.id, amounts: [{ unit: "g", steps }] }],
    });
    await g.ticks(user, id, { ticked: true, lines: [{ key, seen: at(3000) }] });
    const first = await seenOf();
    expect((await g.ticks(user, id, { ticked: true, lines: [{ key, seen: at(9000) }] })).status).toBe(204);
    expect(await seenOf()).toEqual(first);
    expect(g.lineIn(await g.read(user), key)).toBeUndefined();
  });

  it("skips a tick or a removal for an item that does not exist, so Undo brings back no stray tick", async () => {
    const user = await signUp(suite.client);
    const id = await g.started(user);
    const item = randomUUID();
    const body = { id: item, name: "Talouspaperi", amount: null, aisle: "other" };
    await g.item(user, id, body);
    const removed = await g.removals(user, id, { removed: true, lines: [{ key: `h:${item}`, seen: seen() }] });
    expect(g.lineIn(removed.body, `h:${item}`)).toBeUndefined();
    expect((await g.ticks(user, id, { ticked: true, lines: [{ key: `h:${item}`, seen: seen() }] })).status).toBe(204);
    expect((await g.removals(user, id, { removed: true, lines: [{ key: `h:${item}`, seen: seen() }] })).status).toBe(
      200,
    );
    expect(await marksOf(id)).toEqual([]);
    const back = await g.item(user, id, body);
    expect(back.status).toBe(201);
    expect(g.lineIn(back.body, `h:${item}`)).toMatchObject({ ticked: false });
  });

  it("refuses the 501st mark with grocery_marks_too_many and keeps the 500", async () => {
    const user = await signUp(suite.client);
    const id = await g.started(user);
    for (let n = 0; n < 5; n++) {
      const lines = Array.from({ length: 100 }, (_, i) => ({ key: `n:asia ${n * 100 + i}`, seen: seen() }));
      expect((await g.ticks(user, id, { ticked: true, lines })).status).toBe(204);
    }
    const res = await g.ticks(user, id, { ticked: true, lines: [{ key: "n:yksi liikaa", seen: seen() }] });
    expect([res.status, res.body.code]).toEqual([400, "grocery_marks_too_many"]);
    const own = await g.line(user, id, { key: "n:asia 0", name: "Asia nolla" });
    expect([own.status, own.body.code]).toEqual([404, "grocery_line_not_found"]);
    expect((await marksOf(id)).length).toBe(500);
    // A tick again on a key already marked is no new mark.
    expect((await g.ticks(user, id, { ticked: true, lines: [{ key: "n:asia 1", seen: seen() }] })).status).toBe(204);
  });

  it("puts back the plan's name at 500 marks, since a put-back on a line with no mark stores nothing", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    for (let n = 0; n < 5; n++) {
      const lines = Array.from({ length: 100 }, (_, i) => ({ key: `n:asia ${n * 100 + i}`, seen: seen() }));
      await g.ticks(user, id, { ticked: true, lines });
    }
    const back = await g.line(user, id, { key: `f:${onion}`, name: null, amount: null });
    expect(back.status).toBe(200);
    expect((await marksOf(id)).length).toBe(500);
    const own = await g.line(user, id, { key: `f:${onion}`, name: "Punasipuli" });
    expect([own.status, own.body.code]).toEqual([400, "grocery_marks_too_many"]);
  });

  it("unticking a removed line changes nothing: it stays removed", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const key = `f:${onion}`;
    const list = await g.read(user);
    const at = g.seenOf(list, g.lineIn(list, key)!);
    expect((await g.removals(user, id, { removed: true, lines: [{ key, seen: at }] })).status).toBe(200);
    expect((await g.ticks(user, id, { ticked: false, lines: [{ key }] })).status).toBe(204);
    expect(await marksOf(id)).toEqual([{ key, state: "removed" }]);
    expect(g.lineIn(await g.read(user), key)).toBeUndefined();
  });

  it("skips a removal of a line left off, so putting it back brings it back to its aisle", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const key = `f:${onion}`;
    const list = await g.read(user);
    const at = g.seenOf(list, g.lineIn(list, key)!);
    expect((await g.line(user, id, { key, leftOff: true })).status).toBe(200);
    const removed = await g.removals(user, id, { removed: true, lines: [{ key, seen: at }] });
    expect(removed.status).toBe(200);
    expect(await marksOf(id)).toEqual([]);
    const back = await g.line(user, id, { key, leftOff: false });
    expect(back.body.aisles.flatMap((a: { lines: { key: string }[] }) => a.lines.map((l) => l.key))).toContain(key);
  });

  it("keeps the seen of a tick the list shows holding, and replaces a lapsed one", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const key = `f:${onion}`;
    const seenOf = async () =>
      (await suite.client.query("SELECT seen FROM grocery_marks WHERE list_id = $1", [id])).rows[0].seen;
    const list = await g.read(user);
    const at = g.seenOf(list, g.lineIn(list, key)!);
    await g.ticks(user, id, { ticked: true, lines: [{ key, seen: at }] });
    const first = await seenOf();
    const more = { ...at, recipes: at.recipes.map((r) => ({ ...r, amounts: [{ unit: "g", steps: 9000 }] })) };
    await g.ticks(user, id, { ticked: true, lines: [{ key, seen: more }] });
    expect(await seenOf()).toEqual(first);
    // Lohikeitto adds onion, so the tick lapses, and a tick sent now takes what the list shows.
    await g.planned(user, onion, { grams: 150, name: "Lohikeitto" });
    const lapsed = await g.read(user);
    expect(g.lineIn(lapsed, key)).toMatchObject({ ticked: false });
    const now = g.seenOf(lapsed, g.lineIn(lapsed, key)!);
    await g.ticks(user, id, { ticked: true, lines: [{ key, seen: now }] });
    expect((await seenOf()).recipes).toHaveLength(2);
    expect(g.lineIn(await g.read(user), key)).toMatchObject({ ticked: true });
  });

  it("keeps a removal the list shows holding, so the line comes back as it would without a second removal", async () => {
    // Two people remove onion the same way. One sends the removal again with a larger seen. Then Chili doubles.
    const removedOnion = async (again: boolean) => {
      const user = await signUp(suite.client);
      const onion = await d.ownFood(user, PER_100G, "Sipuli");
      const chili = await g.planned(user, onion);
      const id = await g.started(user);
      const key = `f:${onion}`;
      const list = await g.read(user);
      const at = g.seenOf(list, g.lineIn(list, key)!);
      await g.removals(user, id, { removed: true, lines: [{ key, seen: at }] });
      if (again) {
        const larger = { ...at, recipes: at.recipes.map((r) => ({ ...r, amounts: [{ unit: "g", steps: 9000 }] })) };
        expect((await g.removals(user, id, { removed: true, lines: [{ key, seen: larger }] })).status).toBe(200);
      }
      expect(g.lineIn(await g.read(user), key)).toBeUndefined();
      await d.added(user, recipeEntryBody(chili.id, helsinkiToday(), { servings: 4 }));
      // What the list shows of the line, without the ids that differ between the two people.
      const { name, ticked, more, need, aisle } = g.lineIn(await g.read(user), key)! as Record<string, unknown>;
      return { name, ticked, more, need, aisle };
    };
    const once = await removedOnion(false);
    expect(once).toMatchObject({ ticked: false, more: { amounts: [expect.objectContaining({ steps: 3000 })] } });
    expect(await removedOnion(true)).toEqual(once);
  });

  it("replaces a removal the list shows lapsed, so the line leaves the list again", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const key = `f:${onion}`;
    const list = await g.read(user);
    await g.removals(user, id, { removed: true, lines: [{ key, seen: g.seenOf(list, g.lineIn(list, key)!) }] });
    await g.planned(user, onion, { grams: 150, name: "Lohikeitto" });
    const lapsed = await g.read(user);
    expect(g.lineIn(lapsed, key)).toMatchObject({ more: expect.anything() });
    const now = g.seenOf(lapsed, g.lineIn(lapsed, key)!);
    await g.removals(user, id, { removed: true, lines: [{ key, seen: now }] });
    expect(g.lineIn(await g.read(user), key)).toBeUndefined();
  });

  it("replaces a lapsed tick on a line left off, so the line shows ticked there again", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const key = `f:${onion}`;
    const list = await g.read(user);
    await g.ticks(user, id, { ticked: true, lines: [{ key, seen: g.seenOf(list, g.lineIn(list, key)!) }] });
    await g.line(user, id, { key, leftOff: true });
    await g.planned(user, onion, { grams: 150, name: "Lohikeitto" });
    const leftOff = async () => (await g.read(user)).leftOff;
    const [lapsed] = await leftOff();
    expect(lapsed).toMatchObject({ key, ticked: false, more: expect.anything() });
    const now = g.seenOf(await g.read(user), lapsed);
    await g.ticks(user, id, { ticked: true, lines: [{ key, seen: now }] });
    expect(await leftOff()).toEqual([expect.objectContaining({ key, ticked: true, more: null })]);
  });

  it("stores a name equal to the plan's own name as no name of the person's own", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const key = `f:${onion}`;
    const res = await g.line(user, id, { key, name: "Sipuli", amount: "2 pcs" });
    expect(g.lineIn(res.body, key)).toMatchObject({ name: "Sipuli", own: { name: null, amount: "2 pcs" } });
    const rows = await suite.client.query("SELECT own_name, own_amount FROM grocery_marks WHERE list_id = $1", [id]);
    expect(rows.rows).toEqual([{ own_name: null, own_amount: "2 pcs" }]);
  });

  it("stores a tick's seen with recipe ids in lower case and without recipes that gave the line no amounts", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    const chili = await g.planned(user, onion);
    const id = await g.started(user);
    const empty = randomUUID();
    const at = {
      ...g.week(),
      recipes: [
        { recipeId: chili.id.toUpperCase(), amounts: [{ unit: "g", steps: 3000 }] },
        { recipeId: empty, amounts: [] },
      ],
    };
    expect((await g.ticks(user, id, { ticked: true, lines: [{ key: `f:${onion}`, seen: at }] })).status).toBe(204);
    const rows = await suite.client.query("SELECT seen FROM grocery_marks WHERE list_id = $1", [id]);
    expect(rows.rows[0].seen.recipes).toEqual([{ recipeId: chili.id, amounts: [{ unit: "g", steps: 3000 }] }]);
    expect(g.lineIn(await g.read(user), `f:${onion}`)).toMatchObject({ ticked: true, more: null });
  });

  it("Clear deletes the list's counts, marks and items, and keeps the aisle choices and lines left off", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    const chili = await g.planned(user, onion);
    const id = await g.started(user);
    await g.batches(user, id, { recipeId: chili.id, batches: 2, seen: { planned: 4, ...g.week() } });
    await g.ticks(user, id, { ticked: true, lines: [{ key: `f:${onion}`, seen: seen() }] });
    await g.item(user, id, { id: randomUUID(), name: "Paperi", amount: null, aisle: "other" });
    await g.line(user, id, { key: `f:${onion}`, aisle: "frozen" });
    await g.line(user, id, { key: "n:salt", leftOff: true });
    expect(await rowsOf(user.id)).toEqual({
      grocery_lists: 1,
      grocery_batches: 1,
      grocery_marks: 1,
      grocery_items: 1,
      grocery_choices: 2,
    });
    await g.clear(user, id);
    expect(await rowsOf(user.id)).toEqual({
      grocery_lists: 0,
      grocery_batches: 0,
      grocery_marks: 0,
      grocery_items: 0,
      grocery_choices: 2,
    });
  });

  it("moving the days onto days that share none starts a new list with no tick, count or item", async () => {
    const user = await signUp(suite.client);
    const id = await g.started(user);
    await g.item(user, id, { id: randomUUID(), name: "Paperi", amount: null, aisle: "other" });
    await g.ticks(user, id, { ticked: true, lines: [{ key: "n:suola", seen: seen() }] });
    const next = randomUUID();
    const res = await g.days(user, {
      id: next,
      ifList: id,
      from: addDays(g.week().to, 1),
      to: addDays(g.week().to, 7),
    });
    expect([res.status, res.body.list.id]).toEqual([201, next]);
    expect(await rowsOf(user.id)).toMatchObject({ grocery_lists: 1, grocery_marks: 0, grocery_items: 0 });
  });

  it("deleting the account removes every grocery row", async () => {
    const user = await signUp(suite.client);
    const id = await g.started(user);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    const chili = await g.planned(user, onion);
    await g.batches(user, id, { recipeId: chili.id, batches: 2, seen: { planned: 4, ...g.week() } });
    await g.ticks(user, id, { ticked: true, lines: [{ key: "n:salt", seen: seen() }] });
    await g.item(user, id, { id: randomUUID(), name: "Paperi", amount: null, aisle: "other" });
    await g.line(user, id, { key: "n:salt", leftOff: true });
    expect(Object.values(await rowsOf(user.id))).toEqual([1, 1, 1, 1, 1]);
    await suite.client.query("DELETE FROM users WHERE id = $1", [user.id]);
    expect(Object.values(await rowsOf(user.id))).toEqual([0, 0, 0, 0, 0]);
  });
});
