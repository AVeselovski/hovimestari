import { beforeAll, describe, expect, it } from "@jest/globals";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// GET /saved-meals with the meal filter on a real Postgres. Without the
// filter's fields it answers today's list: the active or archived meals in the
// order the database sorts names in Finnish, then by id.

const figures = (proteinG: number, energyKcal: number) => ({ energyKcal, proteinG, carbsG: 30, fatG: 10 });

type Meal = { id: string; name: string; source: string | null; favourite: boolean };

await describeWithDb("saved meals filter", (suite) => {
  const d = daysApi(suite);
  let user: ApiUser;
  const id = {} as Record<string, string>;

  const list = async (query: Record<string, string> = {}) => {
    const res = await d.api().get(d.v1("/saved-meals")).query(query).set(user.auth);
    expect(res.status).toBe(200);
    return res.body.meals as Meal[];
  };
  const names = (meals: Meal[]) => meals.map((m) => m.name);
  /** Today's read: the user's meals by name in Finnish order, then by id, straight from the table. */
  const todaysIds = async (archived: boolean, of: ApiUser = user) =>
    (
      await suite.client.query(
        `SELECT id FROM saved_meals WHERE user_id = $1 AND deleted_at IS NULL
           AND (archived_at IS NOT NULL) = $2 ORDER BY name COLLATE "fi-x-icu", id`,
        [of.id, archived],
      )
    ).rows.map((r) => r.id as string);

  beforeAll(async () => {
    user = await signUp(suite.client);
    const other = await signUp(suite.client);
    id.bowl = await d.meal(user, figures(42, 640), "Kanakulho", "Wolt");
    id.salad = await d.meal(user, figures(22.3, 420), "Kanasalaatti", "Foodora");
    id.soup = await d.meal(user, figures(30, 380), "Ärtsoppa");
    id.oats = await d.meal(user, figures(12, 380), "Åkerpuuro", "Wolt");
    id.lower = await d.meal(user, figures(22.2, 500), "kanakeitto", "wolt");
    id.twinA = await d.meal(user, figures(30, 500), "Pasta");
    id.twinB = await d.meal(user, figures(30, 500), "Pasta");
    id.old = await d.meal(user, figures(50, 300), "Vanha", "Wolt");
    await d.meal(other, figures(99, 100), "Kanakulho", "Wolt");
    expect(
      (
        await d
          .api()
          .put(d.v1(`/saved-meals/${id.old}/archived`))
          .set(user.auth)
      ).status,
    ).toBe(204);
    for (const fav of [id.salad, id.oats]) {
      expect(
        (
          await d
            .api()
            .put(d.v1(`/saved-meals/${fav}/favourite`))
            .set(user.auth)
        ).status,
      ).toBe(204);
    }
  });

  describe("without the filter", () => {
    it("answers today's list, active and archived, in the database's Finnish name order", async () => {
      expect((await list()).map((m) => m.id)).toEqual(await todaysIds(false));
      expect((await list({ archived: "false" })).map((m) => m.id)).toEqual(await todaysIds(false));
      expect((await list({ archived: "true" })).map((m) => m.id)).toEqual(await todaysIds(true));
      expect(names(await list())).toEqual([
        "kanakeitto",
        "Kanakulho",
        "Kanasalaatti",
        "Pasta",
        "Pasta",
        "Åkerpuuro",
        "Ärtsoppa",
      ]);
    });

    it("keeps the database's order for names ICU counts as one, where the bytes break the tie", async () => {
      const twins = await signUp(suite.client);
      // One name in two Unicode forms. The NFD form's bytes sort first ("A" is 0x41, "Ä" in NFC is 0xC3),
      // and its id sorts last, so the database's order and an order by id disagree.
      const meals = [
        { id: "00000000-0000-4000-8000-000000000001", name: "Äijä".normalize("NFC") },
        { id: "ffffffff-ffff-4fff-bfff-ffffffffffff", name: "Äijä".normalize("NFD") },
      ];
      for (const meal of meals) {
        const res = await d
          .api()
          .post(d.v1("/saved-meals"))
          .set(twins.auth)
          .send({ ...meal, source: null, figures: figures(10, 200) });
        expect(res.status).toBe(201);
      }
      const res = await d.api().get(d.v1("/saved-meals")).set(twins.auth);
      const answered = (res.body.meals as Meal[]).map((m) => m.id);
      expect(answered).toEqual(await todaysIds(false, twins));
      expect(answered).toEqual([meals[1].id, meals[0].id]);
    });

    it("answers the same bytes with sort=name and favourites=false", async () => {
      const plain = await d.api().get(d.v1("/saved-meals")).set(user.auth);
      for (const query of [
        { sort: "name" },
        { favourites: "false" },
        { sort: "name", favourites: "false", archived: "false" },
      ]) {
        expect((await d.api().get(d.v1("/saved-meals")).query(query).set(user.auth)).text).toBe(plain.text);
      }
    });
  });

  describe("with the filter", () => {
    it("finds every word in the name or the source, case and accents folded", async () => {
      expect(names(await list({ q: "kana" }))).toEqual(["kanakeitto", "Kanakulho", "Kanasalaatti"]);
      expect(names(await list({ q: "kana WOLT" }))).toEqual(["kanakeitto", "Kanakulho"]);
      expect(names(await list({ q: "artsoppa" }))).toEqual(["Ärtsoppa"]);
    });

    it("keeps one source, compared exactly once trimmed, as a stored source is", async () => {
      expect(names(await list({ source: "Wolt" }))).toEqual(["Kanakulho", "Åkerpuuro"]);
      expect(names(await list({ source: "  Wolt " }))).toEqual(["Kanakulho", "Åkerpuuro"]);
      expect(names(await list({ source: "Wolt", archived: "true" }))).toEqual(["Vanha"]);
    });

    it("keeps the favourites alone", async () => {
      expect(names(await list({ favourites: "true" }))).toEqual(["Kanasalaatti", "Åkerpuuro"]);
    });

    it("keeps the meals within the bounds per meal, as shown", async () => {
      expect(names(await list({ minProteinG: "22.3" }))).toEqual([
        "Kanakulho",
        "Kanasalaatti",
        "Pasta",
        "Pasta",
        "Ärtsoppa",
      ]);
      expect(names(await list({ minProteinG: "22.3", maxEnergyKcal: "420" }))).toEqual(["Kanasalaatti", "Ärtsoppa"]);
      expect(names(await list({ minEnergyKcal: "600", maxProteinG: "50" }))).toEqual(["Kanakulho"]);
    });

    it("sorts by protein, most first, and by energy, fewest first, ties by name then id", async () => {
      const byProtein = await list({ sort: "protein" });
      expect(names(byProtein)).toEqual([
        "Kanakulho",
        "Pasta",
        "Pasta",
        "Ärtsoppa",
        "Kanasalaatti",
        "kanakeitto",
        "Åkerpuuro",
      ]);
      expect(byProtein.filter((m) => m.name === "Pasta").map((m) => m.id)).toEqual([id.twinA, id.twinB].sort());
      expect(names(await list({ sort: "energy" }))).toEqual([
        "Åkerpuuro",
        "Ärtsoppa",
        "Kanasalaatti",
        "kanakeitto",
        "Pasta",
        "Pasta",
        "Kanakulho",
      ]);
    });

    it("refuses a malformed filter with invalid_request", async () => {
      for (const query of [
        { sort: "lastPutOn" },
        { favourites: "yes" },
        { minProteinG: "-1" },
        { minProteinG: "abc" },
        { source: "" },
        { source: "   " },
        { source: "x".repeat(41) },
      ]) {
        const res = await d.api().get(d.v1("/saved-meals")).query(query).set(user.auth);
        expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
      }
    });
  });
});
