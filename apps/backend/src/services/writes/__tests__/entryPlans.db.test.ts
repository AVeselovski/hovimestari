import { PlanEntriesResultSchema, type PlanEntriesResult } from "@hovimestari/types";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../../__tests__/support/apiUser.js";
import { addDays, daysApi } from "../../../__tests__/support/daysApi.js";
import { counted, recipeBody, recipesApi } from "../../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../../db/__tests__/support/throwawayDb.js";
import { freezeDate } from "../../../mcp/__tests__/harness.js";

// POST /entries/plan on a real Postgres, which calls planEntries and nothing
// else: planned adds in one all-or-nothing write, positions in request order,
// and the ids rule of a copy. The races with a source edit are in
// entryPlanRaces.db.test.ts. The clock is frozen at noon in Helsinki on
// Thursday 3 December 2026.

const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const FRIDAY = addDays(TODAY, 1);
const SATURDAY = addDays(TODAY, 2);

await describeWithDb("entryPlans", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  let user: ApiUser;
  let other: ApiUser;
  const ids = {} as Record<string, string>;

  const plan = (as: ApiUser, entries: object[]) => d.api().post(d.v1("/entries/plan")).set(as.auth).send({ entries });
  async function planned(as: ApiUser, entries: object[], status = 201): Promise<PlanEntriesResult> {
    const res = await plan(as, entries);
    expect({ status: res.status, body: res.status === status ? null : res.body }).toEqual({ status, body: null });
    return PlanEntriesResultSchema.parse(res.body);
  }

  const foodPlan = (date: string, amount: object, id = randomUUID()) => ({
    kind: "food",
    id,
    date,
    foodId: ids.food,
    amount,
  });
  const mealPlan = (date: string, count = 1, id: string = randomUUID()) => ({
    kind: "saved_meal",
    id,
    date,
    savedMealId: ids.meal,
    count,
  });
  const recipePlan = (date: string, servings = 1, id = randomUUID()) => ({
    kind: "recipe",
    id,
    date,
    recipeId: ids.recipe,
    servings,
  });

  beforeAll(async () => {
    freezeDate(NOW);
    user = await signUp(suite.client);
    other = await signUp(suite.client);
    for (const u of [user, other]) {
      await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [u.id]);
    }
    ids.food = await d.ownFood(user, { energyKcal: 120, proteinG: 11, carbsG: 4, fatG: 6 }, "Oma rahka");
    ids.portion = await d.ownPortion(user, ids.food, 250, "tub");
    ids.meal = await d.meal(user, { energyKcal: 640, proteinG: 48, carbsG: 60, fatG: 20 }, "Kanakulho");
    ids.recipe = (await r.created(user, recipeBody([counted(ids.food, { grams: 400 })], { name: "Rahkapuuro" }))).id;
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  describe("a plan", () => {
    it("adds every entry planned, with its basis from its source now, and answers them in request order with their days", async () => {
      const already = await d.added(user, d.foodBody(ids.food, { grams: 100 }, { date: FRIDAY, status: "planned" }));
      // Request order is the reverse of the kind and id order the sources are read in.
      const body = [
        mealPlan(FRIDAY, 1.5),
        recipePlan(FRIDAY, 2),
        foodPlan(SATURDAY, { portionId: ids.portion, count: 2 }),
        foodPlan(FRIDAY, { grams: 50 }),
      ];
      const result = await planned(user, body);

      expect(result.outcome).toBe("created");
      expect(result.entries.map((e) => e.id)).toEqual(body.map((b) => b.id));
      expect(result.entries.every((e) => e.status === "planned")).toBe(true);
      expect(result.entries.map((e) => [e.kind, e.date, e.figures.energyKcal])).toEqual([
        ["saved_meal", FRIDAY, 960],
        ["recipe", FRIDAY, 480], // 400 g of 120 kcal per 100 g over 2 servings, twice
        ["food", SATURDAY, 600],
        ["food", FRIDAY, 60],
      ]);
      expect(result.entries[2].portion).toMatchObject({ id: ids.portion, name: "tub", count: 2 });
      expect(result.days.map((day) => day.date)).toEqual([FRIDAY, SATURDAY]);

      // Positions on a day follow request order, after what the day held.
      const friday = result.days.find((day) => day.date === FRIDAY)!;
      expect(friday.entries.map((e) => e.id)).toEqual([already.id, body[0].id, body[1].id, body[3].id]);
      expect(friday.withPlan.figures.energyKcal).toBe(120 + 960 + 480 + 60);
    });

    it("plans on today, and plans today's entries as planned too", async () => {
      const result = await planned(user, [mealPlan(TODAY)]);
      expect(result.entries.map((e) => [e.date, e.status])).toEqual([[TODAY, "planned"]]);
    });

    it("adds nothing when one source is gone, and answers that source's refusal", async () => {
      const before = await d.entryCount(user.id);
      const gone = { ...mealPlan(FRIDAY), savedMealId: randomUUID() };
      const res = await plan(user, [recipePlan(FRIDAY), foodPlan(FRIDAY, { grams: 100 }), gone]);
      expect([res.status, res.body.code]).toEqual([404, "saved_meal_not_found"]);
      expect(await d.entryCount(user.id)).toBe(before);

      const otherPortion = await d.ownPortion(
        other,
        await d.ownFood(other, { energyKcal: 1, proteinG: 1, carbsG: 0, fatG: 0 }),
        10,
      );
      const badPortion = foodPlan(FRIDAY, { portionId: otherPortion, count: 1 });
      const refused = await plan(user, [recipePlan(FRIDAY), badPortion]);
      expect([refused.status, refused.body.code]).toEqual([404, "portion_not_found"]);
      // Another user's recipe is not one this user can plan.
      const theirs = { ...recipePlan(FRIDAY), recipeId: ids.recipe };
      const notTheirs = await plan(other, [theirs]);
      expect([notTheirs.status, notTheirs.body.code]).toEqual([404, "recipe_not_found"]);
      expect(await d.entryCount(user.id)).toBe(before);
      expect(await d.entryCount(other.id)).toBe(0);
    });

    it("refuses a body with an id twice, more than 100 entries, an estimate, a cook or none", async () => {
      const id = randomUUID();
      const bodies = [
        [mealPlan(FRIDAY, 1, id), mealPlan(SATURDAY, 1, id.toUpperCase())],
        Array.from({ length: 101 }, () => mealPlan(FRIDAY)),
        [
          {
            kind: "estimate",
            id: randomUUID(),
            date: FRIDAY,
            name: "x",
            figures: { energyKcal: 1, proteinG: 1, carbsG: 1, fatG: 1 },
          },
        ],
        [{ ...recipePlan(FRIDAY), cookId: randomUUID() }],
        [{ ...mealPlan(FRIDAY), status: "eaten" }],
        [],
      ];
      for (const body of bodies) {
        const res = await plan(user, body);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
    });
  });

  describe("a repeat", () => {
    it("answers replayed with the entries the first plan added, and adds nothing", async () => {
      const body = [recipePlan(SATURDAY), mealPlan(SATURDAY)];
      const first = await planned(user, body);
      const count = await d.entryCount(user.id);
      const again = await planned(user, body, 200);
      expect(again.outcome).toBe("replayed");
      expect(again.entries).toEqual(first.entries);
      expect(again.days.map((day) => day.date)).toEqual([SATURDAY]);
      expect(await d.entryCount(user.id)).toBe(count);
    });

    it("keeps an entry the person removed removed, and adds the rest only once", async () => {
      const body = [recipePlan(SATURDAY), mealPlan(SATURDAY)];
      await planned(user, body);
      const undone = await d
        .api()
        .post(d.v1("/entries/remove"))
        .set(user.auth)
        .send({ entryIds: [body[0].id] });
      expect(undone.status).toBe(200);

      const again = await planned(user, body, 200);
      expect(again.outcome).toBe("replayed");
      expect(again.entries.map((e) => e.id)).toEqual([body[1].id]);
      const shouted = await planned(
        user,
        body.map((b) => ({ ...b, id: b.id.toUpperCase() })),
        200,
      );
      expect(shouted.entries.map((e) => e.id)).toEqual([body[1].id]);
      const kept = await suite.client.query("SELECT count(*)::int AS n FROM entries WHERE id = $1", [body[0].id]);
      expect(kept.rows[0].n).toBe(0);
    });

    it("creates new ids sent in upper case, readable under their lower case", async () => {
      const body = [mealPlan(SATURDAY), recipePlan(SATURDAY)];
      const made = await planned(
        user,
        body.map((b) => ({ ...b, id: b.id.toUpperCase() })),
      );
      expect(made.outcome).toBe("created");
      expect(made.entries.map((e) => e.id)).toEqual(body.map((b) => b.id));
      const stored = await suite.client.query("SELECT count(*)::int AS n FROM entries WHERE id = ANY($1::uuid[])", [
        body.map((b) => b.id),
      ]);
      expect(stored.rows[0].n).toBe(2);
    });

    it("adds the new entries of a plan that repeats some ids and brings new ones", async () => {
      const first = [mealPlan(SATURDAY)];
      await planned(user, first);
      const more = await planned(user, [...first, recipePlan(SATURDAY)]);
      expect(more.outcome).toBe("created");
      expect(more.entries).toHaveLength(2);
    });

    it("refuses another user's id with 409 entry_id_taken, and adds nothing", async () => {
      const theirs = randomUUID();
      const otherMeal = await d.meal(other, { energyKcal: 1, proteinG: 1, carbsG: 0, fatG: 0 });
      await planned(other, [{ kind: "saved_meal", id: theirs, date: FRIDAY, savedMealId: otherMeal, count: 1 }]);
      const before = await d.entryCount(user.id);
      const res = await plan(user, [mealPlan(FRIDAY), mealPlan(FRIDAY, 1, theirs)]);
      expect([res.status, res.body.code]).toEqual([409, "entry_id_taken"]);
      expect(await d.entryCount(user.id)).toBe(before);
    });
  });
});
