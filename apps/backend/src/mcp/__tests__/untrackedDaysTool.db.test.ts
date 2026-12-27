import type { Day, DaySummaryList } from "@hovimestari/types";
import { afterAll, beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import { addDays, daysApi } from "../../__tests__/support/daysApi.js";
import { serviceHolder } from "../../__tests__/support/holder.js";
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

// set_days_untracked on a real Postgres: it marks days through the service
// PUT /days/untracked calls, records the dates that changed under the
// connection's name, and every read tool then reads the day as the screen
// does. Each test has a person of its own. The clock is frozen at noon in
// Helsinki on Thursday 3 December 2026.

process.env.MCP_WRITES_ENABLED = "true";
quietConsole();

const NOW = "2026-12-03T10:00:00.000Z";
const TODAY = "2026-12-03";
const [TUESDAY, WEDNESDAY, FRIDAY] = [-2, -1, 1].map((n) => addDays(TODAY, n));
const TOOL = "set_days_untracked";

await describeWithDb("mcp set_days_untracked", (suite) => {
  const d = daysApi(suite);
  const sessions = sessionApi(suite);
  let server: Awaited<ReturnType<typeof listen>>;
  let w: Writer;
  let client: Client;
  let resetBrake: () => void;

  beforeAll(async () => {
    freezeDate(NOW);
    const { writesPerMinute } = await import("../writeBrake.js");
    resetBrake = () => writesPerMinute.reset();
    server = await listen(suite.app);
  });
  beforeEach(async () => {
    resetBrake();
    await client?.close();
    w = await writerWithKey(suite, d.api);
    client = await connect(server.url, w.key);
    await d.targets(w.user, "2026-09-01", [1900, 2200], [130, 170]);
    for (const [date, kcal] of [
      [TUESDAY, 2000],
      [WEDNESDAY, 300],
    ] as const) {
      await d.added(w.user, d.estimateBody({ energyKcal: kcal, proteinG: 20, carbsG: 0, fatG: 0 }, { date }));
    }
  });
  afterAll(async () => {
    jest.useRealTimers();
    await client?.close();
    await server?.close();
  });

  const records = () => recordsOf(suite, w.user.id);
  const mark = (dates: string[], untracked = true) =>
    d.api().put(d.v1("/days/untracked")).set(w.user.auth).send({ dates, untracked });
  const without = ({ entries: _entries, ...day }: Day) => day;
  const day = async (date: string): Promise<Day> => (await d.day(w.user, date)).body;

  it("marks the days, answers them as the reads do, records the change, and a retry writes nothing", async () => {
    const requestKey = newRequestKey();
    const data = await written(client, TOOL, { requestKey, dates: ["today", WEDNESDAY], untracked: true });
    const range = (await d.range(w.user, WEDNESDAY, TODAY)).body as DaySummaryList;
    expect(data).toEqual({
      outcome: "changed",
      changedDates: [WEDNESDAY, TODAY],
      days: range.days,
      note: "Recorded in the app under this connection's name.",
    });
    expect(range.days.map((x) => [x.untracked, x.withPlan.energy, x.gap])).toEqual([
      [true, null, null],
      [true, null, null],
    ]);
    expect(await records()).toEqual([
      {
        action: "days.untracked_set",
        entityIds: [w.user.id],
        requestKey,
        connectionId: w.connectionId,
        connectionName: CONNECTION_NAME,
        summary: { entity: "days", untracked: true, dates: [WEDNESDAY, TODAY] },
      },
    ]);
    // The same call again, its dates in another order.
    const again = await written(client, TOOL, { requestKey, dates: [WEDNESDAY, "today"], untracked: true });
    expect(again).toMatchObject({ outcome: "replayed", changedDates: [WEDNESDAY, TODAY], days: range.days });
    expect(await records()).toHaveLength(1);
  });

  it("answers a retry with the days as they are now, once the person took the mark off on screen", async () => {
    const args = { requestKey: newRequestKey(), dates: [WEDNESDAY], untracked: true };
    await written(client, TOOL, args);
    expect((await mark([WEDNESDAY], false)).body.changedDates).toEqual([WEDNESDAY]);
    const again = await written(client, TOOL, args);
    expect(again).toMatchObject({ outcome: "replayed", changedDates: [WEDNESDAY] });
    expect(again.days).toEqual([without(await day(WEDNESDAY))]);
    expect(again.days[0].untracked).toBe(false);
    expect((await day(WEDNESDAY)).untracked).toBe(false);
    expect(await records()).toHaveLength(1);
  });

  it("records only the dates that changed, and nothing when none did", async () => {
    await mark([WEDNESDAY]);
    const some = await written(client, TOOL, {
      requestKey: newRequestKey(),
      dates: [WEDNESDAY, FRIDAY],
      untracked: true,
    });
    expect(some).toMatchObject({ outcome: "changed", changedDates: [FRIDAY] });
    expect(some.days.map((x: Day) => [x.date, x.untracked])).toEqual([
      [WEDNESDAY, true],
      [FRIDAY, true],
    ]);
    const none = await written(client, TOOL, { requestKey: newRequestKey(), dates: [FRIDAY], untracked: true });
    expect(none).toMatchObject({
      outcome: "unchanged",
      changedDates: [],
      note: "Nothing changed. Nothing was recorded.",
    });
    const off = await written(client, TOOL, { requestKey: newRequestKey(), dates: [FRIDAY], untracked: false });
    expect(off).toMatchObject({ outcome: "changed", changedDates: [FRIDAY], days: [{ untracked: false }] });
    expect((await records()).map((r) => r.summary)).toEqual([
      { entity: "days", untracked: true, dates: [FRIDAY] },
      { entity: "days", untracked: false, dates: [FRIDAY] },
    ]);
  });

  it("reads the day the same through get_day, get_days and both routes, out of the average", async () => {
    await mark([WEDNESDAY, FRIDAY]);
    const own = await day(WEDNESDAY);
    expect([own.untracked, own.eaten.figures.energyKcal]).toEqual([true, 300]);
    expect(await written(client, "get_day", { date: WEDNESDAY })).toEqual(own);
    const week = (await written(client, "get_days", { from: TUESDAY, to: FRIDAY })) as DaySummaryList;
    expect(week).toEqual((await d.range(w.user, TUESDAY, FRIDAY)).body);
    expect(week.days[1]).toEqual(without(own));
    expect(week.average.eaten).toMatchObject({ dates: [TUESDAY], figures: { energyKcal: 2000 } });
    // Friday is untracked and still to come: no list and no proposal.
    expect(await written(client, "get_suggestions", { date: FRIDAY })).toMatchObject({ gap: null, suggestions: [] });
    const proposal = await written(client, "propose_fill", { dates: [FRIDAY] });
    expect(proposal.days).toMatchObject([{ date: FRIDAY, untracked: true, items: [], gap: null }]);
  });

  it("refuses what the route refuses, and records nothing", async () => {
    const send = (args: object) => call(client, TOOL, { requestKey: newRequestKey(), ...args });
    const dates = Array.from({ length: 43 }, (_, i) => addDays("2026-01-01", i));
    for (const args of [
      { dates, untracked: true },
      { dates: [], untracked: true },
      { dates: ["2026-02-30"], untracked: true },
      { dates: [TODAY] },
    ]) {
      expect(await send(args)).toMatchObject({
        isError: true,
        text: expect.stringContaining("Input validation error"),
      });
    }
    expect(await records()).toEqual([]);
  });

  it("waits for a mark made on screen at the same time, and both land", async () => {
    const { setDaysUntracked } = await import("../../services/writes/untrackedDays.js");
    const screen = await serviceHolder(await d.contextAt(w.user.id), (c) =>
      setDaysUntracked(c, { dates: [TUESDAY], untracked: true }),
    );
    const assistant = call(client, TOOL, {
      requestKey: newRequestKey(),
      dates: [TUESDAY, WEDNESDAY],
      untracked: true,
    });
    const waited = await sessions.queuedOnLock(1);
    await screen.commit();
    expect(waited).toBe(1);
    // Tuesday was the screen's by then, so the record names Wednesday alone.
    expect((await assistant).data).toMatchObject({ outcome: "changed", changedDates: [WEDNESDAY] });
    const { days } = (await d.range(w.user, TUESDAY, WEDNESDAY)).body as DaySummaryList;
    expect(days.map((x) => x.untracked)).toEqual([true, true]);
  });

  it("holds off no entry write while its mark and its record are not yet committed", async () => {
    const { recordedSetDaysUntracked } = await import("../../services/writes/recorded/untrackedDays.js");
    const via = {
      connectionId: w.connectionId,
      connectionName: CONNECTION_NAME,
      requestKey: newRequestKey(),
      requestHash: "h",
    };
    const held = await serviceHolder(await d.contextAt(w.user.id), (c) =>
      recordedSetDaysUntracked(c, via, { dates: [TODAY], untracked: true }),
    );
    const figures = { energyKcal: 100, proteinG: 5, carbsG: 0, fatG: 0 };
    const entry = await d.add(w.user, d.estimateBody(figures, { date: TODAY }));
    await held.commit();
    expect(entry.status).toBe(201);
    expect(await day(TODAY)).toMatchObject({ untracked: true, entryCount: 1 });
    expect(await records()).toHaveLength(1);
  });

  it("tells a model what the mark means, and that taking one off removes something", async () => {
    const { tools } = await client.listTools();
    const described = (name: string) => tools.find((t) => t.name === name)?.description;
    expect(described(TOOL)).toContain("The person says a day is untracked when they did not log everything on it.");
    expect(tools.find((t) => t.name === TOOL)?.annotations).toMatchObject({ destructiveHint: true });
    for (const name of ["get_day", "get_days"]) {
      expect(described(name)).toContain(
        "untracked true means the person marked the day as not fully logged, so its figures are not all they ate",
      );
    }
    expect(described("get_suggestions")).toContain("An untracked day gets none.");
    expect(described("propose_fill")).toContain("An untracked day gets none and is not open.");
  });

  it("shows a read key the mark and does not offer it the tool", async () => {
    const reader = await withKey(suite);
    const reading = await connect(server.url, reader.key);
    try {
      await d
        .api()
        .put(d.v1("/days/untracked"))
        .set(reader.user.auth)
        .send({ dates: [TODAY], untracked: true });
      expect(await written(reading, "get_day", { date: "today" })).toMatchObject({ untracked: true });
      expect((await reading.listTools()).tools.map((t) => t.name)).not.toContain(TOOL);
    } finally {
      await reading.close();
    }
  });
});
