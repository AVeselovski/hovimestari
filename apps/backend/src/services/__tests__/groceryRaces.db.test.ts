import {
  GroceryBatchesBodySchema,
  GroceryDaysBodySchema,
  GroceryLineChangeBodySchema,
  GroceryTicksBodySchema,
} from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp } from "../../__tests__/support/apiUser.js";
import { addDays, daysApi, helsinkiToday } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { serviceHolder } from "../../__tests__/support/holder.js";
import { recipeEntryBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { sessionApi } from "../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import {
  changeGroceryLine,
  clearGroceryList,
  setGroceryBatches,
  setGroceryDays,
  setGroceryTicks,
} from "../writes/groceries.js";

// Two devices writing one list at once. The first write is held open by the
// real service (serviceHolder), and the second goes through the API and
// queues on the list's row lock (pg_locks), or on the user's row for a first
// create. Each case ends in a state one of the two orders would give.

const PER_100G = { energyKcal: 40, proteinG: 1, carbsG: 9, fatG: 0 };

await describeWithDb("groceryRaces", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const g = groceriesApi(d, r);
  const sessions = sessionApi(suite);
  const seen = () => ({ ...g.week(), recipes: [] });
  const marksOf = async (listId: string) =>
    (await suite.client.query("SELECT key, state FROM grocery_marks WHERE list_id = $1", [listId])).rows;

  describe("two devices tick and untick one line", () => {
    it.each([
      [true, false],
      [false, true],
    ])("held tick %s, then the API's %s: the last write stands", async (first, second) => {
      const user = await signUp(suite.client);
      const id = await g.started(user);
      const line = { key: "n:suola", seen: seen() };
      if (!first) await g.ticks(user, id, { ticked: true, lines: [line] });
      const held = await serviceHolder(await d.contextAt(user.id), (ctx) =>
        setGroceryTicks(ctx, id, GroceryTicksBodySchema.parse({ ticked: first, lines: [line] })),
      );
      const sending = g.ticks(user, id, { ticked: second, lines: [line] }).then((res) => res);
      expect(await sessions.queuedOnLock(1)).toBe(1);
      await held.commit();
      expect((await sending).status).toBe(204);
      expect(await marksOf(id)).toEqual(second ? [{ key: "n:suola", state: "ticked" }] : []);
    });
  });

  it("a list cleared while another device ticks: the tick answers grocery_list_changed and leaves no mark", async () => {
    const user = await signUp(suite.client);
    const id = await g.started(user);
    const held = await serviceHolder(await d.contextAt(user.id), (ctx) => clearGroceryList(ctx, id));
    const sending = g.ticks(user, id, { ticked: true, lines: [{ key: "n:suola", seen: seen() }] }).then((res) => res);
    expect(await sessions.queuedOnLock(1)).toBe(1);
    await held.commit();
    const res = await sending;
    expect([res.status, res.body.code]).toEqual([409, "grocery_list_changed"]);
    expect(
      (await suite.client.query("SELECT count(*)::int AS n FROM grocery_marks WHERE user_id = $1", [user.id])).rows[0]
        .n,
    ).toBe(0);
  });

  it("two first creates on two devices make one list, and the second answers grocery_list_changed", async () => {
    const user = await signUp(suite.client);
    const [a, b] = [randomUUID(), randomUUID()];
    const held = await serviceHolder(await d.contextAt(user.id), (ctx) =>
      setGroceryDays(ctx, GroceryDaysBodySchema.parse({ id: a, ifList: null, ...g.week() })),
    );
    const sending = g.days(user, { id: b, ifList: null, ...g.week() }).then((res) => res);
    expect(await sessions.queuedOnLock(1)).toBe(1);
    await held.commit();
    const res = await sending;
    expect([res.status, res.body.code]).toEqual([409, "grocery_list_changed"]);
    const lists = await suite.client.query("SELECT id FROM grocery_lists WHERE user_id = $1", [user.id]);
    expect(lists.rows).toEqual([{ id: a }]);
  });

  it("days moved on one device while the other changes a line: both land", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion);
    const id = await g.started(user);
    const moved = { from: addDays(helsinkiToday(), -1), to: addDays(helsinkiToday(), 5) };
    const held = await serviceHolder(await d.contextAt(user.id), (ctx) =>
      setGroceryDays(ctx, GroceryDaysBodySchema.parse({ id: randomUUID(), ifList: id, ...moved })),
    );
    const sending = g.line(user, id, { key: `f:${onion}`, aisle: "frozen" }).then((res) => res);
    expect(await sessions.queuedOnLock(1)).toBe(1);
    await held.commit();
    expect((await sending).status).toBe(200);
    const list = await g.read(user);
    expect(list.list).toEqual({ id, ...moved });
    expect(g.lineIn(list, `f:${onion}`)).toMatchObject({ aisle: "frozen" });
  });

  it("a line changed on one device while the other moves the days: both land", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    await g.planned(user, onion, { date: addDays(helsinkiToday(), 1) });
    const id = await g.started(user);
    const held = await serviceHolder(await d.contextAt(user.id), (ctx) =>
      changeGroceryLine(ctx, id, GroceryLineChangeBodySchema.parse({ key: `f:${onion}`, name: "Punasipuli" })),
    );
    const moved = { from: addDays(helsinkiToday(), 1), to: addDays(helsinkiToday(), 7) };
    const sending = g.days(user, { id: randomUUID(), ifList: id, ...moved }).then((res) => res);
    expect(await sessions.queuedOnLock(1)).toBe(1);
    await held.commit();
    expect((await sending).status).toBe(200);
    expect(g.lineIn(await g.read(user), `f:${onion}`)).toMatchObject({ name: "Punasipuli" });
  });

  it("a batch count set while an entry of that recipe is added: the count holds against what was seen, so the plan's new need shows", async () => {
    const user = await signUp(suite.client);
    const onion = await d.ownFood(user, PER_100G, "Sipuli");
    const chili = await g.planned(user, onion, { planned: 4 });
    const id = await g.started(user);
    const held = await serviceHolder(await d.contextAt(user.id), (ctx) =>
      setGroceryBatches(
        ctx,
        id,
        GroceryBatchesBodySchema.parse({ recipeId: chili.id, batches: 0, seen: { planned: 4, ...g.week() } }),
      ),
    );
    // The add takes the user's row FOR KEY SHARE, as the count does, so it does not wait.
    await d.added(user, recipeEntryBody(chili.id, addDays(helsinkiToday(), 1), { servings: 4 }));
    await held.commit();
    const list = await g.read(user);
    expect(list.recipes[0]).toMatchObject({ planned: 8, planBatches: 2, batches: 2, setBefore: 0 });
  });
});
