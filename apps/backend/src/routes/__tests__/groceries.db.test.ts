import { GroceryListSchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { signUp } from "../../__tests__/support/apiUser.js";
import { asMade, cookBody, cooksApi } from "../../__tests__/support/cooksApi.js";
import { addDays, daysApi, helsinkiToday } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { recipeEntryBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// The grocery list's routes on a real database: the shapes, the statuses,
// which entries the list counts, and every write's refusals. The list's days
// start today in Helsinki, so the suite means the same thing on any day.

const PER_100G = { energyKcal: 40, proteinG: 1, carbsG: 9, fatG: 0 };

await describeWithDb("groceries", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const g = groceriesApi(d, r);
  const cooks = cooksApi(d);
  const today = () => helsinkiToday();
  const foodKey = (id: string) => `f:${id}`;

  describe("shapes and statuses", () => {
    it("answers 401 without a token, from authenticate", async () => {
      const res = await request(suite.app).get("/api/v1/groceries");
      expect(res.status).toBe(401);
      expect(res.body.code).toBe("unauthorized");
    });

    it("answers no list with the week from today suggested, and the store from the account", async () => {
      const user = await signUp(suite.client);
      const res = await g.get(user);
      expect(res.status).toBe(200);
      expect(GroceryListSchema.parse(res.body)).toMatchObject({
        list: null,
        today: today(),
        store: "s_kaupat",
        suggested: g.week(),
        recipes: [],
        aisles: [],
        leftOff: [],
      });
    });

    it("answers 201 for a new list, 200 for its replay and for a move, and 409 for a list it does not hold", async () => {
      const user = await signUp(suite.client);
      const id = randomUUID();
      const first = await g.days(user, { id, ifList: null, ...g.week() });
      expect(first.status).toBe(201);
      expect(GroceryListSchema.parse(first.body).list).toEqual({ id, ...g.week() });
      expect((await g.days(user, { id, ifList: null, ...g.week() })).status).toBe(200);
      const moved = await g.days(user, {
        id: randomUUID(),
        ifList: id,
        from: addDays(today(), 1),
        to: addDays(today(), 7),
      });
      expect([moved.status, moved.body.list.id]).toEqual([200, id]);
      const stale = await g.days(user, { id: randomUUID(), ifList: null, ...g.week() });
      expect([stale.status, stale.body.code]).toEqual([409, "grocery_list_changed"]);
    });

    it("refuses days that run backwards or past 14 days with grocery_days_invalid, and a bad body with invalid_request", async () => {
      const user = await signUp(suite.client);
      const back = await g.days(user, { id: randomUUID(), ifList: null, from: today(), to: addDays(today(), -1) });
      expect([back.status, back.body.code]).toEqual([400, "grocery_days_invalid"]);
      const long = await g.days(user, { id: randomUUID(), ifList: null, from: today(), to: addDays(today(), 14) });
      expect([long.status, long.body.code]).toEqual([400, "grocery_days_invalid"]);
      const bad = await g.days(user, { id: "x", ifList: null, from: today(), to: today() });
      expect([bad.status, bad.body.code]).toEqual([400, "invalid_request"]);
    });

    it("answers 204 to a tick and the whole list to the other writes", async () => {
      const user = await signUp(suite.client);
      const food = await d.ownFood(user, PER_100G, "Sipuli");
      await g.planned(user, food);
      const id = await g.started(user);
      const list = await g.read(user);
      const line = g.lineIn(list, foodKey(food))!;
      const tick = await g.ticks(user, id, { ticked: true, lines: [{ key: line.key, seen: g.seenOf(list, line) }] });
      expect([tick.status, tick.body]).toEqual([204, {}]);
      const item = await g.item(user, id, {
        id: randomUUID(),
        name: "Talouspaperi",
        amount: "2 rolls",
        aisle: "other",
      });
      expect(item.status).toBe(201);
      expect(g.lineIn(GroceryListSchema.parse(item.body), line.key)!.ticked).toBe(true);
      const bad = await g.ticks(user, id, { ticked: true, lines: [{ key: line.key }] });
      expect([bad.status, bad.body.code]).toEqual([400, "invalid_request"]);
    });

    it("answers 204 to Clear, also when the list is already gone", async () => {
      const user = await signUp(suite.client);
      const id = await g.started(user);
      expect((await g.clear(user, id)).status).toBe(204);
      expect((await g.clear(user, id)).status).toBe(204);
      expect((await g.read(user)).list).toBeNull();
    });

    it("takes a grocery store alone in the settings, and the list's links follow it", async () => {
      const user = await signUp(suite.client);
      const res = await d.api().patch(d.v1("/users/me/settings")).set(user.auth).send({ groceryStore: "none" });
      expect([res.status, res.body.groceryStore]).toEqual([200, "none"]);
      expect((await d.api().get(d.v1("/users/me")).set(user.auth)).body.groceryStore).toBe("none");
      const food = await d.ownFood(user, PER_100G, "Sipuli");
      await g.planned(user, food);
      await g.started(user);
      const list = await g.read(user);
      expect(list).toMatchObject({ store: "none" });
      expect(g.lineIn(list, foodKey(food))).toMatchObject({ storeUrl: null });
      const bad = await d.api().patch(d.v1("/users/me/settings")).set(user.auth).send({ groceryStore: "lidl" });
      expect([bad.status, bad.body.code]).toEqual([400, "invalid_request"]);
    });
  });

  describe("what the list counts", () => {
    it("counts planned recipe entries on its days, and nothing eaten, from a batch, or of any other kind", async () => {
      const user = await signUp(suite.client);
      const onion = await d.ownFood(user, PER_100G, "Sipuli");
      const chili = await g.planned(user, onion, { planned: 2 });
      // Eaten, and the day after the list: neither counts.
      await d.added(user, recipeEntryBody(chili.id, today(), { servings: 2, status: "eaten" }));
      await d.added(user, recipeEntryBody(chili.id, addDays(today(), 7), { servings: 2 }));
      // A food, a saved meal and an estimate, planned on the list's days.
      await d.added(user, d.foodBody(onion, { grams: 500 }, { status: "planned" }));
      await d.added(user, d.mealBody(await d.meal(user, { ...PER_100G, energyKcal: 500 }), 1, { status: "planned" }));
      await d.added(user, d.estimateBody({ ...PER_100G, energyKcal: 500 }, { status: "planned" }));
      // A deleted recipe still planned counts.
      const old = await g.planned(user, onion, { grams: 100, name: "Vanha", servings: 1, planned: 1 });
      expect((await r.remove(user, old.id)).status).toBe(204);
      await g.started(user);
      const list = await g.read(user);
      expect(list.recipes.map((x) => [x.recipe.id, x.planned, x.batches])).toEqual(
        expect.arrayContaining([
          [chili.id, 2, 1],
          [old.id, 1, 1],
        ]),
      );
      expect(list.recipes).toHaveLength(2);
      expect(g.lineIn(list, foodKey(onion))).toMatchObject({ need: { amounts: [{ unit: "g", steps: 4000 }] } });
      expect(g.lineIn(list, "n:salt")).toMatchObject({ name: "Salt", aisle: "pantry" });
    });

    it("takes a planned entry off the list once a logged batch feeds it", async () => {
      const user = await signUp(suite.client);
      const onion = await d.ownFood(user, PER_100G, "Sipuli");
      const chili = await g.planned(user, onion, { planned: 0 });
      const entry = await d.added(user, recipeEntryBody(chili.id, today(), { servings: 2 }));
      await g.started(user);
      expect((await g.read(user)).recipes).toHaveLength(1);
      await cooks.created(user, cookBody(chili.id, today(), asMade(chili.lines), { servings: 4, attach: [entry.id] }));
      const list = await g.read(user);
      expect(list.recipes).toEqual([]);
      expect(g.lineIn(list, foodKey(onion))).toBeUndefined();
    });

    it("puts a Fineli food in its aisle by its class", async () => {
      const user = await signUp(suite.client);
      const { id: food } = await d.fineliFood();
      await suite.client.query("UPDATE foods SET fineli_ig_class = 'VEGONI', fineli_process = 'RAW' WHERE id = $1", [
        food,
      ]);
      await g.planned(user, food);
      await g.started(user);
      expect(g.lineIn(await g.read(user), foodKey(food))).toMatchObject({ aisle: "produce" });
    });
  });

  describe("refusals", () => {
    it("refuses a write to a list the user does not hold, their own old one or another user's, with grocery_list_changed", async () => {
      const [a, b] = [await signUp(suite.client), await signUp(suite.client)];
      const aList = await g.started(a);
      await g.started(b);
      const writes = [
        g.batches(b, aList, { recipeId: randomUUID(), batches: 1, seen: { planned: 1, ...g.week() } }),
        g.ticks(b, aList, { ticked: false, lines: [{ key: "n:salt" }] }),
        g.removals(b, aList, { removed: false, lines: [{ key: "n:salt" }] }),
        g.item(b, aList, { id: randomUUID(), name: "Paperi", amount: null, aisle: "other" }),
        g.line(b, aList, { key: "n:salt", aisle: "frozen" }),
      ];
      for (const res of await Promise.all(writes))
        expect([res.status, res.body.code]).toEqual([409, "grocery_list_changed"]);
      // Clear of another user's list leaves it be.
      expect((await g.clear(b, aList)).status).toBe(204);
      expect((await g.read(a)).list?.id).toBe(aList);
      // Days naming another user's list as the new id.
      const taken = await g.days(b, { id: aList, ifList: null, ...g.week() });
      expect([taken.status, taken.body.code]).toEqual([409, "grocery_list_changed"]);
    });

    it("refuses a batch count for a recipe that is not on the list, or is another user's, with grocery_recipe_not_on_list", async () => {
      const [a, b] = [await signUp(suite.client), await signUp(suite.client)];
      const food = await d.ownFood(a, PER_100G, "Sipuli");
      const aChili = await g.planned(a, food);
      const unplanned = await g.planned(a, food, { planned: 0, name: "Keitto" });
      const id = await g.started(a);
      const bId = await g.started(b);
      const seen = { planned: 4, ...g.week() };
      const none = await g.batches(a, id, { recipeId: unplanned.id, batches: 1, seen });
      expect([none.status, none.body.code]).toEqual([404, "grocery_recipe_not_on_list"]);
      const other = await g.batches(b, bId, { recipeId: aChili.id, batches: 1, seen });
      expect([other.status, other.body.code]).toEqual([404, "grocery_recipe_not_on_list"]);
      const ok = await g.batches(a, id, { recipeId: aChili.id, batches: 3, seen });
      expect(ok.status).toBe(200);
      expect(ok.body.recipes[0]).toMatchObject({ batches: 3, planBatches: 1 });
      const over = await g.batches(a, id, { recipeId: aChili.id, batches: 101, seen });
      expect([over.status, over.body.code]).toEqual([400, "invalid_request"]);
    });

    it("refuses with invalid_request a batch count whose seen breaks what its row can hold, and a key that is not a UUID", async () => {
      const user = await signUp(suite.client);
      const food = await d.ownFood(user, PER_100G, "Sipuli");
      const chili = await g.planned(user, food);
      const id = await g.started(user);
      const week = g.week();
      const bodies = [
        { planned: 4, from: week.to, to: week.from },
        { planned: 4, from: week.from, to: addDays(week.from, 14) },
        { planned: 0.001, ...week },
        { planned: 99999.995, ...week },
      ];
      for (const seen of bodies) {
        const res = await g.batches(user, id, { recipeId: chili.id, batches: 3, seen });
        expect([seen, res.status, res.body.code]).toEqual([seen, 400, "invalid_request"]);
      }
      for (const key of [`h:${"a".repeat(36)}`, `h:${"-".repeat(36)}`]) {
        const tick = await g.ticks(user, id, { ticked: false, lines: [{ key }] });
        expect([key, tick.status, tick.body.code]).toEqual([key, 400, "invalid_request"]);
        const line = await g.line(user, id, { key, amount: "2" });
        expect([key, line.status, line.body.code]).toEqual([key, 400, "invalid_request"]);
      }
      const backwards = await g.ticks(user, id, {
        ticked: true,
        lines: [{ key: "n:salt", seen: { from: week.to, to: week.from, recipes: [] } }],
      });
      expect([backwards.status, backwards.body.code]).toEqual([400, "invalid_request"]);
    });

    it("refuses an item id taken with other fields, or by another user's item, and replays the same add with 200", async () => {
      const [a, b] = [await signUp(suite.client), await signUp(suite.client)];
      const [aList, bList] = [await g.started(a), await g.started(b)];
      const body = { id: randomUUID(), name: "Paperi", amount: null, aisle: "other" };
      expect((await g.item(a, aList, body)).status).toBe(201);
      expect((await g.item(a, aList, body)).status).toBe(200);
      const changed = await g.item(a, aList, { ...body, name: "Kahvi" });
      expect([changed.status, changed.body.code]).toEqual([409, "grocery_item_id_taken"]);
      const theirs = await g.item(b, bList, body);
      expect([theirs.status, theirs.body.code]).toEqual([409, "grocery_item_id_taken"]);
    });

    it("refuses a line the list does not show, an item's name put back, and a name or amount too long", async () => {
      const user = await signUp(suite.client);
      const id = await g.started(user);
      const absent = await g.line(user, id, { key: "n:suola", name: "Merisuola" });
      expect([absent.status, absent.body.code]).toEqual([404, "grocery_line_not_found"]);
      const noItem = await g.line(user, id, { key: `h:${randomUUID()}`, amount: "2" });
      expect([noItem.status, noItem.body.code]).toEqual([404, "grocery_line_not_found"]);
      const item = randomUUID();
      await g.item(user, id, { id: item, name: "Paperi", amount: null, aisle: "other" });
      const nameless = await g.line(user, id, { key: `h:${item}`, name: null });
      expect([nameless.status, nameless.body.code]).toEqual([400, "grocery_name_required"]);
      const long = await g.line(user, id, { key: `h:${item}`, name: "a".repeat(81) });
      expect([long.status, long.body.code]).toEqual([400, "grocery_name_too_long"]);
      const longAmount = await g.line(user, id, { key: `h:${item}`, amount: "a".repeat(41) });
      expect([longAmount.status, longAmount.body.code]).toEqual([400, "grocery_amount_too_long"]);
      const blank = await g.item(user, id, { id: randomUUID(), name: "  ", amount: null, aisle: "other" });
      expect([blank.status, blank.body.code]).toEqual([400, "grocery_name_required"]);
    });

    it("refuses the 101st item with grocery_items_too_many", async () => {
      const user = await signUp(suite.client);
      const id = await g.started(user);
      for (let i = 0; i < 100; i++)
        await g.item(user, id, { id: randomUUID(), name: `Asia ${i}`, amount: null, aisle: "other" });
      const res = await g.item(user, id, { id: randomUUID(), name: "Yksi liikaa", amount: null, aisle: "other" });
      expect([res.status, res.body.code]).toEqual([400, "grocery_items_too_many"]);
    });
  });

  describe("changing a line", () => {
    it("keeps an own name and amount beside the plan's need, and null puts the plan's name back", async () => {
      const user = await signUp(suite.client);
      const food = await d.ownFood(user, PER_100G, "Sipuli");
      await g.planned(user, food);
      const id = await g.started(user);
      const res = await g.line(user, id, { key: foodKey(food), name: "Punasipuli", amount: "2 pcs" });
      expect(res.status).toBe(200);
      expect(g.lineIn(res.body, foodKey(food))).toMatchObject({
        name: "Punasipuli",
        own: { name: "Punasipuli", amount: "2 pcs" },
      });
      const back = await g.line(user, id, { key: foodKey(food), name: null });
      expect(g.lineIn(back.body, foodKey(food))).toMatchObject({
        name: "Sipuli",
        own: { name: null, amount: "2 pcs" },
      });
    });

    it("moves a line to another aisle and leaves it off, and both last across Clear", async () => {
      const user = await signUp(suite.client);
      const food = await d.ownFood(user, PER_100G, "Sipuli");
      await g.planned(user, food);
      const id = await g.started(user);
      await g.line(user, id, { key: foodKey(food), aisle: "frozen" });
      const off = await g.line(user, id, { key: "n:salt", leftOff: true });
      expect(off.body.leftOff.map((l: { key: string }) => l.key)).toEqual(["n:salt"]);
      await g.clear(user, id);
      await g.started(user);
      const list = await g.read(user);
      expect(g.lineIn(list, foodKey(food))).toMatchObject({ aisle: "frozen" });
      expect(list.leftOff.map((l) => l.key)).toEqual(["n:salt"]);
      const back = await g.line(user, list.list!.id, { key: "n:salt", leftOff: false });
      expect(g.lineIn(back.body, "n:salt")).toMatchObject({ aisle: "pantry", ticked: false });
    });
  });
});
