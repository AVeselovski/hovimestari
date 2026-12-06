import { afterAll, afterEach, beforeAll, beforeEach, expect, it, jest } from "@jest/globals";
import request from "supertest";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { daysApi } from "../../__tests__/support/daysApi.js";
import { fakeClock, newEan13, offBody, offStub, stubDeps, type OffStub } from "../../__tests__/support/offStub.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { freezeDate } from "../../mcp/__tests__/harness.js";

// GET /foods/scanned: the Open Food Facts products a person looked up by
// barcode, read from food_lookups, newest lookup first. Lookups go through
// POST /foods/lookup against the stand-in for Open Food Facts, on a frozen
// clock that each step moves on, so the order never rests on the real time.

const START = Date.parse("2026-12-01T08:00:00.000Z");

await describeWithDb("foodsScanned", (suite) => {
  const d = daysApi(suite);
  const api = () => request(suite.app);
  let stub: OffStub;
  let now = START;

  beforeAll(() => freezeDate(START));
  afterAll(() => {
    jest.useRealTimers();
  });

  beforeEach(async () => {
    stub = offStub();
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(await stubDeps(stub, fakeClock()));
  });

  afterEach(async () => {
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(undefined);
  });

  /** One minute later than the last step. */
  const tick = () => {
    now += 60_000;
    jest.setSystemTime(now);
  };
  /** A barcode Open Food Facts answers with a complete product named `name`. */
  const product = async (name: string) => {
    const code = await newEan13();
    stub.answers.set(code, { body: offBody(code, name) });
    return code;
  };
  /** Looks `code` up as `u`, typed: no scan format. Answers the found food's id. */
  const lookUp = async (u: ApiUser, code: string) => {
    tick();
    const res = await api().post("/api/v1/foods/lookup").set(u.auth).send({ barcode: code });
    expect([res.status, res.body.result]).toEqual([200, "found"]);
    return res.body.food.id as string;
  };
  const scanned = async (u: ApiUser, query: Record<string, string> = {}) => {
    const res = await api().get("/api/v1/foods/scanned").query(query).set(u.auth);
    expect(res.status).toBe(200);
    return res.body as { foods: { id: string; source: string; isOwn: boolean; isFavourite: boolean }[] };
  };
  const scannedIds = async (u: ApiUser, query: Record<string, string> = {}) =>
    (await scanned(u, query)).foods.map((f) => f.id);

  it("answers an empty list for a new user, and asks for a session", async () => {
    const fresh = await signUp(suite.client);
    expect(await scanned(fresh)).toEqual({ foods: [] });
    expect((await api().get("/api/v1/foods/scanned")).status).toBe(401);
  });

  it("lists the products looked up, newest first, five by default, as food summaries", async () => {
    const u = await signUp(suite.client);
    const found: string[] = [];
    for (const name of ["Eka", "Toka", "Kolmas", "Neljäs", "Viides", "Kuudes"]) {
      found.push(await lookUp(u, await product(`Skannattu ${name}`)));
    }
    const newest = [...found].reverse();
    const { foods } = await scanned(u);
    expect(foods.map((f) => f.id)).toEqual(newest.slice(0, 5));
    expect(foods[0]).toEqual({
      id: newest[0],
      source: "open_food_facts",
      name: expect.stringContaining("Skannattu Kuudes"),
      otherName: null,
      per100g: expect.any(Object),
      isFavourite: false,
      isOwn: false,
      retired: false,
    });
    expect(await scannedIds(u, { limit: "1" })).toEqual(newest.slice(0, 1));
    expect(await scannedIds(u, { limit: "20" })).toEqual(newest);
  });

  it("moves a product looked up again to the top", async () => {
    const u = await signUp(suite.client);
    const first = await product("Uudestaan");
    const a = await lookUp(u, first);
    const b = await lookUp(u, await product("Välissä"));
    expect(await scannedIds(u)).toEqual([b, a]);
    expect(await lookUp(u, first)).toBe(a);
    expect(await scannedIds(u)).toEqual([a, b]);
  });

  it("reads each person's own lookups, and never another's", async () => {
    const u = await signUp(suite.client);
    const other = await signUp(suite.client);
    const shared = await product("Yhteinen");
    const theirs = await lookUp(other, await product("Vain toisen"));
    const both = await lookUp(other, shared);
    const mine = await lookUp(u, await product("Vain minun"));
    expect(await lookUp(u, shared)).toBe(both);
    expect(await scannedIds(u)).toEqual([both, mine]);
    expect(await scannedIds(other)).toEqual([both, theirs]);
  });

  it("counts no lookup that found the person's own food", async () => {
    const u = await signUp(suite.client);
    const kept = await lookUp(u, await product("Ennen omaa"));
    const ownCode = await newEan13();
    const own = await d.ownFood(u, { energyKcal: 50, proteinG: 3, carbsG: 5, fatG: 1 }, "Oma juoma", ownCode);
    expect(await lookUp(u, ownCode)).toBe(own);
    expect(await scannedIds(u)).toEqual([kept]);
  });

  it("leaves out a retired product, and a lookup row of a food the person cannot see", async () => {
    const u = await signUp(suite.client);
    const other = await signUp(suite.client);
    const stays = await lookUp(u, await product("Pysyy"));
    const retired = await lookUp(u, await product("Poistuu"));
    await suite.client.query("UPDATE foods SET retired_at = $1 WHERE id = $2", [new Date(now), retired]);
    // No lookup writes such a row. It stands for any later rule visibleTo adds.
    const hidden = await d.ownFood(other, { energyKcal: 50, proteinG: 3, carbsG: 5, fatG: 1 }, "Toisen oma");
    await suite.client.query("INSERT INTO food_lookups (user_id, food_id, looked_up_at) VALUES ($1, $2, $3)", [
      u.id,
      hidden,
      new Date(now + 3_600_000),
    ]);
    expect(await scannedIds(u)).toEqual([stays]);
  });

  it("is a route of its own, never read as a food's id, and refuses a limit outside 1 to 20", async () => {
    const u = await signUp(suite.client);
    for (const limit of ["0", "21", "x", "2.5"]) {
      const res = await api().get("/api/v1/foods/scanned").query({ limit }).set(u.auth);
      expect([res.status, res.body.code]).toEqual([400, "invalid_request"]);
    }
  });
});
