import type { FillProposal, SuggestionList } from "@hovimestari/types";
import { afterAll, beforeAll, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import type { ApiUser } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, freezeDate, listen, quietConsole } from "./harness.js";
import { withKey, type ToolResult } from "./readToolSupport.js";

// The three read tools of the gap under a stored choice of what the list
// leaves out: each answers what its route answers, leftOut included, through
// the same service. No tool takes or changes the choice. The clock is noon in
// Helsinki on Thursday 3 December 2026.

quietConsole();
const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const FRIDAY = "2026-12-04";
const CHOICE = { kinds: ["recipe"], sources: ["Calori"] };

await describeWithDb("mcp read tools with items left out", (suite) => {
  const d = daysApi(suite);
  let server: Awaited<ReturnType<typeof listen>>;
  let user: ApiUser;
  let client: Client;
  const ids = {} as Record<string, string>;

  beforeAll(async () => {
    freezeDate(NOW);
    server = await listen(suite.app);
    const made = await withKey(suite);
    user = made.user;
    await d.targets(user, "2026-09-01", [1900, 2200], [150, 200]);
    ids.calori = await d.meal(user, { energyKcal: 640, proteinG: 48, carbsG: 60, fatG: 20 }, "Kanakulho", "Calori");
    ids.wolt = await d.meal(user, { energyKcal: 430, proteinG: 45, carbsG: 20, fatG: 18 }, "Salaatti", "Wolt");
    ids.plain = await d.meal(user, { energyKcal: 500, proteinG: 40, carbsG: 50, fatG: 15 }, "Kotiruoka");
    const res = await d.api().put(d.v1("/users/me/list-left-out")).set(user.auth).send(CHOICE);
    expect(res.status).toBe(200);
    client = await connect(server.url, made.key);
  });

  afterAll(async () => {
    await client?.close();
    await server?.close();
    jest.useRealTimers();
  });

  async function data(name: string, args: Record<string, unknown>): Promise<unknown> {
    const result = (await client.callTool({ name, arguments: args })) as ToolResult;
    expect(result.isError).toBeFalsy();
    return (JSON.parse(result.content[0].text) as { data: unknown }).data;
  }
  const post = async (path: string, body: object) => {
    const res = await d.api().post(d.v1(path)).set(user.auth).send(body);
    expect(res.status).toBe(200);
    return res.body as unknown;
  };

  it("get_suggestions answers the route, with leftOut and leftOutCount, on a listed day and a past one", async () => {
    const route = (
      await d
        .api()
        .get(d.v1(`/days/${TODAY}/suggestions`))
        .set(user.auth)
    ).body as SuggestionList;
    const list = (await data("get_suggestions", { date: "today" })) as SuggestionList;
    expect(list).toEqual(route);
    expect(list).toMatchObject({ leftOut: CHOICE, leftOutCount: 1 });
    expect(list.suggestions.map((s) => (s.kind === "saved_meal" ? s.meal.id : null)).sort()).toEqual(
      [ids.plain, ids.wolt].sort(),
    );
    expect(await data("get_suggestions", { date: "2026-12-01" })).toMatchObject({ gap: null, leftOut: CHOICE });
  });

  it("propose_fill and get_fill_alternatives answer their routes, with leftOut", async () => {
    const proposed = (await data("propose_fill", { dates: [FRIDAY] })) as FillProposal;
    expect(proposed).toEqual(await post("/fills/propose", { dates: [FRIDAY] }));
    expect(proposed.leftOut).toEqual(CHOICE);
    const items = proposed.days[0].items;
    expect(items.length).toBeGreaterThan(0);
    expect(items.map((i) => (i.kind === "saved_meal" ? i.meal.source : null))).not.toContain("Calori");

    const proposal = items.map((item) => ({ date: FRIDAY, add: item.add }));
    // The library holds saved meals only, so the first item is one.
    const first = items[0];
    if (first.kind !== "saved_meal") throw new Error("expected a saved meal first");
    const body = { date: FRIDAY, proposal, replace: { kind: "saved_meal", id: first.meal.id } };
    const alternatives = await data("get_fill_alternatives", body);
    expect(alternatives).toEqual(await post("/fills/alternatives", body));
    expect(alternatives).toMatchObject({ leftOut: CHOICE });
  });
});
