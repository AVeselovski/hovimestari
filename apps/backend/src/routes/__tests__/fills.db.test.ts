import {
  FillAlternativesSchema,
  FillProposalSchema,
  type FillAlternatives,
  type FillProposal,
  type GapItem,
  type Suggestion,
} from "@hovimestari/types";
import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { addDays, daysApi } from "../../__tests__/support/daysApi.js";
import { counted, recipeBody, recipeEntryBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { freezeDate } from "../../mcp/__tests__/harness.js";

// POST /fills/propose and POST /fills/alternatives on a real Postgres. Each
// calls one read service: proposeFillFor and fillAlternatives. What they read
// (the days, the person's library and its uses) and what they refuse. The
// rule's own steps and invariants are pinned in packages/types
// (gapFill.test.ts). The clock is frozen at noon in Helsinki on Thursday
// 3 December 2026.

const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const FRIDAY = addDays(TODAY, 1);
const SATURDAY = addDays(TODAY, 2);

const idOf = (item: GapItem | Suggestion): string =>
  item.kind === "recipe" ? item.recipe.id : item.kind === "saved_meal" ? item.meal.id : item.food.id;

await describeWithDb("fills", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  let user: ApiUser;
  let late: ApiUser;
  const ids = {} as Record<string, string>;

  const propose = (as: ApiUser, body: object) => d.api().post(d.v1("/fills/propose")).set(as.auth).send(body);
  const alternatives = (as: ApiUser, body: object) => d.api().post(d.v1("/fills/alternatives")).set(as.auth).send(body);
  async function proposal(as: ApiUser, body: object): Promise<FillProposal> {
    const res = await propose(as, body);
    expect([res.status, res.body.code]).toEqual([200, undefined]);
    return FillProposalSchema.parse(res.body);
  }
  async function alternativesOf(as: ApiUser, body: object): Promise<FillAlternatives> {
    const res = await alternatives(as, body);
    expect([res.status, res.body.code]).toEqual([200, undefined]);
    return FillAlternativesSchema.parse(res.body);
  }

  beforeAll(async () => {
    freezeDate(NOW);
    user = await signUp(suite.client);
    late = await signUp(suite.client);
    for (const u of [user, late]) {
      await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [u.id]);
    }
    await d.targets(user, "2026-09-01", [1900, 2200], [150, 200]);
    // This person's targets start on Saturday: today and Friday have none.
    await d.targets(late, SATURDAY, [1900, 2200], [150, 200]);

    for (const u of [user, late]) {
      const meals = [
        await d.meal(u, { energyKcal: 640, proteinG: 48, carbsG: 60, fatG: 20 }, "Kanakulho"),
        await d.meal(u, { energyKcal: 520, proteinG: 32, carbsG: 40, fatG: 25 }, "Lohikeitto"),
        await d.meal(u, { energyKcal: 430, proteinG: 45, carbsG: 20, fatG: 18 }, "Proteiinisalaatti"),
      ];
      if (u === user) [ids.bowl, ids.soup, ids.salad] = meals;
    }
    const food = await d.ownFood(user, { energyKcal: 110, proteinG: 23, carbsG: 0, fatG: 2 }, "Broileri");
    ids.curry = (
      await r.created(user, recipeBody([counted(food, { grams: 1200 })], { name: "Curry", servings: 4 }))
    ).id;
    // Breakfast and lunch already planned on Friday: 1030 kcal and 72 g.
    await d.added(
      user,
      d.estimateBody({ energyKcal: 1030, proteinG: 72, carbsG: 0, fatG: 0 }, { date: FRIDAY, status: "planned" }),
    );
    // The curry was eaten yesterday, so it is the most recently used.
    await d.added(user, recipeEntryBody(ids.curry, addDays(TODAY, -1), { status: "eaten" }));
  });

  afterAll(() => {
    jest.useRealTimers();
  });

  describe("POST /fills/propose", () => {
    it("answers each chosen day in date order, from the day's planned reading, and writes nothing", async () => {
      const before = await d.entryCount(user.id);
      const { days, repeats } = await proposal(user, { dates: [FRIDAY, TODAY] });
      expect(days.map((day) => day.date)).toEqual([TODAY, FRIDAY]);
      const friday = days[1];
      expect(friday.before.figures).toMatchObject({ energyKcal: 1030, proteinG: 72 });
      expect(friday.before.includesEstimate).toBe(true);
      expect(friday.gap).toMatchObject({ proteinToFloorG: 78, energyToLowerKcal: 870 });
      expect(friday.items.length).toBeGreaterThan(0);
      expect(friday.after.figures.energyKcal).toBeLessThanOrEqual(2200);
      expect(Array.isArray(repeats)).toBe(true);
      expect(await d.entryCount(user.id)).toBe(before);
    });

    it("answers repeatedItems with every saved meal, food or recipe on two days or more, and repeats with its recipes", async () => {
      const dates = [SATURDAY, addDays(TODAY, 3), addDays(TODAY, 4)];
      const res = await propose(user, { dates });
      expect(res.status).toBe(200);
      // The body as sent, not through the schema, whose default would fill a missing field.
      const body = res.body as FillProposal;
      const seen = new Map<string, { kind: string; id: string; dates: string[] }>();
      for (const day of body.days) {
        for (const item of day.items) {
          const key = `${item.kind}:${idOf(item)}`;
          const known = seen.get(key) ?? { kind: item.kind, id: idOf(item), dates: [] };
          seen.set(key, { ...known, dates: [...known.dates, day.date] });
        }
      }
      const expected = [...seen.values()].filter((r) => r.dates.length > 1);
      expect(expected.some((r) => r.kind === "saved_meal")).toBe(true);
      expect(body.repeatedItems.map(({ kind, id, dates }) => ({ kind, id, dates }))).toEqual(
        expect.arrayContaining(expected),
      );
      expect(body.repeatedItems).toHaveLength(expected.length);
      expect(body.repeatedItems.find((r) => r.id === ids.bowl)?.name).toBe("Kanakulho");
      expect(body.repeats).toEqual(
        body.repeatedItems
          .filter((r) => r.kind === "recipe")
          .map((r) => ({ recipeId: r.id, name: r.name, dates: r.dates })),
      );
    });

    it("counts the person's own uses: the curry eaten yesterday comes after the meals never eaten within its band", async () => {
      const { days } = await proposal(user, { dates: [FRIDAY] });
      // Each meal and a curry serving (330 kcal, 69 g) cover protein in different bands, so the first pick is by band.
      // Ranked on Friday's reading, the curry covers 69 of 78 g: band 3, above every meal, whatever its recency.
      expect(days[0].items.map(idOf)[0]).toBe(ids.curry);
      // On today, empty, the curry covers 69 of 150 g (band 1) like the bowl (48 g) and the salad (45 g): the
      // meals never used come first, then the higher calorie band.
      const today = (await proposal(user, { dates: [TODAY] })).days[0];
      expect(today.items.map(idOf)[0]).toBe(ids.bowl);
    });

    it("counts what was shown before as used, so a different proposal starts elsewhere", async () => {
      const shownBefore = [{ kind: "saved_meal", id: ids.bowl, date: TODAY }];
      const today = (await proposal(user, { dates: [TODAY], shownBefore })).days[0];
      expect(today.items.map(idOf)[0]).not.toBe(ids.bowl);
    });

    it("gives no items to a day without targets", async () => {
      const { days } = await proposal(late, { dates: [TODAY, SATURDAY] });
      expect(days.map((day) => [day.date, day.targets === null, day.gap, day.items.length > 0])).toEqual([
        [TODAY, true, null, false],
        [SATURDAY, false, expect.objectContaining({ closed: false }), true],
      ]);
    });

    it("refuses a past date with fill_date_past, and a malformed body with invalid_request", async () => {
      const past = await propose(user, { dates: [addDays(TODAY, -1), TODAY] });
      expect([past.status, past.body.code]).toEqual([400, "fill_date_past"]);
      for (const body of [{}, { dates: [] }, { dates: [TODAY, TODAY] }, { dates: [TODAY, addDays(TODAY, 42)] }]) {
        const res = await propose(user, body);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
    });
  });

  describe("POST /fills/alternatives", () => {
    it("ranks the library against the day with the rest of its proposal added, leaving out the day's proposal", async () => {
      const { days } = await proposal(user, { dates: [TODAY, FRIDAY] });
      const proposed = days.flatMap((day) => day.items.map((item) => ({ date: day.date, add: item.add })));
      const friday = days[1];
      const replaced = friday.items[0];
      const { alternatives: list } = await alternativesOf(user, {
        date: FRIDAY,
        proposal: proposed,
        replace: { kind: replaced.kind, id: idOf(replaced) },
      });
      expect(list.length).toBeLessThanOrEqual(5);
      const onFriday = new Set(friday.items.map(idOf));
      for (const alt of list) {
        expect(onFriday.has(idOf(alt))).toBe(false);
        expect(alt.fits).toBe(true);
        // after is Friday's reading with the kept items and the alternative added.
        const kept = friday.items.slice(1).reduce((sum, item) => sum + item.figures.energyKcal, 0);
        expect(alt.after.figures.energyKcal).toBe(1030 + kept + alt.figures.energyKcal);
      }
    });

    it("leaves out every item of the day's proposal, and counts the whole proposal as used on its dates", async () => {
      const meal = (savedMealId: string) => ({ kind: "saved_meal", savedMealId, count: 1 });
      const { alternatives: list } = await alternativesOf(user, {
        date: SATURDAY,
        proposal: [
          { date: SATURDAY, add: meal(ids.bowl) },
          { date: SATURDAY, add: meal(ids.salad) },
          { date: FRIDAY, add: meal(ids.soup) },
        ],
        replace: { kind: "saved_meal", id: ids.bowl },
      });
      // Saturday is empty: with the salad kept, 105 g to the floor. The curry covers 69 g (band 2), the soup 32 g
      // (band 1). The bowl and the salad are the day's own proposal and are not listed.
      expect(list.map((alt) => [idOf(alt), alt.nearestUse])).toEqual([
        [ids.curry, addDays(TODAY, -1)],
        [ids.soup, FRIDAY],
      ]);
      expect(list[0].after.figures).toMatchObject({ energyKcal: 430 + 330, proteinG: 45 + 69 });
    });

    it("answers fill_item_not_found when an item the day keeps is no longer in the library", async () => {
      const archived = (
        await r.created(
          user,
          recipeBody(
            [counted(await d.ownFood(user, { energyKcal: 100, proteinG: 10, carbsG: 0, fatG: 0 }), { grams: 100 })],
            { name: "Vanha", servings: 1 },
          ),
        )
      ).id as string;
      expect((await r.flag(user, archived, "archived", true)).status).toBe(204);
      const res = await alternatives(user, {
        date: FRIDAY,
        proposal: [
          { date: FRIDAY, add: { kind: "saved_meal", savedMealId: ids.bowl, count: 1 } },
          { date: FRIDAY, add: { kind: "recipe", recipeId: archived, servings: 1 } },
        ],
        replace: { kind: "saved_meal", id: ids.bowl },
      });
      expect([res.status, res.body.code]).toEqual([404, "fill_item_not_found"]);

      // Replacing the gone item itself needs nothing of it.
      const swap = await alternatives(user, {
        date: FRIDAY,
        proposal: [{ date: FRIDAY, add: { kind: "recipe", recipeId: archived, servings: 1 } }],
        replace: { kind: "recipe", id: archived },
      });
      expect(swap.status).toBe(200);
    });

    it("refuses a past date, and an item to replace that is not in the proposal on that date", async () => {
      const add = { kind: "saved_meal", savedMealId: ids.bowl, count: 1 };
      const past = await alternatives(user, {
        date: addDays(TODAY, -1),
        proposal: [{ date: addDays(TODAY, -1), add }],
        replace: { kind: "saved_meal", id: ids.bowl },
      });
      expect([past.status, past.body.code]).toEqual([400, "fill_date_past"]);
      const elsewhere = await alternatives(user, {
        date: FRIDAY,
        proposal: [{ date: TODAY, add }],
        replace: { kind: "saved_meal", id: ids.bowl },
      });
      expect([elsewhere.status, elsewhere.body.code]).toEqual([400, "invalid_request"]);
    });

    it("answers no alternatives on a day without targets, and refuses nothing it keeps", async () => {
      const meal = await d.meal(late, { energyKcal: 100, proteinG: 10, carbsG: 0, fatG: 0 });
      const { alternatives: list } = await alternativesOf(late, {
        date: TODAY,
        proposal: [
          { date: TODAY, add: { kind: "saved_meal", savedMealId: meal, count: 1 } },
          // Not in this person's library: on a day with targets this answers fill_item_not_found.
          { date: TODAY, add: { kind: "recipe", recipeId: randomUUID(), servings: 1 } },
        ],
        replace: { kind: "saved_meal", id: meal },
      });
      expect(list).toEqual([]);
    });
  });
});
