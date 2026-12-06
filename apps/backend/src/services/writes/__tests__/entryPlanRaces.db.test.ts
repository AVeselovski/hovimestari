import { PlanEntriesBodySchema, RecipeEditBodySchema } from "@hovimestari/types";
import { describe, expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../../__tests__/support/apiUser.js";
import { daysApi } from "../../../__tests__/support/daysApi.js";
import { serviceHolder } from "../../../__tests__/support/holder.js";
import { counted, editOf, recipeBody, recipesApi } from "../../../__tests__/support/recipesApi.js";
import { sessionApi } from "../../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../../db/__tests__/support/throwawayDb.js";
import { planEntries } from "../entries.js";
import { updateRecipe } from "../recipes.js";

// A plan racing an edit of a source it plans, on two connections. One side
// holds its transaction open through a real service call, the other goes
// through the API, and pg_locks shows the API request waiting before the
// holder commits, so no test depends on a sleep. Neither side may deadlock,
// and the planned entry must end with the source's values after both:
//
// - a plan in flight holds its recipe and the recipe's own foods FOR SHARE,
//   so an edit of either waits, and the edit's rewrite then sees the entry.
//   The food's edit pins the plan's read: an entry's key holds its recipe
//   anyway, but nothing else holds a food on the recipe;
// - an edit in flight holds its recipe FOR UPDATE, so a plan waits, and then
//   reads the recipe as the edit left it.
//
// The waits need the real clock, so the plans are dated in 2099, after any
// today the suite can run on, where an edit rewrites planned entries.

const DATE = "2099-06-01";
const NOW = new Date("2026-12-03T10:00:00.000Z");
const per100g = (energyKcal: number) => ({ energyKcal, proteinG: 10, carbsG: 0, fatG: 0 });

await describeWithDb("entryPlanRaces", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const sessions = sessionApi(suite);

  /** A user with an own food of 100 kcal per 100 g and a recipe of 400 g of it serving 2: 200 kcal a serving. */
  async function kitchen(): Promise<{
    user: ApiUser;
    food: string;
    recipe: string;
    body: ReturnType<typeof recipeBody>;
  }> {
    const user = await signUp(suite.client);
    const food = await d.ownFood(user, per100g(100));
    const body = recipeBody([counted(food, { grams: 400 })], { name: "Puuro" });
    const recipe = (await r.created(user, body)).id as string;
    return { user, food, recipe, body };
  }
  const recipePlan = (recipeId: string) => ({ kind: "recipe", id: randomUUID(), date: DATE, recipeId, servings: 1 });
  const basisOf = async (id: string) =>
    Number(
      (await suite.client.query("SELECT basis_energy_kcal FROM entries WHERE id = $1", [id])).rows[0].basis_energy_kcal,
    );
  /** The recipe body with its one line at `grams`. */
  const withGrams = (body: ReturnType<typeof recipeBody>, grams: number) =>
    editOf({ ...body, lines: body.lines.map((line) => ({ ...line, amount: { grams } })) });

  describe("an edit of the recipe while a plan is in flight", () => {
    it("waits for the plan, and its rewrite gives the planned entry the new serving", async () => {
      const { user, recipe, body } = await kitchen();
      const plans = [recipePlan(recipe)];
      const planning = await serviceHolder(await d.contextAt(user.id, NOW), (ctx) =>
        planEntries(ctx, PlanEntriesBodySchema.parse({ entries: plans })),
      );

      const editing = r.put(user, recipe, withGrams(body, 600)).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await planning.commit();
      const res = await editing;

      expect(planning.value.outcome).toBe("created");
      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await basisOf(plans[0].id)).toBe(300);
    });
  });

  describe("an edit of a food on the recipe while a plan is in flight", () => {
    it("waits for the plan, which holds the recipe's own foods, and rewrites the recipe's planned entry", async () => {
      // Only the recipe is planned, so no entry's key holds the food: only the plan's read of the recipe's lines does.
      const { user, food, recipe } = await kitchen();
      const plans = [recipePlan(recipe)];
      const planning = await serviceHolder(await d.contextAt(user.id, NOW), (ctx) =>
        planEntries(ctx, PlanEntriesBodySchema.parse({ entries: plans })),
      );

      const editing = d
        .api()
        .put(d.v1(`/foods/${food}`))
        .set(user.auth)
        .send({ name: "Oma ruoka", per100g: per100g(150), barcode: null })
        .then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await planning.commit();
      const res = await editing;

      expect(waited).toBe(1);
      expect(res.status).toBe(200);
      expect(await basisOf(plans[0].id)).toBe(300);
    });
  });

  describe("a plan while an edit of its recipe is in flight", () => {
    it("waits for the edit, then plans the recipe as the edit left it", async () => {
      const { user, recipe, body } = await kitchen();
      const editing = await serviceHolder(await d.contextAt(user.id, NOW), (ctx) =>
        updateRecipe(ctx, recipe, RecipeEditBodySchema.parse(withGrams(body, 800))),
      );

      const plans = [recipePlan(recipe)];
      const planning = d
        .api()
        .post(d.v1("/entries/plan"))
        .set(user.auth)
        .send({ entries: plans })
        .then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      await editing.commit();
      const res = await planning;

      expect(waited).toBe(1);
      expect(res.status).toBe(201);
      expect(res.body.entries[0].figures.energyKcal).toBe(400);
      expect(await basisOf(plans[0].id)).toBe(400);
    });
  });
});
