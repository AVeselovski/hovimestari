import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import request from "supertest";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { fakeClock, newEan13, offBody, offStub, stubDeps, type OffStub } from "../../__tests__/support/offStub.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// GET /foods/:id says whether one of the person's own foods already has the
// food's barcode (`barcodeInOwnFood`), so Copy as my food can leave the
// barcode out of a second copy of a scanned product. The product is looked up
// through POST /foods/lookup against the stand-in for Open Food Facts.

const PER_100G = { energyKcal: 120, proteinG: 10, carbsG: 12, fatG: 3 };

await describeWithDb("foodBarcodeOwned", (suite) => {
  const api = () => request(suite.app);
  let stub: OffStub;

  beforeEach(async () => {
    stub = offStub();
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(await stubDeps(stub, fakeClock()));
  });
  afterEach(async () => {
    const { setSharedLookupDepsForTests } = await import("../../services/writes/barcode.js");
    setSharedLookupDepsForTests(undefined);
  });

  /** A product Open Food Facts answers, looked up by `u`: its code and its kept food's id. */
  const scan = async (u: ApiUser): Promise<{ code: string; id: string }> => {
    const code = await newEan13();
    stub.answers.set(code, { body: offBody(code, "Proteiinirahka") });
    const res = await api().post("/api/v1/foods/lookup").set(u.auth).send({ barcode: code });
    expect([res.status, res.body.result]).toEqual([200, "found"]);
    return { code, id: res.body.food.id as string };
  };
  const detail = async (u: ApiUser, id: string) => {
    const res = await api().get(`/api/v1/foods/${id}`).set(u.auth);
    expect(res.status).toBe(200);
    return res.body as { barcode: string | null; barcodeInOwnFood: boolean };
  };
  const createOwn = async (u: ApiUser, barcode: string | null) => {
    const res = await api().post("/api/v1/foods").set(u.auth).send({ name: "Oma rahka", per100g: PER_100G, barcode });
    expect(res.status).toBe(201);
    return res.body as { id: string; barcodeInOwnFood: boolean };
  };

  describe("a scanned product's detail", () => {
    it("says no own food has its barcode, then yes once a copy keeps it, and no again once that copy is deleted", async () => {
      const a = await signUp(suite.client);
      const product = await scan(a);
      expect(await detail(a, product.id)).toMatchObject({ barcode: product.code, barcodeInOwnFood: false });

      const copy = await createOwn(a, product.code);
      expect((await detail(a, product.id)).barcodeInOwnFood).toBe(true);

      expect((await api().delete(`/api/v1/foods/${copy.id}`).set(a.auth)).status).toBe(204);
      expect((await detail(a, product.id)).barcodeInOwnFood).toBe(false);
    });

    it("reads the barcode in any of its forms: an own food with the 14-digit form counts", async () => {
      const a = await signUp(suite.client);
      const product = await scan(a);
      await createOwn(a, product.code.padStart(14, "0"));
      expect((await detail(a, product.id)).barcodeInOwnFood).toBe(true);
    });

    it("reads the barcode as a scan finds an own food: one saved under the UPC-E of a UPC-A product counts", async () => {
      const a = await signUp(suite.client);
      // 012345000058 zero-suppresses to the UPC-E 01234558. Open Food Facts is asked for the 13-digit form.
      stub.answers.set("0012345000058", { body: offBody("0012345000058", "Vesi") });
      const res = await api().post("/api/v1/foods/lookup").set(a.auth).send({ barcode: "012345000058" });
      expect([res.status, res.body.result]).toEqual([200, "found"]);
      const product = res.body.food.id as string;
      await createOwn(a, "01234558");
      expect((await detail(a, product)).barcodeInOwnFood).toBe(true);
      // The same own food is what a scan of the product now finds.
      const again = await api().post("/api/v1/foods/lookup").set(a.auth).send({ barcode: "012345000058" });
      expect(again.body.food.source).toBe("user");
    });

    it("counts only the person's own foods, never another person's", async () => {
      const a = await signUp(suite.client);
      const b = await signUp(suite.client);
      const product = await scan(a);
      await api().post("/api/v1/foods/lookup").set(b.auth).send({ barcode: product.code }).expect(200);
      await createOwn(b, product.code);
      expect((await detail(a, product.id)).barcodeInOwnFood).toBe(false);
      expect((await detail(b, product.id)).barcodeInOwnFood).toBe(true);
    });
  });

  it("is false on an own food, its barcode its own", async () => {
    const a = await signUp(suite.client);
    const own = await createOwn(a, await newEan13());
    expect(own.barcodeInOwnFood).toBe(false);
    expect((await detail(a, own.id)).barcodeInOwnFood).toBe(false);
  });
});
