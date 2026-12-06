import { afterAll, beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { randomUUID } from "node:crypto";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, freezeDate, listen, quietConsole } from "./harness.js";
import { call, newRequestKey, recordsOf, writerWithKey, written, type Writer } from "./writeSupport.js";

// set_saved_meal_favourite on a real, migrated Postgres, through a real MCP
// client, on one frozen clock. It makes the screen's change through the
// service PUT and DELETE /saved-meals/:id/favourite call, records each mark
// once, answers unchanged and records nothing for the state the meal already
// has, replays a retry with the meal as it is now, and answers another
// person's meal exactly as one that does not exist. The reads carry the mark
// as the REST reads do.

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();
const NOW = "2026-11-19T10:00:00.000Z"; // noon in Helsinki
const MEAL = { energyKcal: 640, proteinG: 42, carbsG: 60, fatG: 20 };
const RECORDED = "Recorded in the app under this connection's name.";
const UNCHANGED = "Nothing changed. Nothing was recorded.";

await describeWithDb("mcp set_saved_meal_favourite", (suite) => {
  const d = daysApi(suite);
  const api = d.api;
  let server: Awaited<ReturnType<typeof listen>>;
  let w: Writer;
  let client: Client;
  let resetBrake: () => void;

  beforeAll(async () => {
    freezeDate(NOW);
    const { writesPerMinute } = await import("../writeBrake.js");
    resetBrake = () => writesPerMinute.reset();
    server = await listen(suite.app);
    w = await writerWithKey(suite, api);
    client = await connect(server.url, w.key);
  });
  beforeEach(() => resetBrake());
  afterAll(async () => {
    await client?.close();
    await server?.close();
    jest.useRealTimers();
  });

  const records = () => recordsOf(suite, w.user.id);
  const lastRecord = async () => (await records()).at(-1);
  const restMeal = async (id: string) =>
    (
      await api()
        .get(d.v1(`/saved-meals/${id}`))
        .set(w.user.auth)
    ).body;
  const mark = (savedMealId: string, favourite: boolean, requestKey = newRequestKey()) =>
    written(client, "set_saved_meal_favourite", { requestKey, savedMealId, favourite });

  it("marks and unmarks, each recorded once, unchanged for the state it has, and replays with the meal", async () => {
    const mealId = await d.meal(w.user, MEAL, "Chicken bowl");
    const markKey = newRequestKey();
    expect(await mark(mealId, true, markKey)).toMatchObject({ outcome: "changed", note: RECORDED });
    expect(await lastRecord()).toMatchObject({
      action: "saved_meal.favourite_set",
      entityIds: [mealId],
      summary: { entity: "saved_meal", name: "Chicken bowl", changes: [] },
    });
    expect((await restMeal(mealId)).favourite).toBe(true);

    const rows = (await records()).length;
    expect(await mark(mealId, true)).toMatchObject({ outcome: "unchanged", note: UNCHANGED });
    expect(await records()).toHaveLength(rows);

    expect(await mark(mealId, false)).toMatchObject({ outcome: "changed", note: RECORDED });
    expect(await lastRecord()).toMatchObject({
      action: "saved_meal.favourite_unset",
      entityIds: [mealId],
      summary: { entity: "saved_meal", name: "Chicken bowl", changes: [] },
    });
    const after = (await records()).length;
    expect(await mark(mealId, false)).toMatchObject({ outcome: "unchanged", note: UNCHANGED });
    expect(await records()).toHaveLength(after);

    const replayed = await mark(mealId, true, markKey);
    expect(replayed).toMatchObject({ outcome: "replayed", meal: { id: mealId, favourite: false } });
    expect(replayed.meal).toEqual(await restMeal(mealId));
  });

  it("marks an archived meal, which stays archived", async () => {
    const mealId = await d.meal(w.user, MEAL, "Old lunch");
    await api()
      .put(d.v1(`/saved-meals/${mealId}/archived`))
      .set(w.user.auth);
    expect(await mark(mealId, true)).toMatchObject({ outcome: "changed" });
    expect(await restMeal(mealId)).toMatchObject({ archived: true, favourite: true });
  });

  it("answers another person's meal exactly as one that does not exist, and changes and records nothing", async () => {
    const other = await writerWithKey(suite, api);
    const theirs = await d.meal(other.user, MEAL, "Their lunch");
    const mine = (await records()).length;
    const args = (savedMealId: string) => ({ requestKey: newRequestKey(), savedMealId, favourite: true });
    const withTheirs = await call(client, "set_saved_meal_favourite", args(theirs));
    const withMissing = await call(client, "set_saved_meal_favourite", args(randomUUID()));
    expect(withTheirs).toMatchObject({ isError: true, text: expect.stringContaining("(saved_meal_not_found)") });
    expect(withTheirs).toEqual(withMissing);
    expect(await records()).toHaveLength(mine);
    expect(await recordsOf(suite, other.user.id)).toEqual([]);
    expect(
      (
        await api()
          .get(d.v1(`/saved-meals/${theirs}`))
          .set(other.user.auth)
      ).body.favourite,
    ).toBe(false);
  });

  it("answers the mark in list_saved_meals and get_saved_meal as the REST reads do", async () => {
    const mealId = await d.meal(w.user, MEAL, "Starred soup");
    await mark(mealId, true);
    const listed = await written(client, "list_saved_meals", {});
    const rest = await api().get(d.v1("/saved-meals")).set(w.user.auth);
    expect(listed).toEqual(rest.body);
    expect(listed.meals).toContainEqual(expect.objectContaining({ id: mealId, favourite: true }));
    expect(await written(client, "get_saved_meal", { savedMealId: mealId })).toEqual(await restMeal(mealId));
  });
});
