import { beforeAll, expect, it } from "@jest/globals";
import request from "supertest";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// GET /foods/search with favourites=true: every list keeps the person's
// favourites alone, and the test runs in each query before its limit, so a
// favourite far down the whole search is still found. Without favourites, or
// with favourites=false, the answer is today's, byte for byte.

type Found = { id: string; name: string; isFavourite: boolean };
type Answer = { foods: Found[]; near: Found[]; own?: Found[] };

const per100g = { energyKcal: 1, proteinG: 1, carbsG: 1, fatG: 1 };
/** Strong matches for "zupa": the head of the name is the word. More than the default limit of 30. */
const STRONG = 40;

await describeWithDb("foodSearchFavourites", (suite) => {
  const ids = new Map<string, string>();

  beforeAll(async () => {
    const names = Array.from({ length: STRONG }, (_, i) => `Zupa ${String(i + 1).padStart(2, "0")}`);
    // A dish where the word only sits inside a word: the last group of the search, after every strong match.
    const weak = "Kalazupakeitto";
    const { rows } = await suite.client.query(
      `INSERT INTO foods (source, fineli_id, name, name_en, energy_kcal, protein_g, carbs_g, fat_g, fineli_type,
         fineli_process, fineli_recipe_uses, fineli_recipe_foods)
       SELECT 'fineli', 990000 + n, s.name, s.name, 100, 10, 10, 5, s.type, 'NOPROCES', 0, s.foods
       FROM unnest($1::text[], $2::text[], $3::int[]) WITH ORDINALITY AS s(name, type, foods, n)
       RETURNING id, name`,
      [
        [...names, weak],
        [...names.map(() => "FOOD"), "DISH"],
        [...names.map(() => null), 3],
      ],
    );
    for (const row of rows) ids.set(row.name as string, row.id as string);
  });

  const search = async (as: ApiUser, query: Record<string, string>): Promise<{ text: string; body: Answer }> => {
    const res = await request(suite.app).get("/api/v1/foods/search").query(query).set(as.auth);
    expect(res.status).toBe(200);
    return { text: res.text, body: res.body as Answer };
  };
  const favourite = async (as: ApiUser, id: string) => {
    expect((await request(suite.app).put(`/api/v1/foods/${id}/favourite`).set(as.auth)).status).toBe(204);
  };
  const ownFood = async (as: ApiUser, name: string) => {
    const res = await request(suite.app).post("/api/v1/foods").set(as.auth).send({ name, per100g });
    expect(res.status).toBe(201);
    return res.body.id as string;
  };
  const idsOf = (found: Found[] | undefined) => (found ?? []).map((f) => f.id);

  /** A person with the weak dish and one strong match as favourites, and two own foods, one of them a favourite. */
  async function person() {
    const user = await signUp(suite.client);
    const far = ids.get("Kalazupakeitto")!;
    const near = ids.get("Zupa 07")!;
    await favourite(user, far);
    await favourite(user, near);
    const ownFav = await ownFood(user, "Oma zupa");
    const ownPlain = await ownFood(user, "Zupa omani");
    await favourite(user, ownFav);
    return { user, far, near, ownFav, ownPlain };
  }

  it("finds a favourite that ranks past the first 30 matches, since the test runs before the limit", async () => {
    const { user, far, near, ownFav } = await person();
    const plain = await search(user, { q: "zupa" });
    expect(plain.body.foods).toHaveLength(30);
    // The weak dish is not among the first 30 of the whole search.
    expect(idsOf(plain.body.foods)).not.toContain(far);
    const { body } = await search(user, { q: "zupa", favourites: "true" });
    // The favourites in the whole search's order: the strong ones first, then the dish.
    expect(idsOf(body.foods)).toEqual([near, ownFav, far]);
    expect(body.foods.every((f) => f.isFavourite)).toBe(true);
    expect(body.near).toEqual([]);
  });

  it("keeps favourites alone in each list of the split search, own included", async () => {
    const { user, far, near, ownFav, ownPlain } = await person();
    const { body } = await search(user, { q: "zupa", own: "true", favourites: "true" });
    expect(Object.keys(body).sort()).toEqual(["foods", "near", "own"]);
    expect(idsOf(body.own)).toEqual([ownFav]);
    expect(idsOf(body.foods)).toEqual([near, far]);
    expect(idsOf([...body.foods, ...body.near, ...body.own!])).not.toContain(ownPlain);
  });

  it("keeps favourites alone in the near list", async () => {
    const { user, far, near, ownFav } = await person();
    const plain = await search(user, { q: "zupa qzqz" });
    // Unfiltered, near is full of foods that are not favourites.
    expect(plain.body.near.some((f) => !f.isFavourite)).toBe(true);
    const { body } = await search(user, { q: "zupa qzqz", favourites: "true" });
    expect(body.foods).toEqual([]);
    expect(body.near.length).toBeGreaterThan(0);
    expect(body.near.every((f) => f.isFavourite)).toBe(true);
    expect(idsOf(body.near).sort()).toEqual([far, near, ownFav].sort());
    const split = await search(user, { q: "zupa qzqz", own: "true", favourites: "true" });
    expect(split.body.own).toEqual([]);
    expect(idsOf(split.body.near).sort()).toEqual([far, near].sort());
  });

  it("answers today's bytes without favourites or with favourites=false", async () => {
    const { user, far } = await person();
    const queries: Record<string, string>[] = [
      { q: "zupa" },
      { q: "zupa qzqz" },
      { q: "zupa", own: "true" },
      { q: "zupa", limit: "50" },
    ];
    for (const query of queries) {
      const plain = await search(user, query);
      const off = await search(user, { ...query, favourites: "false" });
      expect(off.text).toBe(plain.text);
    }
    // Unfiltered, the whole search holds every match: 40 strong, the dish, and the two own foods.
    const whole = await search(user, { q: "zupa", limit: "50" });
    expect(whole.body.foods).toHaveLength(STRONG + 3);
    expect(idsOf(whole.body.foods).at(-1)).toBe(far);
  });

  it("refuses a favourites flag that is not true or false", async () => {
    const user = await signUp(suite.client);
    const res = await request(suite.app)
      .get("/api/v1/foods/search")
      .query({ q: "zupa", favourites: "1" })
      .set(user.auth);
    expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
  });
});
