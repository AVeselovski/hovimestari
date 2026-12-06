import { expect, it } from "@jest/globals";
import { randomUUID } from "node:crypto";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { recordsOf } from "../../mcp/__tests__/writeSupport.js";

// A saved meal's favourite on a real Postgres: PUT and DELETE
// /saved-meals/:id/favourite, as a recipe's favourite works. Each answers 204,
// also when the meal already is so. Another user's meal answers as a missing
// one. An archived meal can be marked. The reads carry the mark, and the list
// keeps its order by name.

const MEAL = { energyKcal: 640, proteinG: 42, carbsG: 60, fatG: 20 };

await describeWithDb("saved meal favourite", (suite) => {
  const d = daysApi(suite);
  const mark = (user: ApiUser, id: string, on: boolean) =>
    (on ? d.api().put(d.v1(`/saved-meals/${id}/favourite`)) : d.api().delete(d.v1(`/saved-meals/${id}/favourite`))).set(
      user.auth,
    );
  const get = async (user: ApiUser, id: string) =>
    (
      await d
        .api()
        .get(d.v1(`/saved-meals/${id}`))
        .set(user.auth)
    ).body;
  const list = async (user: ApiUser, archived = false) =>
    (
      await d
        .api()
        .get(d.v1("/saved-meals"))
        .query({ archived: String(archived) })
        .set(user.auth)
    ).body.meals as { name: string; favourite: boolean }[];
  const markedAt = async (id: string) =>
    (await suite.client.query("SELECT favourite_at FROM saved_meals WHERE id = $1", [id])).rows[0]
      .favourite_at as Date | null;

  it("marks and unmarks a meal with 204 both ways, each idempotent, and the first mark keeps its time", async () => {
    const user = await signUp(suite.client);
    const id = await d.meal(user, MEAL, "Chicken bowl");
    expect((await get(user, id)).favourite).toBe(false);

    expect((await mark(user, id, true)).status).toBe(204);
    expect((await get(user, id)).favourite).toBe(true);
    const first = await markedAt(id);
    expect(first).not.toBeNull();
    expect((await mark(user, id, true)).status).toBe(204);
    expect(await markedAt(id)).toEqual(first);

    expect((await mark(user, id, false)).status).toBe(204);
    expect((await get(user, id)).favourite).toBe(false);
    expect((await mark(user, id, false)).status).toBe(204);
    expect(await markedAt(id)).toBeNull();
  });

  it("answers another user's meal, a missing one, a deleted one and a malformed id 404 saved_meal_not_found, and changes nothing", async () => {
    const user = await signUp(suite.client);
    const other = await signUp(suite.client);
    const theirs = await d.meal(other, MEAL, "Theirs");
    const gone = await d.meal(user, MEAL, "Gone");
    expect(
      (
        await d
          .api()
          .delete(d.v1(`/saved-meals/${gone}`))
          .set(user.auth)
      ).status,
    ).toBe(204);
    for (const id of [theirs, randomUUID(), gone, "not-a-uuid"]) {
      for (const on of [true, false]) {
        const res = await mark(user, id, on);
        expect([id, on, res.status, res.body.code]).toEqual([id, on, 404, "saved_meal_not_found"]);
      }
    }
    expect((await get(other, theirs)).favourite).toBe(false);
  });

  it("marks an archived meal, which keeps it archived and shows the mark among the archived meals", async () => {
    const user = await signUp(suite.client);
    const id = await d.meal(user, MEAL, "Old lunch");
    await d
      .api()
      .put(d.v1(`/saved-meals/${id}/archived`))
      .set(user.auth);
    expect((await mark(user, id, true)).status).toBe(204);
    expect(await get(user, id)).toMatchObject({ archived: true, favourite: true });
    expect(await list(user, true)).toEqual([expect.objectContaining({ name: "Old lunch", favourite: true })]);
  });

  it("lists every meal with its mark, still in order by name", async () => {
    const user = await signUp(suite.client);
    const ids = new Map<string, string>();
    for (const name of ["Öljykala", "Aamupuuro", "Kanakulho"]) ids.set(name, await d.meal(user, MEAL, name));
    await mark(user, ids.get("Öljykala")!, true);
    expect((await list(user)).map((m) => [m.name, m.favourite])).toEqual([
      ["Aamupuuro", false],
      ["Kanakulho", false],
      ["Öljykala", true],
    ]);
  });

  it("carries the mark on the meal's recent item", async () => {
    const user = await signUp(suite.client);
    const id = await d.meal(user, MEAL, "Chicken bowl");
    expect((await d.add(user, d.mealBody(id, 1))).status).toBe(201);
    await mark(user, id, true);
    const recents = await d.api().get(d.v1("/log/recents")).set(user.auth);
    expect(recents.body.items).toEqual([
      expect.objectContaining({ kind: "saved_meal", meal: expect.objectContaining({ id, favourite: true }) }),
    ]);
  });

  it("records nothing when the screen marks a meal", async () => {
    const user = await signUp(suite.client);
    const id = await d.meal(user, MEAL, "Chicken bowl");
    expect((await mark(user, id, true)).status).toBe(204);
    expect((await get(user, id)).favourite).toBe(true);
    expect((await mark(user, id, false)).status).toBe(204);
    expect(await recordsOf(suite, user.id)).toEqual([]);
  });
});
