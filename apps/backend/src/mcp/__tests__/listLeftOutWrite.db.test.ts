import {
  MAX_LEFT_OUT_SOURCES,
  MAX_MEAL_SOURCE_LENGTH,
  type ListLeftOut,
  type SuggestionList,
} from "@hovimestari/types";
import { afterAll, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { sessionApi } from "../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, freezeDate, listen, quietConsole } from "./harness.js";
import { withKey } from "./readToolSupport.js";
import {
  call,
  CONNECTION_NAME,
  newRequestKey,
  recordsOf,
  writerWithKey,
  written,
  type Writer,
} from "./writeSupport.js";

// set_list_left_out on a real Postgres: it stores the whole choice of what
// the gap's list and every fill leave out through the service PUT
// /users/me/list-left-out calls, records what it replaced under the
// connection's name, refuses what the route refuses and answers the stored
// choice as the reads answer it. Each test stores its starting choice
// through the route first, so it runs alone as well as in order.
//
// setListLeftOut is wrapped so a test can hold the tool's call once it holds
// the user's row: the wrapper waits only when a test armed it, and then
// calls the real service. The races run on the real clock, because the lock
// wait polls it, and name no day.

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();
const real = await import("../../services/writes/listLeftOut.js");
let armed: { reached: () => void; release: Promise<void> } | null = null;
jest.unstable_mockModule("../../services/writes/listLeftOut.js", () => ({
  ...real,
  async setListLeftOut(...args: Parameters<typeof real.setListLeftOut>) {
    const pause = armed;
    armed = null;
    if (pause) {
      pause.reached();
      await pause.release;
    }
    return real.setListLeftOut(...args);
  },
}));

/** Holds the next setListLeftOut call before it writes. `atPause` settles once it waits there. */
function holdNextSave() {
  let reached!: () => void;
  let release!: () => void;
  const atPause = new Promise<void>((resolve) => (reached = resolve));
  armed = { reached, release: new Promise<void>((resolve) => (release = resolve)) };
  return { atPause, release };
}

const NOW = "2026-12-03T10:00:00.000Z";
const NOTHING: ListLeftOut = { kinds: [], sources: [] };
const WOLT: ListLeftOut = { kinds: [], sources: ["Wolt"] };
const RECIPES: ListLeftOut = { kinds: ["recipe"], sources: [] };
const CALORI: ListLeftOut = { kinds: [], sources: ["Calori"] };
const FIFTY = Array.from({ length: MAX_LEFT_OUT_SOURCES }, (_, i) => `Source ${String(i).padStart(2, "0")}`);

await describeWithDb("mcp set_list_left_out", (suite) => {
  const d = daysApi(suite);
  const sessions = sessionApi(suite);
  const api = d.api;
  let server: Awaited<ReturnType<typeof listen>>;
  let w: Writer;
  let client: Client;
  let resetBrake: () => void;

  beforeAll(async () => {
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
  });

  const records = () => recordsOf(suite, w.user.id);
  const put = (body: object) => api().put(d.v1("/users/me/list-left-out")).set(w.user.auth).send(body);
  /** Stores `choice` through the route, as the screen saves it. */
  async function leaveOut(choice: ListLeftOut): Promise<void> {
    const res = await put(choice);
    expect([res.status, res.body.listLeftOut]).toEqual([200, choice]);
  }
  const stored = async () => (await api().get(d.v1("/users/me")).set(w.user.auth)).body.listLeftOut as unknown;
  const set = (args: Record<string, unknown>) =>
    call(client, "set_list_left_out", { requestKey: newRequestKey(), ...args });

  describe("on a frozen clock", () => {
    beforeAll(() => freezeDate(NOW));
    afterAll(() => {
      jest.useRealTimers();
    });

    it("stores the choice as the screen stores it, answers it as the reads do, and records it", async () => {
      await leaveOut(NOTHING);
      const requestKey = newRequestKey();
      const args = { requestKey, kinds: ["food", "recipe", "food"], sources: ["Wolt", " Calori ", "Calori"] };
      const data = await written(client, "set_list_left_out", args);
      const choice = { kinds: ["recipe", "food"], sources: ["Calori", "Wolt"] };
      expect(data).toEqual({
        outcome: "changed",
        leftOut: choice,
        note: "Recorded in the app under this connection's name.",
      });
      expect(await stored()).toEqual(choice);
      const list = (await written(client, "get_suggestions", { date: "today" })) as SuggestionList;
      expect(list.leftOut).toEqual(data.leftOut);
      expect((await records()).at(-1)).toEqual({
        action: "list_left_out.set",
        entityIds: [w.user.id],
        requestKey,
        connectionId: w.connectionId,
        connectionName: CONNECTION_NAME,
        summary: { entity: "list_left_out", before: NOTHING, after: choice },
      });

      // A retry answers the choice as it is now, and writes nothing more.
      const rows = (await records()).length;
      await leaveOut(WOLT);
      expect(await written(client, "set_list_left_out", args)).toMatchObject({ outcome: "replayed", leftOut: WOLT });
      expect(await records()).toHaveLength(rows);
    });

    it("writes and records nothing for the choice already stored", async () => {
      await leaveOut(WOLT);
      const rows = (await records()).length;
      expect(
        await written(client, "set_list_left_out", { requestKey: newRequestKey(), kinds: [], sources: [" Wolt"] }),
      ).toEqual({ outcome: "unchanged", leftOut: WOLT, note: "Nothing changed. Nothing was recorded." });
      expect(await records()).toHaveLength(rows);
    });

    it("lists everything again with no kinds and no sources, and records what it replaced", async () => {
      await leaveOut(WOLT);
      const data = await written(client, "set_list_left_out", { requestKey: newRequestKey(), kinds: [], sources: [] });
      expect(data).toMatchObject({ outcome: "changed", leftOut: NOTHING });
      expect(await stored()).toEqual(NOTHING);
      expect((await records()).at(-1)?.summary).toEqual({ entity: "list_left_out", before: WOLT, after: NOTHING });
    });

    it("takes the route's limits at their edges: 50 sources with no kind, 40 characters, a repeat not counted", async () => {
      await leaveOut(NOTHING);
      const full = await written(client, "set_list_left_out", {
        requestKey: newRequestKey(),
        kinds: [],
        sources: [...FIFTY, FIFTY[0]],
      });
      expect(full.leftOut).toEqual({ kinds: [], sources: FIFTY });
      const longest = "x".repeat(MAX_MEAL_SOURCE_LENGTH);
      const edge = await written(client, "set_list_left_out", {
        requestKey: newRequestKey(),
        kinds: [],
        sources: [longest],
      });
      expect(edge.leftOut).toEqual({ kinds: [], sources: [longest] });
    });

    it("keeps sources that differ only in case as two, since a source matches exactly as written", async () => {
      await leaveOut(NOTHING);
      const data = await written(client, "set_list_left_out", {
        requestKey: newRequestKey(),
        kinds: [],
        sources: ["Calori", "calori"],
      });
      expect(data.leftOut.sources).toHaveLength(2);
      expect([...data.leftOut.sources].sort()).toEqual(["Calori", "calori"]);
      expect(await stored()).toEqual(data.leftOut);
    });

    it("refuses what the route refuses, and records and stores nothing", async () => {
      await leaveOut(CALORI);
      const rows = (await records()).length;
      const refusals: Record<string, unknown>[] = [
        { kinds: [], sources: [...FIFTY, "Source 50"] },
        { kinds: [], sources: ["   "] },
        { kinds: [], sources: ["x".repeat(MAX_MEAL_SOURCE_LENGTH + 1)] },
      ];
      for (const body of refusals) {
        const refused = await set(body);
        expect([refused.isError, refused.text]).toEqual([true, expect.stringMatching(/invalid_request/)]);
        expect((await put(body)).body.code).toBe("invalid_request");
      }
      // A kind the list does not hold, and a choice without its sources, are refused by the tool's input, as by the route.
      for (const body of [{ kinds: ["estimate"], sources: [] }, { kinds: [] }]) {
        expect(await set(body)).toMatchObject({
          isError: true,
          text: expect.stringContaining("Input validation error"),
        });
        expect((await put(body)).status).toBe(400);
      }
      expect(await records()).toHaveLength(rows);
      expect(await stored()).toEqual(CALORI);
    });

    it("says in its description that sources match as written, and names the read that lists them", async () => {
      const { tools } = await client.listTools();
      const tool = tools.find((t) => t.name === "set_list_left_out");
      expect(tool?.description).toContain("list_saved_meals");
      expect(tool?.description).toContain("exactly as written");
      expect(tool?.description).toContain("get_suggestions, propose_fill and get_fill_alternatives");
      expect(tool?.annotations).toMatchObject({ destructiveHint: true });
    });
  });

  describe("at once, on the real clock", () => {
    it("makes a screen save wait, so the record's before is what the assistant replaced and both land", async () => {
      await leaveOut(WOLT);
      const hold = holdNextSave();
      const assistant = set({ kinds: ["recipe"], sources: [] });
      await hold.atPause;
      // Supertest sends on then(), so start it now.
      const screen = put(CALORI).then((res) => res);
      const waited = await sessions.queuedOnLock(1);
      hold.release();
      const [answer, saved] = await Promise.all([assistant, screen]);

      expect(waited).toBe(1);
      expect(answer.data).toMatchObject({ outcome: "changed", leftOut: RECIPES });
      expect((await records()).at(-1)?.summary).toEqual({ entity: "list_left_out", before: WOLT, after: RECIPES });
      // The screen's save waited for the assistant's, and landed after it.
      expect([saved.status, saved.body.listLeftOut]).toEqual([200, CALORI]);
      expect(await stored()).toEqual(CALORI);
    });

    it("lets two calls at once both finish, the second recording the first's choice as its before", async () => {
      await leaveOut(WOLT);
      const hold = holdNextSave();
      const first = set({ kinds: ["recipe"], sources: [] });
      await hold.atPause;
      const second = set({ kinds: [], sources: ["Calori"] });
      const waited = await sessions.queuedOnLock(1);
      hold.release();
      const answers = await Promise.all([first, second]);

      expect(waited).toBe(1);
      expect(answers.map((a) => a.data?.outcome)).toEqual(["changed", "changed"]);
      expect((await records()).slice(-2).map((r) => r.summary)).toEqual([
        { entity: "list_left_out", before: WOLT, after: RECIPES },
        { entity: "list_left_out", before: RECIPES, after: CALORI },
      ]);
      expect(await stored()).toEqual(CALORI);
    });
  });

  describe("a read key", () => {
    let reader: Client;
    beforeAll(async () => {
      reader = await connect(server.url, (await withKey(suite)).key);
    });
    afterAll(async () => {
      await reader?.close();
    });

    it("is not offered the tool, and a direct call is refused", async () => {
      expect((await reader.listTools()).tools.map((t) => t.name)).not.toContain("set_list_left_out");
      const result = await reader
        .callTool({ name: "set_list_left_out", arguments: { requestKey: newRequestKey(), kinds: [], sources: [] } })
        .catch((e: unknown) => e);
      const said =
        result instanceof Error ? result.message : (result as { content: { text: string }[] }).content[0].text;
      expect(said).toContain("Tool set_list_left_out not found");
    });
  });
});
