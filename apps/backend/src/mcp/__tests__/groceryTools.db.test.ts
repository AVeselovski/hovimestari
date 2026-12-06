import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { addDays, daysApi } from "../../__tests__/support/daysApi.js";
import { groceriesApi } from "../../__tests__/support/groceriesApi.js";
import { recipesApi } from "../../__tests__/support/recipesApi.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, freezeDate, listen, quietConsole } from "./harness.js";
import { call, newRequestKey, recordsOf, writerWithKey, written, type Writer } from "./writeSupport.js";

// ---------------------------------------------------------------------------
// The grocery list tools on a real, migrated Postgres, through a real MCP
// client and a read-and-write key, on one frozen clock. get_grocery_list
// answers what GET /groceries answers, with each recipe's and each line's
// `seen` written out beside it. Every write goes through the screen's
// service, answers the list as get_grocery_list reads it, and leaves one
// record row whose summary is what the list shows differently after it, or
// none when it shows nothing new. A retry with the same key replays, and a
// list that changed meanwhile is refused.
// ---------------------------------------------------------------------------

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();

const NOW = "2026-12-07T10:00:00.000Z"; // Monday, noon in Helsinki
const TODAY = "2026-12-07";
const PER_100G = { energyKcal: 40, proteinG: 1, carbsG: 9, fatG: 0 };
const RECORDED = "Recorded in the app under this connection's name.";
const UNCHANGED = "Nothing changed. Nothing was recorded.";
const LIST_CHANGED = "(grocery_list_changed)";

/* eslint-disable @typescript-eslint/no-explicit-any -- the suite reads untyped JSON from both sides. */
type Json = any;

/** GET /groceries as an assistant should read it, written out here so it cannot agree with the tool by construction. */
function restAsRead(body: Json): Json {
  if (!body.list) return body;
  const days = { from: body.list.from, to: body.list.to };
  const line = ({ sources, ...rest }: Json) => ({
    ...rest,
    seen: { ...days, recipes: sources.map((s: Json) => ({ recipeId: s.id, amounts: s.amounts })) },
  });
  return {
    ...body,
    recipes: body.recipes.map((r: Json) => ({ ...r, seen: { planned: r.planned, ...days } })),
    aisles: body.aisles.map((a: Json) => ({ aisle: a.aisle, lines: a.lines.map(line) })),
    leftOff: body.leftOff.map(line),
  };
}
/* eslint-enable @typescript-eslint/no-explicit-any */

await describeWithDb("mcp grocery tools", (suite) => {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const g = groceriesApi(d, r);
  let server: Awaited<ReturnType<typeof listen>>;
  let resetBrake: () => void;
  let w: Writer;
  let client: Client;

  beforeAll(async () => {
    freezeDate(NOW);
    const { writesPerMinute } = await import("../writeBrake.js");
    resetBrake = () => writesPerMinute.reset();
    server = await listen(suite.app);
  });
  // A person of their own for each test, so no list carries over.
  beforeEach(async () => {
    resetBrake();
    w = await writerWithKey(suite, d.api);
    client = await connect(server.url, w.key);
  });
  afterEach(async () => {
    await client?.close();
  });
  afterAll(async () => {
    await server?.close();
    jest.useRealTimers();
  });

  const records = () => recordsOf(suite, w.user.id);
  const rest = async () => restAsRead((await g.get(w.user)).body);
  const read = async () => written(client, "get_grocery_list", {});
  const write = (name: string, args: Record<string, unknown>) =>
    written(client, name, { requestKey: newRequestKey(), ...args });
  const lineNamed = (list: Json, name: string): Json =>
    [...list.aisles.flatMap((a: Json) => a.lines), ...list.leftOff].find((l: Json) => l.name === name);

  /** Sipuli in Chili con carne, 300 g for 4 servings planned today, and the list over the week from today. */
  async function onionList() {
    const onion = await d.ownFood(w.user, PER_100G, "Sipuli");
    const chili = await g.planned(w.user, onion);
    const listId = await g.started(w.user);
    return { onion, chili, listId };
  }

  describe("get_grocery_list", () => {
    it("answers no list with the days a new one starts on, as GET /groceries does", async () => {
      const list = await read();
      expect(list).toEqual(await rest());
      expect(list).toMatchObject({ list: null, today: TODAY, suggested: { from: TODAY, to: addDays(TODAY, 6) } });
    });

    it("answers the route's list, each recipe and line with the seen a write sends back", async () => {
      const { onion, chili, listId } = await onionList();
      const list = await read();
      expect(list).toEqual(await rest());
      const days = { from: TODAY, to: addDays(TODAY, 6) };
      expect(list.list).toEqual({ id: listId, ...days });
      expect(list.recipes[0]).toMatchObject({ recipe: { id: chili.id }, seen: { planned: 4, ...days } });
      const sipuli = lineNamed(list, "Sipuli");
      expect(sipuli).not.toHaveProperty("sources");
      expect(sipuli).toMatchObject({ key: `f:${onion}`, seen: { ...days, recipes: [{ recipeId: chili.id }] } });
    });
  });

  describe("set_grocery_days", () => {
    it("starts a list when there is none, under an id the app makes, and records it", async () => {
      const answer = await write("set_grocery_days", { listId: null, from: "today", to: addDays(TODAY, 6) });
      expect(answer).toMatchObject({ outcome: "created", note: RECORDED });
      expect(answer.groceries).toEqual(await rest());
      const { id, ...days } = answer.groceries.list;
      expect(days).toEqual({ from: TODAY, to: addDays(TODAY, 6) });
      expect(await records()).toEqual([
        expect.objectContaining({
          action: "grocery_list.days_set",
          entityIds: [id],
          summary: { entity: "grocery_list", change: "days", days, before: null, started: true },
        }),
      ]);
    });

    it("moves the list to days it shares one with, keeps its id and its ticks, and answers the days now in force", async () => {
      const { onion, listId } = await onionList();
      const sipuli = lineNamed(await read(), "Sipuli");
      await write("tick_grocery_lines", { listId, ticked: true, lines: [{ key: sipuli.key, seen: sipuli.seen }] });
      const moved = await write("set_grocery_days", { listId, from: TODAY, to: addDays(TODAY, 9) });
      expect(moved.outcome).toBe("changed");
      expect(moved.groceries.list).toEqual({ id: listId, from: TODAY, to: addDays(TODAY, 9) });
      expect(lineNamed(moved.groceries, "Sipuli")).toMatchObject({ key: `f:${onion}`, ticked: true });
      expect((await records()).at(-1)?.summary).toEqual({
        entity: "grocery_list",
        change: "days",
        days: { from: TODAY, to: addDays(TODAY, 9) },
        before: { from: TODAY, to: addDays(TODAY, 6) },
        started: false,
      });
    });

    it("starts a new list in place of one whose days it shares none with, and says so in the record", async () => {
      const { listId } = await onionList();
      const replaced = await write("set_grocery_days", { listId, from: addDays(TODAY, 7), to: addDays(TODAY, 13) });
      expect(replaced.outcome).toBe("created");
      expect(replaced.groceries.list.id).not.toBe(listId);
      expect(replaced.groceries.recipes).toEqual([]);
      expect((await records()).at(-1)?.summary).toMatchObject({ before: { from: TODAY }, started: true });
    });

    it("records nothing for the days the list already has", async () => {
      const { listId } = await onionList();
      const same = await write("set_grocery_days", { listId, from: TODAY, to: addDays(TODAY, 6) });
      expect([same.outcome, same.note]).toEqual(["unchanged", UNCHANGED]);
      expect(await records()).toEqual([]);
    });

    it("refuses a list id that is no longer the list, and null while there is one, and records nothing", async () => {
      const { listId } = await onionList();
      const stale = await call(client, "set_grocery_days", {
        requestKey: newRequestKey(),
        listId: "00000000-0000-4000-8000-000000000001",
        from: TODAY,
        to: TODAY,
      });
      expect([stale.isError, stale.text]).toEqual([true, expect.stringContaining(LIST_CHANGED)]);
      const none = await call(client, "set_grocery_days", {
        requestKey: newRequestKey(),
        listId: null,
        from: TODAY,
        to: TODAY,
      });
      expect(none.text).toContain(LIST_CHANGED);
      expect((await rest()).list.id).toBe(listId);
      expect(await records()).toEqual([]);
    });

    it("lets two first lists started at once make one list, under the user's lock", async () => {
      const both = await Promise.all(
        [6, 9].map((n) =>
          call(client, "set_grocery_days", {
            requestKey: newRequestKey(),
            listId: null,
            from: TODAY,
            to: addDays(TODAY, n),
          }),
        ),
      );
      expect(both.map((b) => b.isError).sort()).toEqual([false, true]);
      expect(both.find((b) => b.isError)?.text).toContain(LIST_CHANGED);
      expect((await records()).map((row) => row.action)).toEqual(["grocery_list.days_set"]);
    });

    it("answers a retry with the list as it is now and writes nothing new", async () => {
      const args = { requestKey: newRequestKey(), listId: null, from: TODAY, to: addDays(TODAY, 6) };
      const first = await written(client, "set_grocery_days", args);
      const again = await written(client, "set_grocery_days", args);
      expect(again).toMatchObject({ outcome: "replayed", groceries: first.groceries });
      expect(await records()).toHaveLength(1);
    });
  });

  describe("set_grocery_batches", () => {
    it("sets a recipe's batches against what it saw, records from and to, and nothing for the count in use", async () => {
      const { chili, listId } = await onionList();
      const recipe = (await read()).recipes[0];
      const answer = await write("set_grocery_batches", { listId, recipeId: chili.id, batches: 3, seen: recipe.seen });
      expect(answer.groceries).toEqual(await rest());
      expect(answer.groceries.recipes[0]).toMatchObject({ batches: 3, buys: 12 });
      expect((await records()).at(-1)).toMatchObject({
        action: "grocery_list.batches_set",
        entityIds: [listId],
        summary: { entity: "grocery_list", change: "batches", recipeName: "Chili con carne", from: 1, to: 3 },
      });
      const again = await write("set_grocery_batches", { listId, recipeId: chili.id, batches: 3, seen: recipe.seen });
      expect(again.outcome).toBe("unchanged");
      expect(await records()).toHaveLength(1);
    });
  });

  describe("tick_grocery_lines", () => {
    it("ticks and unticks by key, records the lines by name, and records nothing for a line already so", async () => {
      const { listId } = await onionList();
      const sipuli = lineNamed(await read(), "Sipuli");
      const tick = { key: sipuli.key, seen: sipuli.seen };
      const ticked = await write("tick_grocery_lines", { listId, ticked: true, lines: [tick] });
      expect(ticked.groceries).toEqual(await rest());
      expect(lineNamed(ticked.groceries, "Sipuli").ticked).toBe(true);
      expect((await write("tick_grocery_lines", { listId, ticked: true, lines: [tick] })).outcome).toBe("unchanged");
      await write("tick_grocery_lines", { listId, ticked: false, lines: [{ key: sipuli.key }] });
      expect((await records()).map((row) => row.summary)).toEqual([
        { entity: "grocery_list", change: "ticks", ticked: true, lines: ["Sipuli"] },
        { entity: "grocery_list", change: "ticks", ticked: false, lines: ["Sipuli"] },
      ]);
    });

    it("brings a removed line back ticked, and records the tick", async () => {
      const { listId } = await onionList();
      const sipuli = lineNamed(await read(), "Sipuli");
      const lines = [{ key: sipuli.key, seen: sipuli.seen }];
      await write("remove_grocery_lines", { listId, lines });
      expect(lineNamed(await read(), "Sipuli")).toBeUndefined();
      // The person removed it on the phone while the assistant held its read: a tick brings it back.
      const ticked = await write("tick_grocery_lines", { listId, ticked: true, lines });
      expect([ticked.outcome, lineNamed(ticked.groceries, "Sipuli")?.ticked]).toEqual(["changed", true]);
      expect((await records()).at(-1)?.summary).toEqual({
        entity: "grocery_list",
        change: "ticks",
        ticked: true,
        lines: ["Sipuli"],
      });
    });

    it("keeps the tick of a line the list shows ticked, so a tick with another seen stores nothing", async () => {
      const { onion, listId } = await onionList();
      const sipuli = lineNamed(await read(), "Sipuli");
      await write("tick_grocery_lines", { listId, ticked: true, lines: [{ key: sipuli.key, seen: sipuli.seen }] });
      const stored = async () =>
        (await suite.client.query("SELECT seen FROM grocery_marks WHERE key = $1", [`f:${onion}`])).rows[0].seen;
      const kept = await stored();
      const more = {
        ...sipuli.seen,
        recipes: sipuli.seen.recipes.map((s: Json) => ({ ...s, amounts: [{ unit: "g", steps: 9000 }] })),
      };
      const again = await write("tick_grocery_lines", {
        listId,
        ticked: true,
        lines: [{ key: sipuli.key, seen: more }],
      });
      expect(again.outcome).toBe("unchanged");
      expect(await stored()).toEqual(kept);
      expect(await records()).toHaveLength(1);
    });

    it("records a lapsed tick sent again with what the list shows now", async () => {
      const { onion, listId } = await onionList();
      const first = lineNamed(await read(), "Sipuli");
      await write("tick_grocery_lines", { listId, ticked: true, lines: [{ key: first.key, seen: first.seen }] });
      // Lohikeitto adds 150 g of onion: the tick no longer covers the plan.
      await g.planned(w.user, onion, { grams: 150, name: "Lohikeitto" });
      const lapsed = lineNamed(await read(), "Sipuli");
      expect(lapsed.ticked).toBe(false);
      const again = await write("tick_grocery_lines", {
        listId,
        ticked: true,
        lines: [{ key: lapsed.key, seen: lapsed.seen }],
      });
      expect([again.outcome, lineNamed(again.groceries, "Sipuli").ticked]).toEqual(["changed", true]);
      expect((await records()).map((row) => row.summary)).toEqual([
        { entity: "grocery_list", change: "ticks", ticked: true, lines: ["Sipuli"] },
        { entity: "grocery_list", change: "ticks", ticked: true, lines: ["Sipuli"] },
      ]);
    });

    it("records a tick on a seen the plan has outgrown, which lapses at once and asks for more, and only that line", async () => {
      const { onion, listId } = await onionList();
      const read1 = await read();
      const [sipuli, salt] = ["Sipuli", "Salt"].map((name) => lineNamed(read1, name));
      await write("tick_grocery_lines", { listId, ticked: true, lines: [{ key: salt.key, seen: salt.seen }] });
      // Lohikeitto adds 150 g of onion between the assistant's read and its tick.
      await g.planned(w.user, onion, { grams: 150, name: "Lohikeitto" });
      expect(lineNamed(await read(), "Sipuli")).toMatchObject({ ticked: false, more: null });
      const ticked = await write("tick_grocery_lines", {
        listId,
        ticked: true,
        lines: [sipuli, salt].map((l: Json) => ({ key: l.key, seen: l.seen })),
      });
      expect(ticked.outcome).toBe("changed");
      expect(ticked.groceries).toEqual(await rest());
      const shown = { ticked: false, more: { amounts: [expect.objectContaining({ unit: "g", steps: 1500 })] } };
      expect(lineNamed(await read(), "Sipuli")).toMatchObject(shown);
      expect(lineNamed(await read(), "Salt")).toMatchObject({ ticked: true, more: null });
      expect((await records()).at(-1)).toMatchObject({
        action: "grocery_list.ticks_set",
        entityIds: [listId],
        summary: { entity: "grocery_list", change: "ticks", ticked: true, lines: ["Sipuli"] },
      });
      expect(await records()).toHaveLength(2);
    });

    it("refuses a tick without its seen, and a list that changed, and records nothing", async () => {
      const { listId } = await onionList();
      const sipuli = lineNamed(await read(), "Sipuli");
      const bare = await call(client, "tick_grocery_lines", {
        requestKey: newRequestKey(),
        listId,
        ticked: true,
        lines: [{ key: sipuli.key }],
      });
      expect([bare.isError, bare.text]).toEqual([true, expect.stringContaining("(invalid_request)")]);
      await g.clear(w.user, listId);
      const stale = await call(client, "tick_grocery_lines", {
        requestKey: newRequestKey(),
        listId,
        ticked: true,
        lines: [{ key: sipuli.key, seen: sipuli.seen }],
      });
      expect(stale.text).toContain(LIST_CHANGED);
      expect(await records()).toEqual([]);
    });
  });

  describe("add_grocery_item and change_grocery_line", () => {
    it("adds an item under an id the app makes, records it with the list's and the item's ids, and replays a retry", async () => {
      const { listId } = await onionList();
      const args = { requestKey: newRequestKey(), listId, name: " Tiskiaine ", amount: "1 pullo", aisle: "other" };
      const added = await written(client, "add_grocery_item", args);
      expect(added.outcome).toBe("created");
      expect(added.groceries).toEqual(await rest());
      const item = lineNamed(added.groceries, "Tiskiaine");
      expect(item).toMatchObject({ kind: "item", own: { amount: "1 pullo" }, aisle: "other" });
      expect(await records()).toEqual([
        expect.objectContaining({
          action: "grocery_list.item_added",
          entityIds: [listId, item.key.slice(2)],
          summary: { entity: "grocery_list", change: "item", name: "Tiskiaine", amount: "1 pullo", aisle: "other" },
        }),
      ]);
      const again = await written(client, "add_grocery_item", args);
      expect(again.outcome).toBe("replayed");
      expect(again.groceries.aisles.flatMap((a: Json) => a.lines).filter((l: Json) => l.kind === "item")).toHaveLength(
        1,
      );
      expect(await records()).toHaveLength(1);
    });

    it("records each part of a line it changed, from what to what, and nothing for a change to the same", async () => {
      const { onion, listId } = await onionList();
      const key = `f:${onion}`;
      // An own food starts in Other, so the aisle sent is no change and the record leaves it out.
      await write("change_grocery_line", { listId, key, name: "Punasipuli", amount: "2 kpl", aisle: "other" });
      expect((await records()).at(-1)?.summary).toEqual({
        entity: "grocery_list",
        change: "line",
        name: "Sipuli",
        item: false,
        changes: [
          { field: "name", from: "Sipuli", to: "Punasipuli" },
          { field: "amount", from: null, to: "2 kpl" },
        ],
      });
      const same = await write("change_grocery_line", { listId, key, amount: "2 kpl" });
      expect(same.outcome).toBe("unchanged");
      expect(await records()).toHaveLength(1);
    });

    it("records an aisle move, and leaving off and putting back without the aisle that follows from them", async () => {
      const { onion, listId } = await onionList();
      const key = `f:${onion}`;
      const moved = await write("change_grocery_line", { listId, key, aisle: "pantry" });
      expect(moved.groceries).toEqual(await rest());
      await write("change_grocery_line", { listId, key, leftOff: true });
      expect(lineNamed(await read(), "Sipuli")).toEqual((await read()).leftOff[0]);
      await write("change_grocery_line", { listId, key, leftOff: false });
      expect((await records()).map((row) => row.summary.changes)).toEqual([
        [{ field: "aisle", from: "other", to: "pantry" }],
        [{ field: "leftOff", from: false, to: true }],
        [{ field: "leftOff", from: true, to: false }],
      ]);
    });

    it("changes an item's own name and amount, and says the line is an item", async () => {
      const { listId } = await onionList();
      const added = await write("add_grocery_item", { listId, name: "Talouspaperi", aisle: "other" });
      const item = lineNamed(added.groceries, "Talouspaperi");
      await write("change_grocery_line", { listId, key: item.key, name: "Talouspaperi, iso", amount: "2 rullaa" });
      expect((await records()).at(-1)?.summary).toEqual({
        entity: "grocery_list",
        change: "line",
        name: "Talouspaperi",
        item: true,
        changes: [
          { field: "name", from: "Talouspaperi", to: "Talouspaperi, iso" },
          { field: "amount", from: null, to: "2 rullaa" },
        ],
      });
    });
  });

  describe("remove_grocery_lines and clear_grocery_list", () => {
    it("removes a line of the plan and deletes an item, recording the lines that left the list", async () => {
      const { listId } = await onionList();
      const added = await write("add_grocery_item", { listId, name: "Tiskiaine", aisle: "other" });
      const lines = ["Sipuli", "Tiskiaine"].map((name) => lineNamed(added.groceries, name));
      const removed = await write("remove_grocery_lines", {
        listId,
        lines: lines.map((l: Json) => ({ key: l.key, seen: l.seen })),
      });
      expect(removed.groceries).toEqual(await rest());
      expect([lineNamed(removed.groceries, "Sipuli"), lineNamed(removed.groceries, "Tiskiaine")]).toEqual([
        undefined,
        undefined,
      ]);
      expect((await records()).at(-1)?.summary).toEqual({
        entity: "grocery_list",
        change: "removed",
        lines: ["Sipuli", "Tiskiaine"],
      });
    });

    it("skips a removal of a line left off the person's lists, so putting it back brings it back", async () => {
      const { onion, listId } = await onionList();
      const key = `f:${onion}`;
      const sipuli = lineNamed(await read(), "Sipuli");
      await write("change_grocery_line", { listId, key, leftOff: true });
      const leftOff = await write("remove_grocery_lines", { listId, lines: [{ key, seen: sipuli.seen }] });
      expect([leftOff.outcome, leftOff.groceries.leftOff.map((l: Json) => l.key)]).toEqual(["unchanged", [key]]);
      expect((await suite.client.query("SELECT state FROM grocery_marks WHERE key = $1", [key])).rows).toEqual([]);
      const back = await write("change_grocery_line", { listId, key, leftOff: false });
      expect(back.outcome).toBe("changed");
      expect(back.groceries.aisles.flatMap((a: Json) => a.lines.map((l: Json) => l.key))).toContain(key);
      expect((await records()).map((row) => row.summary.changes)).toEqual([
        [{ field: "leftOff", from: false, to: true }],
        [{ field: "leftOff", from: true, to: false }],
      ]);
    });

    it("records nothing for a line already removed", async () => {
      const { listId } = await onionList();
      const sipuli = lineNamed(await read(), "Sipuli");
      const lines = [{ key: sipuli.key, seen: sipuli.seen }];
      expect((await write("remove_grocery_lines", { listId, lines })).outcome).toBe("changed");
      expect((await write("remove_grocery_lines", { listId, lines })).outcome).toBe("unchanged");
      expect(await records()).toHaveLength(1);
    });

    it("records a removal on a seen the plan has outgrown, which lapses at once and asks for more, and only that line", async () => {
      const { onion, listId } = await onionList();
      const read1 = await read();
      const [sipuli, salt] = ["Sipuli", "Salt"].map((name) => lineNamed(read1, name));
      await write("remove_grocery_lines", { listId, lines: [{ key: salt.key, seen: salt.seen }] });
      await g.planned(w.user, onion, { grams: 150, name: "Lohikeitto" });
      const removed = await write("remove_grocery_lines", {
        listId,
        lines: [sipuli, salt].map((l: Json) => ({ key: l.key, seen: l.seen })),
      });
      expect(removed.outcome).toBe("changed");
      expect(removed.groceries).toEqual(await rest());
      const shown = { ticked: false, more: { amounts: [expect.objectContaining({ unit: "g", steps: 1500 })] } };
      expect(lineNamed(await read(), "Sipuli")).toMatchObject(shown);
      expect(lineNamed(await read(), "Salt")).toBeUndefined();
      expect((await records()).at(-1)).toMatchObject({
        action: "grocery_list.lines_removed",
        entityIds: [listId],
        summary: { entity: "grocery_list", change: "removed", lines: ["Sipuli"] },
      });
      expect(await records()).toHaveLength(2);
    });

    it("keeps a removal the list shows holding, so a removal with an older seen brings nothing back", async () => {
      const { onion, listId } = await onionList();
      const older = lineNamed(await read(), "Sipuli");
      await g.planned(w.user, onion, { grams: 150, name: "Lohikeitto" });
      const now = lineNamed(await read(), "Sipuli");
      await write("remove_grocery_lines", { listId, lines: [{ key: now.key, seen: now.seen }] });
      const stored = async () =>
        (await suite.client.query("SELECT seen FROM grocery_marks WHERE key = $1", [`f:${onion}`])).rows[0].seen;
      const kept = await stored();
      const again = await write("remove_grocery_lines", { listId, lines: [{ key: older.key, seen: older.seen }] });
      expect(again.outcome).toBe("unchanged");
      expect(lineNamed(again.groceries, "Sipuli")).toBeUndefined();
      expect(lineNamed(await read(), "Sipuli")).toBeUndefined();
      expect(await stored()).toEqual(kept);
      expect(await records()).toHaveLength(1);
    });

    it("clears the list, records its days, and records nothing for a list already gone", async () => {
      const { listId } = await onionList();
      const cleared = await write("clear_grocery_list", { listId });
      expect([cleared.outcome, cleared.groceries.list]).toEqual(["deleted", null]);
      expect(cleared.groceries).toEqual(await rest());
      expect(await records()).toEqual([
        expect.objectContaining({
          action: "grocery_list.cleared",
          entityIds: [listId],
          summary: { entity: "grocery_list", change: "cleared", days: { from: TODAY, to: addDays(TODAY, 6) } },
        }),
      ]);
      expect((await write("clear_grocery_list", { listId })).outcome).toBe("unchanged");
      // A list that another device replaced meanwhile: the new list stays.
      const next = await write("set_grocery_days", { listId: null, from: TODAY, to: TODAY });
      const stale = await write("clear_grocery_list", { listId });
      expect([stale.outcome, stale.groceries.list]).toEqual(["unchanged", next.groceries.list]);
      expect((await records()).map((row) => row.action)).toEqual(["grocery_list.cleared", "grocery_list.days_set"]);
    });
  });
});
