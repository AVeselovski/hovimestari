import { beforeAll, describe, expect, it } from "@jest/globals";
import request from "supertest";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { loadSample, searchAs, type Found } from "./support/searchSample.js";

// GET /foods/search with own=true: the person's own foods come apart in
// `own`, and `foods` and `near` read the rest of the catalogue. Without own
// the answer is the one foodSearchLists.db.test.ts pins, unchanged. On the
// sample of foodSearch.db.test.ts.

const PLAIN_QUARK = "Rahka, maitorahka, maustamaton, rasvaa <0,5 %";
const per100g = { energyKcal: 1, proteinG: 1, carbsG: 1, fatG: 1 };

type SplitAnswer = { foods: Found[]; near: Found[]; own: Found[] };

await describeWithDb("foodSearchSplit", (suite) => {
  const ids = new Map<string, string>();

  beforeAll(async () => {
    await loadSample(suite.client);
    const { rows } = await suite.client.query("SELECT id, name FROM foods");
    for (const row of rows) ids.set(row.name as string, row.id as string);
  });

  const ownFood = async (owner: ApiUser, name: string) => {
    const res = await request(suite.app).post("/api/v1/foods").set(owner.auth).send({ name, per100g });
    expect(res.status).toBe(201);
    return res.body.id as string;
  };
  let scanned = 0;
  /** A product kept from Open Food Facts, visible to `lookedUpBy` alone. */
  const scannedFood = async (name: string, lookedUpBy: ApiUser) => {
    const { rows } = await suite.client.query(
      `INSERT INTO foods (source, name, energy_kcal, protein_g, carbs_g, fat_g, barcode)
       VALUES ('open_food_facts', $1, 1, 1, 1, 1, $2) RETURNING id`,
      [name, String(6_410_000_000_000 + scanned++)],
    );
    await suite.client.query("INSERT INTO food_lookups (user_id, food_id) VALUES ($1, $2)", [
      lookedUpBy.id,
      rows[0].id,
    ]);
    return rows[0].id as string;
  };
  const favourite = async (as: ApiUser, id: string) => {
    expect((await request(suite.app).put(`/api/v1/foods/${id}/favourite`).set(as.auth)).status).toBe(204);
  };
  const split = async (as: ApiUser, q: string, limit?: number): Promise<SplitAnswer> => {
    const res = await request(suite.app)
      .get("/api/v1/foods/search")
      .query({ q, own: "true", ...(limit ? { limit } : {}) })
      .set(as.auth);
    expect(res.status).toBe(200);
    return res.body as SplitAnswer;
  };
  const idsOf = (found: Found[]) => found.map((f) => f.id);

  /** A user with two own foods, a scanned product and a favourite, all holding "rahka". */
  async function cookWithRahka() {
    const cook = await signUp(suite.client);
    const own = await ownFood(cook, "Oma maitorahka");
    const ownLater = await ownFood(cook, "Rahkaherkku");
    const kept = await scannedFood("Kaupan maitorahka", cook);
    const fav = ids.get("Rahka, maustettu, rasvaa 4 %")!;
    await favourite(cook, fav);
    return { cook, own, ownLater, kept, fav };
  }

  describe("without own", () => {
    it("answers foods and near alone, own foods among them, and own=false answers the same bytes", async () => {
      const { cook, own, kept, fav } = await cookWithRahka();
      for (const q of ["rahka", "maitorahka vl", "rahka qzqz", "%"]) {
        const plain = await request(suite.app).get("/api/v1/foods/search").query({ q }).set(cook.auth);
        const off = await request(suite.app).get("/api/v1/foods/search").query({ q, own: "false" }).set(cook.auth);
        expect(plain.status).toBe(200);
        expect(Object.keys(plain.body)).toEqual(["foods", "near"]);
        expect(off.text).toBe(plain.text);
      }
      // Today's order: the favourite, then the user's own foods and scanned products, then Fineli's.
      const { foods } = await searchAs(suite, cook, "rahka", 50);
      expect(idsOf(foods).slice(0, 4)).toEqual([fav, own, kept, ids.get(PLAIN_QUARK)]);
      // An own food holding all words but one stays in near.
      const { near } = await searchAs(suite, cook, "rahka qzqz");
      expect(idsOf(near)).toContain(own);
    });
  });

  describe("with own", () => {
    it("lists own foods in own only, in the search's order, and never in foods or near", async () => {
      const { cook, own, ownLater, kept, fav } = await cookWithRahka();
      const answer = await split(cook, "rahka", 50);
      expect(Object.keys(answer).sort()).toEqual(["foods", "near", "own"]);
      // "Oma maitorahka" holds the word strongly, "Rahkaherkku" only starts with it.
      expect(idsOf(answer.own)).toEqual([own, ownLater]);
      expect(answer.own.every((f) => f.isOwn)).toBe(true);
      expect([...answer.foods, ...answer.near].filter((f) => f.isOwn || f.source === "user")).toEqual([]);
      // The rest keep the whole search's order: the favourite, the scanned product, then Fineli's foods.
      expect(idsOf(answer.foods).slice(0, 3)).toEqual([fav, kept, ids.get(PLAIN_QUARK)]);
      // Under 50 in all, so the whole search holds every match, and the catalogue list is it without the own foods.
      const whole = await searchAs(suite, cook, "rahka", 50);
      expect(whole.foods.length).toBeLessThan(50);
      expect(idsOf(answer.foods)).toEqual(idsOf(whole.foods).filter((id) => id !== own && id !== ownLater));
    });

    it("puts a scanned product ahead of Fineli foods that match as well", async () => {
      const cook = await signUp(suite.client);
      const kept = await scannedFood("Kaupan maitorahka", cook);
      const { foods } = await split(cook, "maitorahka");
      const at = (id: string | undefined) => idsOf(foods).indexOf(id!);
      // Both hold the word at the end of a later word.
      expect(at(kept)).toBeGreaterThanOrEqual(0);
      expect(at(kept)).toBeLessThan(at(ids.get(PLAIN_QUARK)));
    });

    it("holds at most limit own foods, and leaves an own food with all words but one out of every list", async () => {
      const cook = await signUp(suite.client);
      const made = [];
      for (const n of ["a", "b", "c"]) made.push(await ownFood(cook, `Omarahka x${n}`));
      const nearOwn = await ownFood(cook, "Omarahka yksin");
      expect((await split(cook, "omarahka", 2)).own).toHaveLength(2);
      const both = await split(cook, "omarahka xa");
      expect(idsOf(both.own)).toEqual([made[0]]);
      expect([...idsOf(both.foods), ...idsOf(both.near), ...idsOf(both.own)]).not.toContain(nearOwn);
    });

    it("never lists another user's own food or a product only they looked up", async () => {
      const cook = await signUp(suite.client);
      const other = await signUp(suite.client);
      await ownFood(other, "Toisen haamurahka");
      await scannedFood("Toisen haamujuoma", other);
      const mine = await ownFood(cook, "Oma haamurahka");
      const answer = await split(cook, "haamu");
      expect(answer).toEqual({ foods: [], near: [], own: [expect.objectContaining({ id: mine })] });
    });

    it.each(["%", "a", "  ,  "])("answers three empty lists for %p, a query with no word", async (q) => {
      const cook = await signUp(suite.client);
      expect(await split(cook, q)).toEqual({ foods: [], near: [], own: [] });
    });

    it("refuses own that is not true or false with 400 invalid_request", async () => {
      const cook = await signUp(suite.client);
      for (const own of ["x", "1", "yes"]) {
        const res = await request(suite.app).get("/api/v1/foods/search").query({ q: "rahka", own }).set(cook.auth);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
    });
  });

  // Each case its own words and its own user, with scanned products as the
  // catalogue foods, so no case sees another's foods.
  describe("near, counted on own and catalogue together", () => {
    async function setUp(tag: string, owns: number, catalogue: number) {
      const cook = await signUp(suite.client);
      for (let i = 0; i < owns; i++) await ownFood(cook, `Zu${tag} kr${tag} o${i}`);
      for (let i = 0; i < catalogue; i++) await scannedFood(`Zu${tag} kr${tag} c${i}`, cook);
      const nearFood = await scannedFood(`Zu${tag} yksin`, cook);
      return { cook, q: `zu${tag} kr${tag}`, nearFood };
    }

    it("reads near when the two lists together hold fewer than 8, as the plain search does", async () => {
      const { cook, q, nearFood } = await setUp("ka", 3, 4);
      const answer = await split(cook, q);
      expect([answer.own.length, answer.foods.length]).toEqual([3, 4]);
      expect(idsOf(answer.near)).toEqual([nearFood]);
      expect(idsOf((await searchAs(suite, cook, q)).near)).toEqual([nearFood]);
    });

    it("reads no near when they hold 8 together, though the catalogue list alone holds fewer", async () => {
      const { cook, q } = await setUp("kb", 3, 5);
      const answer = await split(cook, q);
      expect([answer.own.length, answer.foods.length, answer.near]).toEqual([3, 5, []]);
      expect((await searchAs(suite, cook, q)).near).toEqual([]);
    });

    it("reads no near with 3 own and 6 catalogue foods, as the plain search reads none", async () => {
      const { cook, q } = await setUp("kc", 3, 6);
      const answer = await split(cook, q);
      expect([answer.own.length, answer.foods.length, answer.near]).toEqual([3, 6, []]);
      expect((await searchAs(suite, cook, q)).near).toEqual([]);
    });

    it("counts the two together against a limit under 8", async () => {
      const fewer = await setUp("kd", 2, 2);
      expect(idsOf((await split(fewer.cook, fewer.q, 5)).near)).toEqual([fewer.nearFood]);
      const filled = await setUp("ke", 3, 2);
      expect((await split(filled.cook, filled.q, 5)).near).toEqual([]);
      expect((await searchAs(suite, filled.cook, filled.q, 5)).near).toEqual([]);
    });
  });
});
