import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import request from "supertest";
import type { ApiUser } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, listen, quietConsole } from "./harness.js";
import { withKey, type ToolResult } from "./readToolSupport.js";

// list_saved_meals with the meal filter and search_foods with favourites,
// against the routes that call the same services, through a real MCP client
// and a key made by POST /connections. Each tool answers its route's answer,
// with the filter and without it.

quietConsole();

await describeWithDb("mcp list filter tools", (suite) => {
  const d = daysApi(suite);
  const api = () => request(suite.app);
  let server: Awaited<ReturnType<typeof listen>>;
  let client: Client;
  let user: ApiUser;
  const ids = {} as { bowl: string; salad: string; fav: string; plain: string };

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
  const description = async (name: string) => {
    const { tools } = await client.listTools();
    return tools.find((t) => t.name === name)!;
  };

  beforeAll(async () => {
    server = await listen(suite.app);
    const made = await withKey(suite);
    user = made.user;
    client = await connect(server.url, made.key);
    const figures = (proteinG: number, energyKcal: number) => ({ energyKcal, proteinG, carbsG: 30, fatG: 10 });
    ids.bowl = await d.meal(user, figures(42, 640), "Kanakulho", "Wolt");
    ids.salad = await d.meal(user, figures(22, 420), "Kanasalaatti", "Foodora");
    await d.meal(user, figures(12, 380), "Åkerpuuro", "Wolt");
    expect((await api().put(`/api/v1/saved-meals/${ids.salad}/favourite`).set(user.auth)).status).toBe(204);
    const per100g = { energyKcal: 120, proteinG: 11, carbsG: 4, fatG: 6 };
    ids.fav = await d.ownFood(user, per100g, "Suosikkirahka");
    ids.plain = await d.ownFood(user, per100g, "Tavallinen rahka");
    expect((await api().put(`/api/v1/foods/${ids.fav}/favourite`).set(user.auth)).status).toBe(204);
  });

  afterAll(async () => {
    await client?.close();
    await server?.close();
  });

  describe("list_saved_meals", () => {
    it("without a filter answers GET /saved-meals, active and archived", async () => {
      expect(await data("list_saved_meals")).toEqual(await route("/saved-meals"));
      expect(await data("list_saved_meals", { archived: true })).toEqual(
        await route("/saved-meals", { archived: "true" }),
      );
    });

    it("with each filter answers the route with the same filter", async () => {
      const cases: [Record<string, unknown>, Record<string, string>, string[]][] = [
        [{ q: "kana" }, { q: "kana" }, ["Kanakulho", "Kanasalaatti"]],
        [{ source: "Wolt" }, { source: "Wolt" }, ["Kanakulho", "Åkerpuuro"]],
        [{ favourites: true }, { favourites: "true" }, ["Kanasalaatti"]],
        [{ minProteinG: 20, maxEnergyKcal: 500 }, { minProteinG: "20", maxEnergyKcal: "500" }, ["Kanasalaatti"]],
        [{ sort: "protein" }, { sort: "protein" }, ["Kanakulho", "Kanasalaatti", "Åkerpuuro"]],
        [
          { sort: "energy", minEnergyKcal: 400 },
          { sort: "energy", minEnergyKcal: "400" },
          ["Kanasalaatti", "Kanakulho"],
        ],
      ];
      for (const [args, query, names] of cases) {
        const answer = (await data("list_saved_meals", args)) as { meals: { name: string }[] };
        expect(answer).toEqual(await route("/saved-meals", query));
        expect(answer.meals.map((m) => m.name)).toEqual(names);
      }
    });

    it("takes JSON values only, and says what each filter does", async () => {
      const refused = await call("list_saved_meals", { favourites: "true" });
      expect(refused.isError).toBe(true);
      expect(refused.content[0].text).toContain("Invalid arguments for tool list_saved_meals: favourites:");
      expect((await call("list_saved_meals", { sort: "lastPutOn" })).isError).toBe(true);
      const blank = await call("list_saved_meals", { source: "  " });
      expect(blank.isError).toBe(true);
      expect(blank.content[0].text).toContain("Invalid arguments for tool list_saved_meals: source:");
      expect(await data("list_saved_meals", { source: " Wolt " })).toEqual(
        await route("/saved-meals", { source: "Wolt" }),
      );
      const tool = await description("list_saved_meals");
      const props = (tool.inputSchema as { properties: Record<string, { description?: string }> }).properties;
      expect(Object.keys(props).sort()).toEqual(
        [
          "archived",
          "favourites",
          "maxEnergyKcal",
          "maxProteinG",
          "minEnergyKcal",
          "minProteinG",
          "q",
          "sort",
          "source",
        ].sort(),
      );
      for (const prop of Object.values(props)) expect(prop.description).toBeTruthy();
    });
  });

  describe("search_foods", () => {
    it("with favourites answers GET /foods/search?favourites=true, favourites alone in every list", async () => {
      const found = (await data("search_foods", { q: "rahka", favourites: true })) as { foods: { id: string }[] };
      expect(found).toEqual(await route("/foods/search", { q: "rahka", favourites: "true" }));
      expect(found.foods.map((f) => f.id)).toEqual([ids.fav]);
      const split = (await data("search_foods", { q: "rahka", own: true, favourites: true })) as {
        foods: unknown[];
        own: { id: string }[];
      };
      expect(split).toEqual(await route("/foods/search", { q: "rahka", own: "true", favourites: "true" }));
      expect(split.own.map((f) => f.id)).toEqual([ids.fav]);
    });

    it("without favourites, or with favourites false, answers the route's unfiltered answer", async () => {
      const plain = (await route("/foods/search", { q: "rahka" })) as { foods: { id: string }[] };
      expect(plain.foods.map((f) => f.id)).toEqual(expect.arrayContaining([ids.fav, ids.plain]));
      expect(await data("search_foods", { q: "rahka" })).toEqual(plain);
      expect(await data("search_foods", { q: "rahka", favourites: false })).toEqual(plain);
    });

    it("takes favourites as a boolean only, and says what it does", async () => {
      const refused = await call("search_foods", { q: "rahka", favourites: "true" });
      expect(refused.isError).toBe(true);
      expect(refused.content[0].text).toContain("Invalid arguments for tool search_foods: favourites:");
      expect((await description("search_foods")).description).toContain(
        "With favourites true, every list keeps only favourites.",
      );
    });
  });
});
