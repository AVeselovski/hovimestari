import { afterAll, beforeAll, describe, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import request from "supertest";
import type { ApiUser } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { fakeClock, newEan13, offBody, offStub, stubDeps, type OffStub } from "../../__tests__/support/offStub.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, freezeDate, listen, quietConsole } from "./harness.js";
import { withKey, type ToolResult } from "./readToolSupport.js";

// search_foods with own and list_scanned_foods against the routes that call
// the same services, through a real MCP client and a key made by
// POST /connections, on a frozen clock that each lookup moves on. Lookups go
// to the stand-in for Open Food Facts.

quietConsole();
const START = Date.parse("2026-12-01T08:00:00.000Z");

await describeWithDb("mcp food list tools", (suite) => {
  const d = daysApi(suite);
  const api = () => request(suite.app);
  let server: Awaited<ReturnType<typeof listen>>;
  let client: Client;
  let user: ApiUser;
  let stub: OffStub;
  let now = START;
  const ids = {} as { own: string; screen: string; assistant: string };

  const tick = () => {
    now += 60_000;
    jest.setSystemTime(now);
  };
  const product = async (name: string) => {
    const code = await newEan13();
    stub.answers.set(code, { body: offBody(code, name) });
    return code;
  };
  const call = async (name: string, args: Record<string, unknown> = {}) =>
    (await client.callTool({ name, arguments: args })) as ToolResult;
  async function data(name: string, args: Record<string, unknown> = {}): Promise<unknown> {
    const result = await call(name, args);
    expect(result.isError).toBeFalsy();
    return (JSON.parse(result.content[0].text) as { data: unknown }).data;
  }
  async function route(path: string, query: Record<string, string> = {}): Promise<unknown> {
    const res = await api().get(`/api/v1${path}`).query(query).set(user.auth);
    expect(res.status).toBe(200);
    return res.body;
  }

  beforeAll(async () => {
    freezeDate(START);
    stub = offStub();
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(await stubDeps(stub, fakeClock()));
    server = await listen(suite.app);
    const made = await withKey(suite);
    user = made.user;
    client = await connect(server.url, made.key);
    await d.fineliFood();
    ids.own = await d.ownFood(user, { energyKcal: 120, proteinG: 11, carbsG: 4, fatG: 6 }, "Oma rahka");

    // One product looked up on screen, a typed code, and one by the assistant.
    tick();
    const screen = await api()
      .post("/api/v1/foods/lookup")
      .set(user.auth)
      .send({ barcode: await product("Ruudun rahka") });
    expect(screen.body.result).toBe("found");
    ids.screen = screen.body.food.id;
    tick();
    const assistant = (await data("look_up_barcode", { barcode: await product("Avustajan rahka") })) as {
      food: { id: string };
    };
    ids.assistant = assistant.food.id;
  });

  afterAll(async () => {
    await client?.close();
    await server?.close();
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(undefined);
    jest.useRealTimers();
  });

  describe("search_foods", () => {
    it("with own answers GET /foods/search?own=true, the person's own foods apart", async () => {
      const split = (await data("search_foods", { q: "rahka", own: true })) as {
        foods: { id: string }[];
        own: { id: string }[];
      };
      expect(split).toEqual(await route("/foods/search", { q: "rahka", own: "true" }));
      expect(split.own.map((f) => f.id)).toEqual([ids.own]);
      expect(split.foods.map((f) => f.id)).not.toContain(ids.own);
      expect(split.foods.map((f) => f.id)).toEqual(expect.arrayContaining([ids.screen, ids.assistant]));
    });

    it("without own, or with own false, answers the route's two lists", async () => {
      const plain = await route("/foods/search", { q: "rahka" });
      expect(Object.keys(plain as object)).toEqual(["foods", "near"]);
      expect(await data("search_foods", { q: "rahka" })).toEqual(plain);
      expect(await data("search_foods", { q: "rahka", own: false })).toEqual(plain);
    });

    it("takes own as a boolean only, and says what it does", async () => {
      const refused = await call("search_foods", { q: "rahka", own: "true" });
      expect(refused.isError).toBe(true);
      expect(refused.content[0].text).toContain("Invalid arguments for tool search_foods: own:");
      const { tools } = await client.listTools();
      expect(tools.find((t) => t.name === "search_foods")?.description).toContain(
        "With own true, own lists the person's own foods that match, and foods and near leave them out.",
      );
    });
  });

  describe("list_scanned_foods", () => {
    it("answers GET /foods/scanned, the assistant's lookup and the screen's both counted, newest first", async () => {
      const listed = (await data("list_scanned_foods")) as { foods: { id: string }[] };
      expect(listed).toEqual(await route("/foods/scanned"));
      expect(listed.foods.map((f) => f.id)).toEqual([ids.assistant, ids.screen]);
      expect(await data("list_scanned_foods", { limit: 1 })).toEqual(await route("/foods/scanned", { limit: "1" }));
    });

    it("refuses a limit outside 1 to 20, as the route does", async () => {
      for (const limit of [0, 21]) {
        const refused = await call("list_scanned_foods", { limit });
        expect(refused.isError).toBe(true);
        expect(refused.content[0].text).toContain("Invalid arguments for tool list_scanned_foods: limit:");
      }
      expect((await api().get("/api/v1/foods/scanned").query({ limit: "21" }).set(user.auth)).status).toBe(400);
    });

    it("is described as the products the person or their assistant looked up", async () => {
      const { tools } = await client.listTools();
      const tool = tools.find((t) => t.name === "list_scanned_foods");
      expect(tool?.description).toContain("looked up by barcode, the most recent first");
      expect(tool?.description).toContain("the person or their assistant");
      expect(tool?.annotations).toMatchObject({ readOnlyHint: true, openWorldHint: false });
    });
  });
});
