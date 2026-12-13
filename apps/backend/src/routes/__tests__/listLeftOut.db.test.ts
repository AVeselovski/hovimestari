import {
  FillAlternativesSchema,
  FillProposalSchema,
  SuggestionListSchema,
  type FillAlternatives,
  type FillProposal,
  type GapItem,
  type ListLeftOut,
  type Suggestion,
  type SuggestionList,
} from "@hovimestari/types";
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { addDays, daysApi } from "../../__tests__/support/daysApi.js";
import { counted, recipeBody, recipesApi } from "../../__tests__/support/recipesApi.js";
import { sessionApi } from "../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { freezeDate } from "../../mcp/__tests__/harness.js";

// What the person leaves out of the gap's list and every fill, on a real
// Postgres: PUT /users/me/list-left-out stores it, /users/me answers it, and
// the three reads (suggestions, propose, alternatives) apply it in the
// service, before the rule ranks anything. The rule itself is pinned in
// packages/types. The clock is frozen at noon in Helsinki on Thursday
// 3 December 2026.

const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const FRIDAY = addDays(TODAY, 1);
const SATURDAY = addDays(TODAY, 2);
const NOTHING: ListLeftOut = { kinds: [], sources: [] };
const CALORI: ListLeftOut = { kinds: [], sources: ["Calori"] };

const idOf = (item: GapItem | Suggestion): string =>
  item.kind === "recipe" ? item.recipe.id : item.kind === "saved_meal" ? item.meal.id : item.food.id;
const sourceOf = (item: GapItem | Suggestion): string | null => (item.kind === "saved_meal" ? item.meal.source : null);

await describeWithDb("list left out", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  let user: ApiUser;
  const ids = {} as Record<string, string>;

  const put = (as: ApiUser, body: unknown) =>
    d
      .api()
      .put(d.v1("/users/me/list-left-out"))
      .set(as.auth)
      .send(body as object);
  async function leaveOut(choice: ListLeftOut, as: ApiUser = user): Promise<void> {
    const res = await put(as, choice);
    expect([res.status, res.body.listLeftOut]).toEqual([200, choice]);
  }
  async function suggestions(date: string, as: ApiUser = user): Promise<SuggestionList> {
    const res = await d
      .api()
      .get(d.v1(`/days/${date}/suggestions`))
      .query({ includeOver: "true", limit: "50" })
      .set(as.auth);
    expect(res.status).toBe(200);
    return SuggestionListSchema.parse(res.body);
  }
  async function proposal(dates: string[]): Promise<FillProposal> {
    const res = await d.api().post(d.v1("/fills/propose")).set(user.auth).send({ dates });
    expect([res.status, res.body.code]).toEqual([200, undefined]);
    return FillProposalSchema.parse(res.body);
  }
  async function alternatives(body: object): Promise<FillAlternatives> {
    const res = await d.api().post(d.v1("/fills/alternatives")).set(user.auth).send(body);
    expect([res.status, res.body.code]).toEqual([200, undefined]);
    return FillAlternativesSchema.parse(res.body);
  }
  const stored = async (id: string) =>
    (
      await suite.client.query(
        "SELECT list_left_out_kinds AS kinds, list_left_out_sources AS sources, updated_at FROM users WHERE id = $1",
        [id],
      )
    ).rows[0] as { kinds: string[]; sources: string[]; updated_at: Date };

  beforeAll(async () => {
    freezeDate(NOW);
    user = await signUp(suite.client);
    await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [user.id]);
    await d.targets(user, "2026-09-01", [1900, 2200], [150, 200]);
    // Two meals from Calori, one from Wolt and one with no source.
    ids.calori1 = await d.meal(user, { energyKcal: 640, proteinG: 48, carbsG: 60, fatG: 20 }, "Kanakulho", "Calori");
    ids.calori2 = await d.meal(user, { energyKcal: 520, proteinG: 32, carbsG: 40, fatG: 25 }, "Lohikeitto", "Calori");
    ids.wolt = await d.meal(user, { energyKcal: 430, proteinG: 45, carbsG: 20, fatG: 18 }, "Salaatti", "Wolt");
    ids.plain = await d.meal(user, { energyKcal: 500, proteinG: 40, carbsG: 50, fatG: 15 }, "Kotiruoka");
    // A recipe of 330 kcal and 69 g a serving, from a food that is no favourite.
    const chicken = await d.ownFood(user, { energyKcal: 110, proteinG: 23, carbsG: 0, fatG: 2 }, "Broileri");
    ids.curry = (
      await r.created(user, recipeBody([counted(chicken, { grams: 1200 })], { name: "Curry", servings: 4 }))
    ).id;
    // A favourite Fineli food eaten ten days ago: its source is the catalogue, fineli.
    ids.fineli = (await d.fineliFood()).id;
    await d.added(user, d.foodBody(ids.fineli, { grams: 250 }, { date: addDays(TODAY, -10) }));
    expect(
      (
        await d
          .api()
          .put(d.v1(`/foods/${ids.fineli}/favourite`))
          .set(user.auth)
      ).status,
    ).toBe(204);
    // Friday has 1030 kcal and 72 g planned. Saturday has 1700 kcal planned, 500 kcal below the upper bound.
    const planned = (energyKcal: number, proteinG: number, date: string) =>
      d.estimateBody({ energyKcal, proteinG, carbsG: 0, fatG: 0 }, { date, status: "planned" });
    await d.added(user, planned(1030, 72, FRIDAY));
    await d.added(user, planned(1700, 100, SATURDAY));
  });

  beforeEach(() => leaveOut(NOTHING));

  afterAll(() => {
    jest.useRealTimers();
  });

  describe("PUT /users/me/list-left-out", () => {
    it("stores the choice normalised and answers Me, which GET /users/me answers too", async () => {
      const res = await put(user, {
        kinds: ["food", "saved_meal", "food"],
        sources: [" Wolt ", "Ärrä", "Calori", "Wolt"],
      });
      const listLeftOut = { kinds: ["saved_meal", "food"], sources: ["Calori", "Wolt", "Ärrä"] };
      expect(res.status).toBe(200);
      expect(res.body).toMatchObject({ id: user.id, listLeftOut });
      expect(await stored(user.id)).toMatchObject(listLeftOut);
      expect((await d.api().get(d.v1("/users/me")).set(user.auth)).body.listLeftOut).toEqual(listLeftOut);
    });

    it("writes nothing when the same choice comes again", async () => {
      await leaveOut(CALORI);
      const before = await stored(user.id);
      jest.setSystemTime(new Date(Date.parse(NOW) + 60_000));
      try {
        const again = await put(user, { kinds: [], sources: ["Calori", " Calori"] });
        expect([again.status, again.body.listLeftOut]).toEqual([200, CALORI]);
      } finally {
        freezeDate(NOW);
      }
      expect((await stored(user.id)).updated_at).toEqual(before.updated_at);
    });

    it("waits for a write that holds the user's row, and then stores its own choice over it", async () => {
      await leaveOut(NOTHING);
      // Another write holds the row and changes the choice. The PUT sends the choice the row held before it.
      const lock = await sessionApi(suite).holdUserLock(user.id);
      let answered = false;
      let held = true;
      try {
        await lock.query("UPDATE users SET list_left_out_sources = '{Calori}' WHERE id = $1", [user.id]);
        const pending = put(user, NOTHING).then((res) => {
          answered = true;
          return res;
        });
        // Without the row lock the PUT reads the old row, finds the same choice and answers before the commit.
        expect(await sessionApi(suite).queuedOnLock(1)).toBe(1);
        expect(answered).toBe(false);
        held = false;
        await lock.commit();
        const res = await pending;
        expect([res.status, res.body.listLeftOut]).toEqual([200, NOTHING]);
      } finally {
        if (held) await lock.release();
      }
      expect(await stored(user.id)).toMatchObject(NOTHING);
    });

    it("refuses an unknown kind, too many sources, a blank or too long source and any other field, and keeps the stored choice", async () => {
      await leaveOut(CALORI);
      const sources = Array.from({ length: 51 }, (_, n) => `Lähde ${n}`);
      for (const body of [
        { kinds: ["estimate"], sources: [] },
        { kinds: [], sources },
        { kinds: [], sources: ["   "] },
        { kinds: [], sources: ["x".repeat(41)] },
        { kinds: [], sources: [], tags: ["x"] },
        { kinds: [] },
        null,
      ]) {
        const res = await put(user, body);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
      expect(await stored(user.id)).toMatchObject(CALORI);
      expect((await put(user, { kinds: [], sources: sources.slice(1) })).status).toBe(200);
    });

    it("refuses an unknown kind or a 51st source written past the API, by the CHECKs", async () => {
      const write = (column: string, value: string[]) =>
        suite.client.query(`UPDATE users SET ${column} = $1 WHERE id = $2`, [value, user.id]);
      await expect(write("list_left_out_kinds", ["recipe", "estimate"])).rejects.toMatchObject({
        code: "23514",
        constraint: "users_list_left_out_kinds",
      });
      await expect(
        write(
          "list_left_out_sources",
          Array.from({ length: 51 }, (_, n) => `s${n}`),
        ),
      ).rejects.toMatchObject({ code: "23514", constraint: "users_list_left_out_sources" });
      await write("list_left_out_kinds", ["recipe", "saved_meal", "food"]);
    });
  });

  describe("GET /days/:date/suggestions", () => {
    it("lists every item with nothing left out, and says so", async () => {
      const list = await suggestions(SATURDAY);
      expect(list.leftOut).toEqual(NOTHING);
      expect(list.leftOutCount).toBe(0);
      expect(list.suggestions.map(idOf).sort()).toEqual(
        [ids.calori1, ids.calori2, ids.wolt, ids.plain, ids.curry, ids.fineli].sort(),
      );
    });

    it("leaves out the meals of a left-out source, counts them, and counts past the bound only what is listed", async () => {
      const whole = await suggestions(SATURDAY);
      // Both Calori meals are past the upper bound on Saturday, so overCount bites.
      expect(whole.suggestions.filter((s) => !s.fits).map(sourceOf)).toEqual(["Calori", "Calori"]);
      expect(whole.overCount).toBe(2);
      await leaveOut(CALORI);
      const list = await suggestions(SATURDAY);
      expect(list).toMatchObject({ leftOut: CALORI, leftOutCount: 2, overCount: 0 });
      expect(list.suggestions.map(idOf)).toEqual(
        whole.suggestions.map(idOf).filter((id) => id !== ids.calori1 && id !== ids.calori2),
      );
    });

    it("leaves out a whole kind, sourced or not", async () => {
      await leaveOut({ kinds: ["saved_meal"], sources: [] });
      const list = await suggestions(SATURDAY);
      expect(list.leftOutCount).toBe(4);
      expect(list.suggestions.map(idOf).sort()).toEqual([ids.curry, ids.fineli].sort());
    });

    it("never leaves out a food by its catalogue source", async () => {
      await leaveOut({ kinds: [], sources: ["fineli", "off", "own"] });
      const list = await suggestions(SATURDAY);
      expect(list.leftOutCount).toBe(0);
      expect(list.suggestions.map(idOf)).toContain(ids.fineli);
    });

    it("says what is left out on a past day and on a day without targets, which list nothing", async () => {
      await leaveOut(CALORI);
      expect(await suggestions(addDays(TODAY, -1))).toMatchObject({ gap: null, leftOut: CALORI, leftOutCount: 0 });
      const bare = await signUp(suite.client);
      await suite.client.query("UPDATE users SET time_zone = 'Europe/Helsinki' WHERE id = $1", [bare.id]);
      await leaveOut({ kinds: ["recipe"], sources: [] }, bare);
      expect(await suggestions(TODAY, bare)).toMatchObject({
        gap: null,
        suggestions: [],
        leftOut: { kinds: ["recipe"], sources: [] },
      });
    });
  });

  describe("the fill", () => {
    it("proposes a left-out meal only while it is listed, and says what it was made without", async () => {
      const whole = await proposal([FRIDAY, SATURDAY]);
      const items = (p: FillProposal) => p.days.flatMap((day) => day.items);
      // Friday takes the curry, then the first Calori meal, which closes it.
      expect(whole.days[0].items.map(idOf)).toEqual([ids.curry, ids.calori1]);
      expect(whole.leftOut).toEqual(NOTHING);

      await leaveOut(CALORI);
      const without = await proposal([FRIDAY, SATURDAY]);
      expect(without.leftOut).toEqual(CALORI);
      expect(items(without).length).toBeGreaterThan(1);
      expect(items(without).map(sourceOf)).not.toContain("Calori");

      await leaveOut({ kinds: ["saved_meal"], sources: [] });
      expect(items(await proposal([FRIDAY, SATURDAY])).map((i) => i.kind)).not.toContain("saved_meal");
    });

    it("rebuilds a kept item the person has since left out, and offers no left-out alternative", async () => {
      const whole = await proposal([FRIDAY]);
      const body = {
        date: FRIDAY,
        proposal: whole.days[0].items.map((item) => ({ date: FRIDAY, add: item.add })),
        replace: { kind: "recipe", id: ids.curry },
      };
      // With nothing left out, the other Calori meal fits in the curry's place.
      expect((await alternatives(body)).alternatives.map(idOf)).toContain(ids.calori2);

      // The kept Calori meal is now left out: it still counts, and nothing from Calori is offered.
      await leaveOut(CALORI);
      const offered = await alternatives(body);
      expect(offered.leftOut).toEqual(CALORI);
      expect(offered.alternatives.length).toBeGreaterThan(0);
      expect(offered.alternatives.map(sourceOf)).not.toContain("Calori");
      // Ranked with the kept meal's 640 kcal added: 1670 kcal planned before each alternative.
      for (const a of offered.alternatives) {
        expect(a.after.figures.energyKcal).toBeCloseTo(1670 + a.figures.energyKcal, 5);
      }

      await leaveOut({ kinds: ["saved_meal"], sources: [] });
      const noMeals = await alternatives(body);
      expect(noMeals.alternatives.map((a) => a.kind)).not.toContain("saved_meal");
    });
  });
});
