import type { Day } from "@hovimestari/types";
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { addDays, daysApi } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { serviceHolder } from "../../__tests__/support/holder.js";
import { recipesApi } from "../../__tests__/support/recipesApi.js";
import { sessionApi } from "../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { freezeDate } from "../../mcp/__tests__/harness.js";

// PUT /days/untracked on a real Postgres, and every read it reaches: the
// day, the range with its average, the suggestions and the fill. The rule
// itself is pinned in packages/types (untrackedDays.test.ts). The clock is
// frozen at noon in Helsinki on Thursday 3 December 2026.

const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const [MONDAY, TUESDAY, WEDNESDAY, FRIDAY, SATURDAY] = [-3, -2, -1, 1, 2].map((n) => addDays(TODAY, n));
const FIGURES = { energyKcal: 500, proteinG: 40, carbsG: 50, fatG: 10 };
const NO_POSITION = { energy: null, protein: null };

await describeWithDb("untracked days", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const g = groceriesApi(d, r);
  const sessions = sessionApi(suite);
  let user: ApiUser;
  let mealId: string;

  const mark = (as: ApiUser, dates: string[], untracked = true) =>
    d.api().put(d.v1("/days/untracked")).set(as.auth).send({ dates, untracked });
  const day = async (as: ApiUser, date: string): Promise<Day> => (await d.day(as, date)).body;
  /** Marks or unmarks, failing loudly, and answers what changed. */
  async function changedBy(as: ApiUser, dates: string[], untracked = true): Promise<string[]> {
    const res = await mark(as, dates, untracked);
    expect([res.status, res.body.code]).toEqual([200, undefined]);
    return res.body.changedDates;
  }
  const without = ({ entries: _entries, ...summary }: Day) => summary;
  const get = async (as: ApiUser, path: string) => (await d.api().get(d.v1(path)).set(as.auth)).body;

  async function person(): Promise<ApiUser> {
    const u = await signUp(suite.client);
    await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [u.id]);
    await d.targets(u, "2026-09-01", [1900, 2200], [130, 170]);
    return u;
  }

  beforeAll(() => freezeDate(NOW));
  afterAll(() => {
    jest.useRealTimers();
  });
  beforeEach(async () => {
    user = await person();
    mealId = await d.meal(user, FIGURES);
  });

  it("marks, marks again and unmarks a past day, today and a later one, and leaves each as it was", async () => {
    await d.added(user, d.mealBody(mealId, 1, { date: WEDNESDAY }));
    await d.added(user, d.mealBody(mealId, 1, { date: WEDNESDAY, status: "planned" }));
    await d.added(user, d.mealBody(mealId, 2, { date: TODAY }));
    await d.added(user, d.mealBody(mealId, 1, { date: FRIDAY, status: "planned" }));
    for (const date of [WEDNESDAY, TODAY, FRIDAY]) {
      const before = await day(user, date);
      expect(before.untracked).toBe(false);
      expect(before.withPlan.energy).not.toBeNull();

      const first = await mark(user, [date]);
      expect([first.status, first.body.changedDates]).toEqual([200, [date]]);
      const marked = await day(user, date);
      expect(first.body.days).toEqual([marked]);
      expect(marked).toEqual({
        ...before,
        untracked: true,
        eaten: { ...before.eaten, ...NO_POSITION },
        withPlan: { ...before.withPlan, ...NO_POSITION },
        gap: null,
      });

      const again = await mark(user, [date]);
      expect([again.status, again.body]).toEqual([200, { changedDates: [], days: [marked] }]);
      const off = await mark(user, [date], false);
      expect(off.body).toEqual({ changedDates: [date], days: [before] });
      expect(await changedBy(user, [date], false)).toEqual([]);
      expect(await day(user, date)).toEqual(before);
    }
  });

  it("marks several dates in one write, in date order, across a change of targets and with an empty day", async () => {
    await d.targets(user, TUESDAY, [2000, 2300], [140, 180]);
    await d.added(user, d.mealBody(mealId, 1, { date: MONDAY }));
    await d.added(user, d.mealBody(mealId, 1, { date: WEDNESDAY }));
    expect(await changedBy(user, [TUESDAY])).toEqual([TUESDAY]);
    const res = await mark(user, [WEDNESDAY, MONDAY, TUESDAY, MONDAY]);
    // Tuesday was marked already, and Monday, given twice, counts once.
    expect(res.body.changedDates).toEqual([MONDAY, WEDNESDAY]);
    const days = res.body.days as Day[];
    expect(days.map((x) => [x.date, x.untracked, x.targets?.energyKcal.lower, x.entryCount])).toEqual([
      [MONDAY, true, 1900, 1],
      [TUESDAY, true, 2000, 0],
      [WEDNESDAY, true, 2000, 1],
    ]);
  });

  it("never changes another person's day", async () => {
    const other = await person();
    const theirs = await day(other, TODAY);
    expect(await changedBy(user, [TODAY])).toEqual([TODAY]);
    expect(await day(other, TODAY)).toEqual(theirs);
    const range = await d.range(other, TODAY, TODAY);
    expect(range.body.days[0].untracked).toBe(false);
    // Nor does taking a mark off reach the other person's.
    expect(await changedBy(other, [TODAY])).toEqual([TODAY]);
    expect(await changedBy(user, [TODAY], false)).toEqual([TODAY]);
    expect((await day(other, TODAY)).untracked).toBe(true);
  });

  it("reads the same through the day and the range, and leaves the day out of both averages", async () => {
    await d.added(user, d.mealBody(mealId, 4, { date: MONDAY })); // 2000 kcal
    await d.added(user, d.mealBody(mealId, 4.2, { date: TUESDAY })); // 2100 kcal
    await d.added(user, d.mealBody(mealId, 0.6, { date: WEDNESDAY })); // 300 kcal
    const before = (await d.range(user, MONDAY, SATURDAY)).body;
    expect(before.average.eaten.figures.energyKcal).toBe(1467);
    await changedBy(user, [WEDNESDAY, SATURDAY]);
    const { days, average } = (await d.range(user, MONDAY, SATURDAY)).body;
    expect(days.map((x: Day) => x.untracked)).toEqual([false, false, true, false, false, true]);
    for (const summary of days as Day[]) expect(summary).toEqual(without(await day(user, summary.date)));
    for (const reading of [average.eaten, average.withPlan]) {
      expect([reading.dates, reading.figures.energyKcal]).toEqual([[MONDAY, TUESDAY], 2050]);
    }
    await changedBy(user, [WEDNESDAY, SATURDAY], false);
    expect((await d.range(user, MONDAY, SATURDAY)).body).toEqual(before);
  });

  it("stays untracked through every entry write, each of which answers the day with its mark", async () => {
    await changedBy(user, [TODAY]);
    const untracked = (days: Day[]) => days.map((x) => [x.date, x.untracked]);
    const added = await d.add(user, d.mealBody(mealId, 1));
    expect(untracked(added.body.days)).toEqual([[TODAY, true]]);
    const id = added.body.entry.id as string;
    const copied = await d.copy(user, FRIDAY, [{ sourceId: id, id: randomUUID() }]);
    expect(untracked(copied.body.days)).toEqual([[FRIDAY, false]]);
    // The mark is the date's: an entry that leaves does not carry it, and one that comes does not lift it.
    const moved = await d.patch(user, id, { date: WEDNESDAY });
    expect(untracked(moved.body.days)).toEqual([
      [WEDNESDAY, false],
      [TODAY, true],
    ]);
    const back = await d.patch(user, id, { date: TODAY });
    expect(untracked(back.body.days)).toEqual([
      [WEDNESDAY, false],
      [TODAY, true],
    ]);
    expect(untracked((await d.setStatus(user, [id], "planned")).body.days)).toEqual([[TODAY, true]]);
    expect(untracked((await d.remove(user, id)).body.days)).toEqual([[TODAY, true]]);
    expect(await day(user, TODAY)).toMatchObject({ entryCount: 0, untracked: true });
  });

  describe("two writes at once", () => {
    it("lands both marks, on two dates and on one", async () => {
      const [one, two] = await Promise.all([mark(user, [MONDAY, TODAY]), mark(user, [TODAY, FRIDAY])]);
      expect([one.status, two.status]).toEqual([200, 200]);
      // Today changed once, in whichever came first.
      expect([...one.body.changedDates, ...two.body.changedDates].sort()).toEqual([MONDAY, TODAY, FRIDAY]);
      const { days } = (await d.range(user, MONDAY, FRIDAY)).body;
      expect(days.filter((x: Day) => x.untracked).map((x: Day) => x.date)).toEqual([MONDAY, TODAY, FRIDAY]);
    });

    it("runs the second mark after the first, and lets an entry write through meanwhile", async () => {
      const { setDaysUntracked } = await import("../../services/writes/untrackedDays.js");
      const first = await serviceHolder(await d.contextAt(user.id), (c) =>
        setDaysUntracked(c, { dates: [MONDAY], untracked: true }),
      );
      // On another date, so only the lock on the user's row can hold it. Supertest sends on then(), so start it now.
      const second = mark(user, [FRIDAY]).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      const entry = await d.add(user, d.mealBody(mealId, 1, { date: MONDAY }));
      await first.commit();
      expect(waited).toBe(1);
      expect(entry.status).toBe(201);
      expect((await second).body.changedDates).toEqual([FRIDAY]);
      expect(await day(user, MONDAY)).toMatchObject({ untracked: true, entryCount: 1 });
    });
  });

  describe("what a mark leaves alone", () => {
    it("keeps the recent items, the grocery list and the other days' suggestions as they were", async () => {
      const food = await d.ownFood(user, { energyKcal: 110, proteinG: 23, carbsG: 0, fatG: 2 }, "Broileri");
      await g.planned(user, food, { date: FRIDAY, planned: 2 });
      await d.added(user, d.mealBody(mealId, 1.5, { date: WEDNESDAY }));
      await d.added(user, d.mealBody(mealId, 1, { date: FRIDAY, status: "planned" }));
      await g.started(user);
      const read = async () => ({
        recents: await get(user, "/log/recents"),
        groceries: await g.read(user),
        today: await get(user, `/days/${TODAY}/suggestions`),
        saturday: await get(user, `/days/${SATURDAY}/suggestions`),
      });
      const before = await read();
      expect([before.recents.items.length, before.groceries.recipes.length]).toEqual([1, 1]);
      expect(before.today.suggestions[0]).toMatchObject({ kind: "saved_meal", nearestUse: WEDNESDAY });
      expect(before.saturday.suggestions.length).toBeGreaterThan(0);

      await changedBy(user, [WEDNESDAY, FRIDAY]);
      expect(await read()).toEqual(before);
    });
  });

  describe("the suggestions and the fill of an untracked day", () => {
    const add = () => ({ kind: "saved_meal", savedMealId: mealId, count: 1 });
    const post = (path: string, body: object) => d.api().post(d.v1(path)).set(user.auth).send(body);

    beforeEach(async () => {
      await d.added(user, d.mealBody(mealId, 1, { date: WEDNESDAY }));
      await d.added(user, d.mealBody(mealId, 1, { date: FRIDAY, status: "planned" }));
    });

    it("has no gap and lists nothing, then the same list once the mark is off", async () => {
      const before = await get(user, `/days/${FRIDAY}/suggestions`);
      expect([before.gap?.closed, before.suggestions.length]).toEqual([false, 1]);
      await changedBy(user, [FRIDAY]);
      expect(await get(user, `/days/${FRIDAY}/suggestions`)).toMatchObject({
        gap: null,
        suggestions: [],
        overCount: 0,
      });
      await changedBy(user, [FRIDAY], false);
      expect(await get(user, `/days/${FRIDAY}/suggestions`)).toEqual(before);
    });

    it("proposes nothing for it, and the day beside it as before", async () => {
      const body = { dates: [FRIDAY, SATURDAY] };
      const before = (await post("/fills/propose", body)).body.days;
      expect(before.map((x: { untracked: boolean }) => x.untracked)).toEqual([false, false]);
      expect(before[0].items.length).toBeGreaterThan(0);
      await changedBy(user, [FRIDAY]);
      const res = await post("/fills/propose", body);
      expect(res.status).toBe(200);
      const [friday, saturday] = res.body.days;
      expect(friday).toMatchObject({ untracked: true, items: [], gap: null, afterGap: null, closes: false });
      expect(friday.targets).toEqual(before[0].targets);
      expect(friday.after).toEqual(friday.before);
      expect(friday.before).toEqual((await day(user, FRIDAY)).withPlan);
      expect(saturday).toEqual(before[1]);
    });

    it("answers no alternatives, and refuses nothing the day keeps", async () => {
      await d.meal(user, { energyKcal: 400, proteinG: 30, carbsG: 40, fatG: 10 }, "Lohikeitto");
      const body = {
        date: FRIDAY,
        proposal: [{ date: FRIDAY, add: add() }],
        replace: { kind: "saved_meal", id: mealId },
      };
      // Tracked, the day has an alternative, and an item gone from the library is refused.
      expect((await post("/fills/alternatives", body)).body.alternatives).toHaveLength(1);
      const gone = { date: FRIDAY, add: { kind: "recipe", recipeId: randomUUID(), servings: 1 } };
      const withGone = { ...body, proposal: [...body.proposal, gone] };
      expect((await post("/fills/alternatives", withGone)).status).toBe(404);
      await changedBy(user, [FRIDAY]);
      for (const sent of [body, withGone]) {
        const res = await post("/fills/alternatives", sent);
        expect([res.status, res.body.alternatives]).toEqual([200, []]);
      }
    });
  });

  describe("what it refuses", () => {
    const send = (body: object) => d.api().put(d.v1("/days/untracked")).set(user.auth).send(body);
    const dates = (n: number) => Array.from({ length: n }, (_, i) => addDays("2026-01-01", i));

    it("takes 42 dates and refuses 43, none, an unknown field and a mark left out", async () => {
      const full = await send({ dates: dates(42), untracked: true });
      expect([full.status, full.body.changedDates.length, full.body.days.length]).toEqual([200, 42, 42]);
      for (const body of [
        { dates: dates(43), untracked: true },
        { dates: [], untracked: true },
        { dates: [TODAY], untracked: true, reason: "busy" },
        { dates: [TODAY] },
      ]) {
        const res = await send(body);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
      expect((await day(user, TODAY)).untracked).toBe(false);
    });

    it("refuses a date that is not a calendar date, and marks none of the others", async () => {
      for (const bad of ["2026-02-30", "today", "3.12.2026"]) {
        const res = await send({ dates: [TODAY, bad], untracked: true });
        expect([res.status, res.body.code]).toEqual([400, "invalid_date"]);
      }
      expect((await day(user, TODAY)).untracked).toBe(false);
    });

    it("needs a session, and answers user_not_found once the account is gone", async () => {
      expect(
        (
          await d
            .api()
            .put(d.v1("/days/untracked"))
            .send({ dates: [TODAY], untracked: true })
        ).status,
      ).toBe(401);
      const { setDaysUntracked } = await import("../../services/writes/untrackedDays.js");
      const ctx = await d.contextAt(user.id);
      await suite.client.query("DELETE FROM users WHERE id = $1", [user.id]);
      await expect(setDaysUntracked(ctx, { dates: [TODAY], untracked: true })).rejects.toMatchObject({
        status: 404,
        code: "user_not_found",
      });
    });
  });
});
