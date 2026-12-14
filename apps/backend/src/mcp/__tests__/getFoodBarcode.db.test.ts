import { afterAll, beforeAll, expect, it } from "@jest/globals";
import type { Client } from "@modelcontextprotocol/client";
import request from "supertest";
import type { ApiUser } from "../../__tests__/support/apiUser.js";
import { fakeClock, newEan13, offBody, offStub, stubDeps, type OffStub } from "../../__tests__/support/offStub.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";
import { connect, listen, quietConsole } from "./harness.js";
import { withKey, type ToolResult } from "./readToolSupport.js";

// get_food answers what GET /foods/:id answers for a scanned product whose
// barcode one of the person's own foods holds: `barcodeInOwnFood` and the own
// food it names (`ownFoodWithBarcode`), so an assistant can say which food a
// copy would clash with.

quietConsole();

await describeWithDb("get_food and the own food that holds a barcode", (suite) => {
  const api = () => request(suite.app);
  let server: Awaited<ReturnType<typeof listen>>;
  let client: Client;
  let user: ApiUser;
  let stub: OffStub;

  beforeAll(async () => {
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    stub = offStub();
    setSharedLookupDepsForTests(await stubDeps(stub, fakeClock()));
    server = await listen(suite.app);
    const made = await withKey(suite);
    user = made.user;
    client = await connect(server.url, made.key);
  });

  afterAll(async () => {
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(undefined);
    await client?.close();
    await server?.close();
  });

  const getFood = async (foodId: string) => {
    const result = (await client.callTool({ name: "get_food", arguments: { foodId } })) as ToolResult;
    expect(result.isError).toBeFalsy();
    return (JSON.parse(result.content[0].text) as { data: Record<string, unknown> }).data;
  };
  const route = async (id: string) => {
    const res = await api().get(`/api/v1/foods/${id}`).set(user.auth);
    expect(res.status).toBe(200);
    return res.body as Record<string, unknown>;
  };

  it("names the own food that holds the product's barcode, as the route does", async () => {
    const code = await newEan13();
    stub.answers.set(code, { body: offBody(code, "Kauramaito") });
    const found = await api().post("/api/v1/foods/lookup").set(user.auth).send({ barcode: code });
    expect([found.status, found.body.result]).toEqual([200, "found"]);
    const product = found.body.food.id as string;

    expect(await getFood(product)).toMatchObject({ barcodeInOwnFood: false, ownFoodWithBarcode: null });

    const own = await api()
      .post("/api/v1/foods")
      .set(user.auth)
      .send({ name: "Oma kauramaito", per100g: { energyKcal: 45, proteinG: 1, carbsG: 7, fatG: 1.5 }, barcode: code });
    expect(own.status).toBe(201);

    const answer = await getFood(product);
    expect(answer).toMatchObject({
      barcodeInOwnFood: true,
      ownFoodWithBarcode: { id: own.body.id, name: "Oma kauramaito" },
    });
    expect(answer).toEqual(await route(product));
  });
});
