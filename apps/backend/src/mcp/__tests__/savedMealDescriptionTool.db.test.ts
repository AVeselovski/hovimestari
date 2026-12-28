import { afterAll, beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, freezeDate, listen, quietConsole } from "./harness.js";
import { call, newRequestKey, recordsOf, writerWithKey, written, type Writer } from "./writeSupport.js";

// A saved meal's description through a connected assistant, on a real
// Postgres and a real MCP client: create_saved_meal and update_saved_meal
// take it, the reads give it as REST does, and the record names it as a
// changed field. An edit that leaves it out keeps it.

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();
const MEAL = { energyKcal: 650, proteinG: 42, carbsG: 70, fatG: 20 };
const LINES = "Rice and chicken.\nKimchi on the side.";

await describeWithDb("mcp saved meal description", (suite) => {
  const d = daysApi(suite);
  let server: Awaited<ReturnType<typeof listen>>;
  let w: Writer;
  let client: Client;
  let resetBrake: () => void;

  beforeAll(async () => {
    freezeDate("2026-11-19T10:00:00.000Z"); // noon in Helsinki
    const { writesPerMinute } = await import("../writeBrake.js");
    resetBrake = () => writesPerMinute.reset();
    server = await listen(suite.app);
    w = await writerWithKey(suite, d.api);
    client = await connect(server.url, w.key);
  });
  beforeEach(() => resetBrake());
  afterAll(async () => {
    await client?.close();
    await server?.close();
    jest.useRealTimers();
  });

  const records = () => recordsOf(suite, w.user.id);
  const lastChanges = async () =>
    (await records()).at(-1)?.summary.changes as { field: string; from: unknown; to: unknown }[];
  const rest = async (path: string) => (await d.api().get(d.v1(path)).set(w.user.auth)).body;
  const create = async (over: object = {}) => {
    const args = { requestKey: newRequestKey(), name: "Bowl", source: "Wolt", figures: MEAL, ...over };
    return { args, data: await written(client, "create_saved_meal", args) };
  };
  const update = (savedMealId: string, over: object) =>
    written(client, "update_saved_meal", {
      requestKey: newRequestKey(),
      savedMealId,
      name: "Bowl",
      source: "Wolt",
      figures: MEAL,
      ...over,
    });

  it("is saved with a new meal, recorded, replayed, and read as REST reads it", async () => {
    const { args, data } = await create({ description: ` ${LINES} ` });
    expect(data.meal.description).toBe(LINES);
    expect(await lastChanges()).toEqual([
      { field: "source", from: null, to: "Wolt" },
      { field: "description", from: null, to: LINES },
      { field: "figures", from: null, to: MEAL },
    ]);
    expect(await written(client, "create_saved_meal", args)).toMatchObject({ outcome: "replayed", meal: data.meal });

    const id = data.meal.id as string;
    expect(await written(client, "get_saved_meal", { savedMealId: id })).toMatchObject({ id, description: LINES });
    const listed = (await written(client, "list_saved_meals", {})).meals;
    expect(listed).toEqual((await rest("/saved-meals")).meals);
    expect(listed.find((m: { id: string }) => m.id === id).description).toBe(LINES);
  });

  it("left out of a new meal leaves the call's hash as it was before the field, so a retry across a deploy replays", async () => {
    const { requestHashOf } = await import("../../services/writes/changeRecord.js");
    const { args, data } = await create();
    const hashOf = async () =>
      (await suite.client.query("SELECT request_hash FROM assistant_changes WHERE request_key = $1", [args.requestKey]))
        .rows[0].request_hash as string;
    // What the server without the field hashed: every argument the tool then had.
    const before = { name: "Bowl", source: "Wolt", figures: MEAL };
    expect(await hashOf()).toBe(requestHashOf("create_saved_meal", before));
    expect(await written(client, "create_saved_meal", args)).toMatchObject({ outcome: "replayed", meal: data.meal });
  });

  it("left out of a new meal is none, and the record does not name it", async () => {
    const { data } = await create();
    expect(data.meal.description).toBeNull();
    expect((await lastChanges()).map((c) => c.field)).toEqual(["source", "figures"]);
  });

  it("left out of an edit stays, and only null or blank removes it", async () => {
    const { data } = await create({ description: LINES });
    const id = data.meal.id as string;
    const renamed = await update(id, { name: "Big bowl" });
    expect(renamed.meal).toMatchObject({ name: "Big bowl", description: LINES });
    expect(await lastChanges()).toEqual([{ field: "name", from: "Bowl", to: "Big bowl" }]);

    const reworded = await update(id, { name: "Big bowl", description: "Rice" });
    expect(reworded.meal.description).toBe("Rice");
    expect(await lastChanges()).toEqual([{ field: "description", from: LINES, to: "Rice" }]);

    const rows = (await records()).length;
    expect(await update(id, { name: "Big bowl", description: " Rice " })).toMatchObject({ outcome: "unchanged" });
    expect(await records()).toHaveLength(rows);

    expect((await update(id, { name: "Big bowl", description: null })).meal.description).toBeNull();
    expect(await lastChanges()).toEqual([{ field: "description", from: "Rice", to: null }]);
    await update(id, { name: "Big bowl", description: LINES });
    expect((await update(id, { name: "Big bowl", description: "  " })).meal.description).toBeNull();
  });

  it("past 500 characters is refused by its field's name, and nothing is saved or recorded", async () => {
    const [rows, meals] = [(await records()).length, (await rest("/saved-meals")).meals.length];
    const res = await call(client, "create_saved_meal", {
      requestKey: newRequestKey(),
      name: "Bowl",
      figures: MEAL,
      description: "x".repeat(501),
    });
    expect(res.isError).toBe(true);
    expect(res.text).toContain("description");
    expect([(await records()).length, (await rest("/saved-meals")).meals.length]).toEqual([rows, meals]);
  });
});
