import { afterEach, beforeEach, describe, expect, it } from "@jest/globals";
import request from "supertest";
import { signUp, type ApiUser } from "../../__tests__/support/apiUser.js";
import { fakeClock, newEan13, offBody, offStub, stubDeps, type OffStub } from "../../__tests__/support/offStub.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// GET /foods/:id says whether one of the person's own foods already has the
// food's barcode (`barcodeInOwnFood`), so Copy as my food can leave the
// barcode out of a second copy of a scanned product, and which own food that
// is (`ownFoodWithBarcode`), so the copy's form can name it. The product is looked up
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
    return res.body as {
      barcode: string | null;
      barcodeInOwnFood: boolean;
      ownFoodWithBarcode: { id: string; name: string } | null;
    };
  };
  const createOwn = async (u: ApiUser, barcode: string | null, name = "Oma rahka") => {
    const res = await api().post("/api/v1/foods").set(u.auth).send({ name, per100g: PER_100G, barcode });
    expect(res.status).toBe(201);
    return res.body as { id: string; barcodeInOwnFood: boolean };
  };

  describe("a scanned product's detail", () => {
    it("says no own food has its barcode, then yes once a copy keeps it, and no again once that copy is deleted", async () => {
      const a = await signUp(suite.client);
      const product = await scan(a);
      expect(await detail(a, product.id)).toMatchObject({
        barcode: product.code,
        barcodeInOwnFood: false,
        ownFoodWithBarcode: null,
      });

      const copy = await createOwn(a, product.code);
      expect(await detail(a, product.id)).toMatchObject({
        barcodeInOwnFood: true,
        ownFoodWithBarcode: { id: copy.id, name: "Oma rahka" },
      });

      expect((await api().delete(`/api/v1/foods/${copy.id}`).set(a.auth)).status).toBe(204);
      expect(await detail(a, product.id)).toMatchObject({ barcodeInOwnFood: false, ownFoodWithBarcode: null });
    });

    it("names the own food under its new name once it is renamed", async () => {
      const a = await signUp(suite.client);
      const product = await scan(a);
      const copy = await createOwn(a, product.code);
      const res = await api()
        .put(`/api/v1/foods/${copy.id}`)
        .set(a.auth)
        .send({ name: "Aamun rahka", per100g: PER_100G, barcode: product.code });
      expect(res.status).toBe(200);
      expect((await detail(a, product.id)).ownFoodWithBarcode).toEqual({ id: copy.id, name: "Aamun rahka" });
    });

    it("names the own food a scan finds when two hold the barcode in two digit forms: the one changed last", async () => {
      const a = await signUp(suite.client);
      const product = await scan(a);
      const first = await createOwn(a, product.code, "Rahka 13");
      const second = await createOwn(a, product.code.padStart(14, "0"), "Rahka 14");
      const changedAt = (id: string, at: string) =>
        suite.client.query("UPDATE foods SET updated_at = $2 WHERE id = $1", [id, at]);
      const scanFinds = async () =>
        (await api().post("/api/v1/foods/lookup").set(a.auth).send({ barcode: product.code })).body.food.id;

      await changedAt(first.id, "2026-11-01T10:00:00Z");
      await changedAt(second.id, "2026-11-02T10:00:00Z");
      expect((await detail(a, product.id)).ownFoodWithBarcode).toEqual({ id: second.id, name: "Rahka 14" });
      expect(await scanFinds()).toBe(second.id);

      // The other one changed later: the detail follows, and still names what the scan finds.
      await changedAt(first.id, "2026-11-03T10:00:00Z");
      expect((await detail(a, product.id)).ownFoodWithBarcode).toEqual({ id: first.id, name: "Rahka 13" });
      expect(await scanFinds()).toBe(first.id);
    });

    it("names the same own food a scan finds when two were changed at the same moment: the higher id", async () => {
      const a = await signUp(suite.client);
      const product = await scan(a);
      const first = await createOwn(a, product.code, "Rahka 13");
      const second = await createOwn(a, product.code.padStart(14, "0"), "Rahka 14");
      await suite.client.query("UPDATE foods SET updated_at = $3 WHERE id IN ($1, $2)", [
        first.id,
        second.id,
        "2026-11-01T10:00:00Z",
      ]);
      const higher = first.id > second.id ? first : second;
      const found = await api().post("/api/v1/foods/lookup").set(a.auth).send({ barcode: product.code });
      expect(found.body.food.id).toBe(higher.id);
      expect((await detail(a, product.id)).ownFoodWithBarcode?.id).toBe(higher.id);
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
      expect(await detail(a, product.id)).toMatchObject({ barcodeInOwnFood: false, ownFoodWithBarcode: null });
      expect((await detail(b, product.id)).barcodeInOwnFood).toBe(true);
    });
  });

  it("is false on an own food, its barcode its own", async () => {
    const a = await signUp(suite.client);
    const own = await createOwn(a, await newEan13());
    expect(own).toMatchObject({ barcodeInOwnFood: false, ownFoodWithBarcode: null });
    expect(await detail(a, own.id)).toMatchObject({ barcodeInOwnFood: false, ownFoodWithBarcode: null });
  });
});
