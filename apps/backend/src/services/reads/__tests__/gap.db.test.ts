import { SuggestionListSchema, type Suggestion, type SuggestionList } from "@hovimestari/types";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { signUp, type ApiUser } from "../../../__tests__/support/apiUser.js";
import { asMade, cookBody, cooksApi } from "../../../__tests__/support/cooksApi.js";
import { addDays, daysApi } from "../../../__tests__/support/daysApi.js";
import { counted, recipeBody, recipeEntryBody, recipesApi } from "../../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../../db/__tests__/support/throwawayDb.js";
import { freezeDate } from "../../../mcp/__tests__/harness.js";

// The gap's ranked list on a real Postgres, through GET /days/:date/suggestions,
// which calls getSuggestions and nothing else. Which of the person's items are
// candidates, at which amount, and which dates count as their uses. The rule
// itself is pinned in packages/types (gap.test.ts). The clock is frozen at
// noon in Helsinki on Thursday 3 December 2026.

const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const TARGETS_FROM = "2026-09-01";

type Named = { kind: string; id: string; nearestUse: string | null };

/** Each suggestion as its kind, its item's id and its nearest use. */
const named = (s: Suggestion): Named => {
  const id = s.kind === "recipe" ? s.recipe.id : s.kind === "saved_meal" ? s.meal.id : s.food.id;
  return { kind: s.kind, id, nearestUse: s.nearestUse };
};

await describeWithDb("gap suggestions", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const c = cooksApi(d);
  let user: ApiUser;
  let other: ApiUser;
  const ids = {} as Record<string, string>;
  let portionId: string;

  async function suggestions(as: ApiUser, date: string, query: Record<string, string> = {}): Promise<SuggestionList> {
    const res = await d
      .api()
      .get(d.v1(`/days/${date}/suggestions`))
      .query(query)
      .set(as.auth);
    expect(res.status).toBe(200);
    return SuggestionListSchema.parse(res.body);
  }
  const listed = async (date = TODAY) =>
    (await suggestions(user, date, { includeOver: "true", limit: "50" })).suggestions.map(named);
  const byId = async (id: string) => (await listed()).find((s) => s.id === id);

  beforeAll(async () => {
    freezeDate(NOW);
    user = await signUp(suite.client);
    other = await signUp(suite.client);
    for (const u of [user, other]) {
      await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [u.id]);
      await d.targets(u, TARGETS_FROM, [1900, 2200], [150, 200]);
    }

    // A Fineli food eaten as 2 of its 200 g portion, 10 days ago. The portion weighs 150 g now.
    const fineli = await d.fineliFood();
    ids.fineli = fineli.id;
    portionId = fineli.portionId;
    await d.added(user, d.foodBody(fineli.id, { portionId, count: 2 }, { date: addDays(TODAY, -10) }));
    await suite.client.query("UPDATE food_portions SET grams = 150 WHERE id = $1", [portionId]);
    // The other user eats the same food today. That is no use of the person's.
    await d.added(other, d.foodBody(fineli.id, { grams: 100 }, { date: TODAY }));
    // A favourite own food eaten by grams, and one only ever planned, which is never eaten.
    ids.own = await d.ownFood(user, { energyKcal: 120, proteinG: 11, carbsG: 4, fatG: 6 }, "Oma rahka");
    await d.added(user, d.foodBody(ids.own, { grams: 250 }, { date: addDays(TODAY, -2) }));
    ids.planned = await d.ownFood(user, { energyKcal: 300, proteinG: 20, carbsG: 4, fatG: 6 }, "Suunniteltu");
    await d.added(user, d.foodBody(ids.planned, { grams: 100 }, { date: TODAY, status: "planned" }));
    ids.never = await d.ownFood(user, { energyKcal: 200, proteinG: 25, carbsG: 4, fatG: 6 }, "Ei syöty");
    // A food eaten but not a favourite is no candidate.
    ids.plain = await d.ownFood(user, { energyKcal: 150, proteinG: 15, carbsG: 4, fatG: 6 }, "Tavallinen");
    await d.added(user, d.foodBody(ids.plain, { grams: 100 }, { date: addDays(TODAY, -1) }));
    for (const id of [ids.fineli, ids.own, ids.planned, ids.never]) {
      expect(
        (
          await d
            .api()
            .put(d.v1(`/foods/${id}/favourite`))
            .set(user.auth)
        ).status,
      ).toBe(204);
    }

    // Saved meals: one eaten 57 days ago, one 56 days ahead, one archived, one deleted.
    const lunch = { energyKcal: 640, proteinG: 48, carbsG: 60, fatG: 20 };
    ids.meal = await d.meal(user, lunch, "Kanakulho");
    await d.added(user, d.mealBody(ids.meal, 1.5, { date: addDays(TODAY, -57) }));
    await d.added(user, d.mealBody(ids.meal, 1, { date: addDays(TODAY, 58), status: "planned" }));
    ids.ahead = await d.meal(user, lunch, "Lohikeitto");
    await d.added(user, d.mealBody(ids.ahead, 1, { date: addDays(TODAY, 56), status: "planned" }));
    ids.archivedMeal = await d.meal(user, lunch, "Vanha");
    expect(
      (
        await d
          .api()
          .put(d.v1(`/saved-meals/${ids.archivedMeal}/archived`))
          .set(user.auth)
      ).status,
    ).toBe(204);
    ids.deletedMeal = await d.meal(user, lunch, "Poistettu");
    expect(
      (
        await d
          .api()
          .delete(d.v1(`/saved-meals/${ids.deletedMeal}`))
          .set(user.auth)
      ).status,
    ).toBe(204);

    // Recipes: one eaten 3 days ago, one whose batch is planned for tomorrow, one archived, one deleted.
    const lines = () => [counted(ids.own, { grams: 400 })];
    ids.recipe = (await r.created(user, recipeBody(lines(), { name: "Rahkapuuro" }))).id;
    await d.added(user, recipeEntryBody(ids.recipe, addDays(TODAY, -3), { servings: 1.5, status: "eaten" }));
    const batchLines = [counted(ids.own, { grams: 300 })];
    ids.batched = (await r.created(user, recipeBody(batchLines, { name: "Erä" }))).id;
    await c.created(
      user,
      cookBody(ids.batched, TODAY, asMade(batchLines), { add: [{ date: addDays(TODAY, 1), status: "planned" }] }),
    );
    ids.archivedRecipe = (await r.created(user, recipeBody(lines(), { name: "Arkistoitu" }))).id;
    expect((await r.flag(user, ids.archivedRecipe, "archived", true)).status).toBe(204);
    ids.deletedRecipe = (await r.created(user, recipeBody(lines(), { name: "Poistettu resepti" }))).id;
    expect((await r.remove(user, ids.deletedRecipe)).status).toBe(204);
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  describe("the candidates", () => {
    it("are the active recipes and meals and the favourites eaten, never another user's, archived or deleted", async () => {
      const found = (await listed()).map((s) => s.id).sort();
      expect(found).toEqual([ids.fineli, ids.own, ids.meal, ids.ahead, ids.recipe, ids.batched].sort());
      // The other user has no library: their own list is empty though they ate the food.
      expect((await suggestions(other, TODAY, { includeOver: "true" })).suggestions).toEqual([]);
    });

    it("weighs a favourite's last portion count at the portion's grams now", async () => {
      const list = await suggestions(user, TODAY, { includeOver: "true" });
      const fineli = list.suggestions.find((s) => s.kind === "food" && s.food.id === ids.fineli);
      expect(fineli).toMatchObject({
        amount: { grams: 300, portion: { id: portionId, unit: "PORTM", name: null, count: 2 } },
        add: { kind: "food", foodId: ids.fineli, amount: { portionId, count: 2 } },
        // 59.31 kcal and 10.5 g per 100 g at 300 g, rounded once.
        figures: { energyKcal: 178, proteinG: 31.5 },
      });
      const own = list.suggestions.find((s) => s.kind === "food" && s.food.id === ids.own);
      expect(own).toMatchObject({ amount: { grams: 250, portion: null }, add: { amount: { grams: 250 } } });
    });

    it("gives a meal and a recipe their last eaten count", async () => {
      const list = (await suggestions(user, TODAY, { includeOver: "true" })).suggestions;
      expect(list.find((s) => s.kind === "saved_meal" && s.meal.id === ids.meal)?.add).toEqual({
        kind: "saved_meal",
        savedMealId: ids.meal,
        count: 1.5,
      });
      expect(list.find((s) => s.kind === "recipe" && s.recipe.id === ids.recipe)?.add).toEqual({
        kind: "recipe",
        recipeId: ids.recipe,
        servings: 1.5,
      });
      // Never eaten, only planned from a batch: one serving.
      expect(list.find((s) => s.kind === "recipe" && s.recipe.id === ids.batched)?.add).toMatchObject({ servings: 1 });
    });
  });

  describe("the uses", () => {
    it("count the person's own entries within 56 days either side, a batch's as its recipe's", async () => {
      expect(await byId(ids.fineli)).toMatchObject({ nearestUse: addDays(TODAY, -10) });
      expect(await byId(ids.own)).toMatchObject({ nearestUse: addDays(TODAY, -2) });
      expect(await byId(ids.recipe)).toMatchObject({ nearestUse: addDays(TODAY, -3) });
      expect(await byId(ids.batched)).toMatchObject({ nearestUse: addDays(TODAY, 1) });
      expect(await byId(ids.ahead)).toMatchObject({ nearestUse: addDays(TODAY, 56) });
      expect(await byId(ids.meal)).toMatchObject({ nearestUse: null });
    });

    it("are read around the day asked for, not around today", async () => {
      // From 4 days ahead, the meal 57 days back is 61 days away and its plan 58 days ahead is 54.
      // From today that plan is 58 days away, so only a read around the day asked for finds it.
      const later = addDays(TODAY, 4);
      const list = await listed(later);
      expect(list.find((s) => s.id === ids.ahead)?.nearestUse).toBe(addDays(TODAY, 56));
      expect(list.find((s) => s.id === ids.meal)?.nearestUse).toBe(addDays(TODAY, 58));
      expect((await byId(ids.meal))?.nearestUse).toBeNull();
      expect(list.find((s) => s.id === ids.batched)?.nearestUse).toBe(addDays(TODAY, 1));
    });
  });

  describe("the route", () => {
    it("answers today's gap as the day answers it, for a date and for today", async () => {
      const day = (await d.day(user, TODAY)).body;
      const list = await suggestions(user, TODAY);
      expect(list.date).toBe(TODAY);
      expect(list.gap).toEqual(day.gap);
      expect(list.gap).toMatchObject({ closed: false });
      expect(await suggestions(user, "today")).toEqual(list);
    });

    it("answers no gap, no suggestions and no count on a past day and on a day without targets", async () => {
      const empty = { gap: null, suggestions: [], overCount: 0, leftOut: { kinds: [], sources: [] }, leftOutCount: 0 };
      expect(await suggestions(user, addDays(TODAY, -1), { includeOver: "true" })).toEqual({
        date: addDays(TODAY, -1),
        ...empty,
      });
      const fresh = await signUp(suite.client);
      await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [fresh.id]);
      const meal = await d.meal(fresh, { energyKcal: 500, proteinG: 30, carbsG: 50, fatG: 15 });
      await d.added(fresh, d.mealBody(meal, 1, { date: TODAY }));
      expect(await suggestions(fresh, TODAY, { includeOver: "true" })).toEqual({ date: TODAY, ...empty });
      await d.targets(fresh, addDays(TODAY, 1), [1900, 2200], [150, 200]);
      expect((await suggestions(fresh, TODAY)).gap).toBeNull();
      expect((await suggestions(fresh, addDays(TODAY, 1))).suggestions).toHaveLength(1);
    });

    it("caps the list at limit, and counts the items past the bound either way", async () => {
      // 2000 kcal planned leaves 200 kcal of room: the Fineli food at 178 kcal and a serving
      // of the batched recipe at 180 fit. The own food (300), the other recipe (360) and the
      // two meals (960 and 640) go past.
      const day = addDays(TODAY, 2);
      await d.added(
        user,
        d.estimateBody({ energyKcal: 2000, proteinG: 90, carbsG: 200, fatG: 80 }, { date: day, status: "planned" }),
      );
      const fitting = await suggestions(user, day);
      const all = await suggestions(user, day, { includeOver: "true" });
      expect(fitting.suggestions.map((s) => named(s).id).sort()).toEqual([ids.fineli, ids.batched].sort());
      expect([fitting.overCount, all.overCount]).toEqual([4, 4]);
      expect(all.suggestions.slice(0, 2)).toEqual(fitting.suggestions);
      expect(all.suggestions.slice(2).map((s) => s.fits)).toEqual([false, false, false, false]);
      expect(all.gap?.includesEstimate).toBe(true);
      expect((await suggestions(user, TODAY, { limit: "2" })).suggestions).toHaveLength(2);
    });

    it("refuses a date that is not one, and a query it cannot read", async () => {
      const get = (date: string, query: Record<string, string> = {}) =>
        d
          .api()
          .get(d.v1(`/days/${date}/suggestions`))
          .query(query)
          .set(user.auth);
      expect((await get("2026-02-30")).body.code).toBe("invalid_date");
      const queries: Record<string, string>[] = [
        { includeOver: "yes" },
        { limit: "0" },
        { limit: "51" },
        { limit: "2.5" },
        { limit: "x" },
      ];
      for (const query of queries) {
        const res = await get(TODAY, query);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
      expect((await d.api().get(d.v1(`/days/${TODAY}/suggestions`))).status).toBe(401);
    });
  });
});
