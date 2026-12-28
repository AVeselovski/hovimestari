import { expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { addDays, daysApi, helsinkiToday } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// A saved meal's optional description on a real Postgres: what a create
// stores, what an edit that leaves it out keeps, where it is answered and
// where it is not, and that it never touches a figure on a day.

const figures = (energyKcal: number) => ({ energyKcal, proteinG: 40, carbsG: 60, fatG: 20 });
const LINES = "Rice and chicken.\n\nKimchi on the side.";

await describeWithDb("saved meal description", (suite) => {
  const d = daysApi(suite);
  const today = helsinkiToday;
  const post = (user: ApiUser, path: string, body: object) => d.api().post(d.v1(path)).set(user.auth).send(body);
  const get = async (user: ApiUser, path: string) => (await d.api().get(d.v1(path)).set(user.auth)).body;
  const put = (user: ApiUser, id: string, body: object) =>
    d
      .api()
      .put(d.v1(`/saved-meals/${id}`))
      .set(user.auth)
      .send(body);
  const edit = { name: "Lounas", source: "Foodie", figures: figures(600) };
  const newMeal = (over: { description?: string | null } = {}) => ({ id: randomUUID(), ...edit, ...over });
  const stored = async (id: string): Promise<string | null> =>
    (await suite.client.query("SELECT description FROM saved_meals WHERE id = $1", [id])).rows[0].description;

  it("is stored trimmed with its line breaks, and left out, null or blank stored as null", async () => {
    const user = await signUp(suite.client);
    const body = newMeal({ description: `  ${LINES}\n ` });
    const res = await post(user, "/saved-meals", body);
    expect([res.status, res.body.description]).toEqual([201, LINES]);
    expect(await stored(body.id)).toBe(LINES);
    for (const none of [{}, { description: null }, { description: " \n " }]) {
      const plain = newMeal(none);
      const made = await post(user, "/saved-meals", plain);
      expect([made.status, made.body.description]).toEqual([201, null]);
      expect(await stored(plain.id)).toBeNull();
    }
  });

  it("takes 500 characters and refuses more on a create, a save and log and an edit, changing nothing", async () => {
    const user = await signUp(suite.client);
    const longest = newMeal({ description: "ä".repeat(500) });
    expect((await post(user, "/saved-meals", longest)).body.description).toHaveLength(500);

    const long = { description: "x".repeat(501) };
    const entry = { id: randomUUID(), date: today(), status: "eaten", count: 1 };
    for (const res of [
      await post(user, "/saved-meals", newMeal(long)),
      await post(user, "/saved-meals/log", { meal: newMeal(long), entry }),
      await put(user, longest.id, { ...edit, ...long }),
    ]) {
      expect([res.status, res.body.code]).toEqual([400, "meal_description_too_long"]);
    }
    expect((await get(user, "/saved-meals")).meals).toHaveLength(1);
    expect(await stored(longest.id)).toBe(longest.description);
  });

  it("stays as it is through an edit that leaves it out, changes with one that sends it, and goes with null or blank", async () => {
    const user = await signUp(suite.client);
    const { id } = (await post(user, "/saved-meals", newMeal({ description: LINES }))).body;
    // What an installed web app from before the field sends: a new name and figures, no description.
    const old = await put(user, id, { ...edit, name: "Bowl", figures: figures(700) });
    expect(old.status).toBe(200);
    expect(old.body).toMatchObject({ name: "Bowl", figures: figures(700), description: LINES });
    expect(await stored(id)).toBe(LINES);

    expect((await put(user, id, { ...edit, description: " Without kimchi " })).body.description).toBe("Without kimchi");
    expect((await put(user, id, { ...edit, description: null })).body.description).toBeNull();
    await put(user, id, { ...edit, description: LINES });
    expect((await put(user, id, { ...edit, description: "  " })).body.description).toBeNull();
    expect(await stored(id)).toBeNull();
  });

  it("is in every answer that carries the whole meal, and in no entry", async () => {
    const user = await signUp(suite.client);
    const meal = newMeal({ description: LINES });
    const log = { meal, entry: { id: randomUUID(), date: today(), status: "eaten", count: 1 } };
    const logged = await post(user, "/saved-meals/log", log);
    expect([logged.status, logged.body.meal.description]).toEqual([201, LINES]);
    expect((await get(user, `/saved-meals/${meal.id}`)).description).toBe(LINES);
    expect((await get(user, "/saved-meals")).meals[0].description).toBe(LINES);
    expect((await get(user, "/log/recents")).items[0].meal.description).toBe(LINES);

    expect(logged.body.entry.savedMeal).toEqual({ id: meal.id, source: "Foodie", archived: false, deleted: false });
    expect(JSON.stringify(await get(user, `/days/${today()}`))).not.toContain("Kimchi");
  });

  it("is the first create's on a repeated create and a repeated save and log, as the source is", async () => {
    const user = await signUp(suite.client);
    const meal = newMeal({ description: LINES });
    const other = { ...meal, source: "Wolt", description: "Other" };
    const first = { source: "Foodie", description: LINES };
    await post(user, "/saved-meals", meal);
    const again = await post(user, "/saved-meals", other);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject(first);
    const entry = { id: randomUUID(), date: today(), status: "eaten", count: 1 };
    expect((await post(user, "/saved-meals/log", { meal: other, entry })).body.meal).toMatchObject(first);
    expect(await stored(meal.id)).toBe(LINES);
  });

  it("is no part of a search", async () => {
    const user = await signUp(suite.client);
    await post(user, "/saved-meals", newMeal({ description: LINES }));
    expect((await get(user, "/saved-meals?q=kimchi")).meals).toEqual([]);
    expect((await get(user, "/saved-meals?q=lounas")).meals).toHaveLength(1);
  });

  /**
   * A meal edited from 600 to 700 kcal, and a copy of an entry from before
   * planned tomorrow. A copy keeps the figures of the entry it copies, so
   * tomorrow holds the meal as it was, at 600.
   */
  async function olderCopy() {
    const user = await signUp(suite.client);
    const { id } = (await post(user, "/saved-meals", newMeal())).body;
    const eaten = await d.added(user, d.mealBody(id, 1));
    await put(user, id, { ...edit, figures: figures(700) });
    const tomorrow = addDays(today(), 1);
    expect((await d.copy(user, tomorrow, [{ sourceId: eaten.id, id: randomUUID() }])).status).toBe(201);
    const kcal = async () =>
      (await d.day(user, tomorrow)).body.entries.map((e: { figures: { energyKcal: number } }) => e.figures.energyKcal);
    expect(await kcal()).toEqual([600]);
    return { user, id, kcal };
  }

  it("edited alone rewrites no planned entry, not even one planned as a copy with older figures", async () => {
    const { user, id, kcal } = await olderCopy();
    const rows = async () =>
      (await suite.client.query("SELECT * FROM entries WHERE user_id = $1 ORDER BY id", [user.id])).rows;
    const before = await rows();
    const res = await put(user, id, { ...edit, figures: figures(700), description: LINES });
    expect(res.body.description).toBe(LINES);
    expect(await rows()).toEqual(before);
    // An edit of the figures still reaches it.
    await put(user, id, { ...edit, figures: figures(750) });
    expect(await kcal()).toEqual([750]);
  });

  it.each([{ source: "Wolt" }, { name: "Bowl" }])(
    "is the one field that reaches no entry: an edit of %j alone gives an older planned copy the meal's figures",
    async (change) => {
      const { user, id, kcal } = await olderCopy();
      expect((await put(user, id, { ...edit, figures: figures(700), ...change })).status).toBe(200);
      expect(await kcal()).toEqual([700]);
    },
  );
});
