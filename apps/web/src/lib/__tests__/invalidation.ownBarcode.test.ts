import type { FoodDetail } from "@hovimestari/types";
import { QueryClient, QueryObserver } from "@tanstack/react-query";
import { deferred, registerTestQueryClient } from "../../__tests__/helpers/queryClient";
import { detailOf, offFood, ownFood } from "../../components/foods/__tests__/support";
import { afterFoodGone, afterOwnFoodSaved } from "../invalidation";
import { queryKeys } from "../queryKeys";

// Whether one of the person's own foods has a product's barcode
// (`barcodeInOwnFood`) decides whether Copy as my food keeps the barcode. A
// save or a delete of an own food that changes that answer writes it into
// every cached product detail at once, so a copy pressed while the detail is
// read again never opens on the answer from before.

const CODE = "6411401015090";

function clientWith(...details: FoodDetail[]): QueryClient {
  const client = registerTestQueryClient(new QueryClient({ defaultOptions: { queries: { retry: false } } }));
  for (const d of details) client.setQueryData(queryKeys.foodDetail(d.id), d);
  return client;
}

/** The product's detail on screen, its next read held, as the food view holds it while it is read again. */
function onScreen(client: QueryClient, food: FoodDetail): { reads: jest.Mock; answer: (d: FoodDetail) => void } {
  const held = deferred<FoodDetail>();
  const reads = jest.fn(() => held.promise);
  new QueryObserver(client, { queryKey: queryKeys.foodDetail(food.id), queryFn: reads, staleTime: Infinity }).subscribe(
    () => {},
  );
  return { reads, answer: held.resolve };
}

async function waitForRead(reads: jest.Mock): Promise<void> {
  for (let i = 0; i < 10 && reads.mock.calls.length === 0; i += 1) await new Promise((r) => setTimeout(r, 0));
  expect(reads).toHaveBeenCalledTimes(1);
}

const owned = (client: QueryClient, id: string) =>
  client.getQueryData<FoodDetail>(queryKeys.foodDetail(id))?.barcodeInOwnFood;

describe("barcodeInOwnFood in the cached details", () => {
  it("turns on for a product with the barcode, in any of its forms, while its detail is read again", async () => {
    const product = offFood("Filos ladolia", CODE, { barcodeInOwnFood: false });
    const padded = offFood("Filos ladolia, iso", `0${CODE}`, { barcodeInOwnFood: false });
    const other = offFood("Valio maito", "6408430000258", { barcodeInOwnFood: false });
    const client = clientWith(product, padded, other);
    const read = onScreen(client, product);
    const copy = detailOf(ownFood("Oma ladolia"), { barcode: CODE });
    const done = afterOwnFoodSaved(client, copy, "added");
    await waitForRead(read.reads);
    // The read is still out: what a copy would open on is the cache.
    expect(owned(client, product.id)).toBe(true);
    read.answer({ ...product, barcodeInOwnFood: true });
    await done;
    expect(owned(client, padded.id)).toBe(true);
    expect(owned(client, other.id)).toBe(false);
  });

  it("reads an own food's UPC-E as the UPC-A product it stands for", async () => {
    const product = offFood("Vesi", "0012345000058", { barcodeInOwnFood: false });
    const client = clientWith(product);
    await afterOwnFoodSaved(client, detailOf(ownFood("Oma vesi"), { barcode: "01234558" }), "added");
    expect(owned(client, product.id)).toBe(true);
  });

  it("turns off for the barcode an edit took off an own food, and on for the one it put on", async () => {
    const before = detailOf(ownFood("Oma ladolia"), { barcode: CODE });
    const product = offFood("Filos ladolia", CODE, { barcodeInOwnFood: true });
    const next = offFood("Valio maito", "6408430000258", { barcodeInOwnFood: false });
    const client = clientWith(before, product, next);
    await afterOwnFoodSaved(client, { ...before, barcode: "6408430000258" }, "edited");
    expect(owned(client, product.id)).toBe(false);
    expect(owned(client, next.id)).toBe(true);
  });

  it("turns off for the barcode of an own food deleted", async () => {
    const own = detailOf(ownFood("Oma ladolia"), { barcode: CODE });
    const product = offFood("Filos ladolia", CODE, { barcodeInOwnFood: true });
    const client = clientWith(own, product);
    await afterFoodGone(client, own.id);
    expect(owned(client, product.id)).toBe(false);
  });

  it("never writes it on another own food that holds the barcode", async () => {
    const other = detailOf(ownFood("Toinen oma"), { barcode: `0${CODE}` });
    const client = clientWith(other);
    await afterOwnFoodSaved(client, detailOf(ownFood("Oma ladolia"), { barcode: CODE }), "added");
    expect(owned(client, other.id)).toBeUndefined();
  });
});

const holder = (client: QueryClient, id: string) =>
  client.getQueryData<FoodDetail>(queryKeys.foodDetail(id))?.ownFoodWithBarcode;

describe("ownFoodWithBarcode in the cached details", () => {
  it("names the own food a save put the barcode on, while the product's detail is read again", async () => {
    const product = offFood("Filos ladolia", CODE, { barcodeInOwnFood: false, ownFoodWithBarcode: null });
    const client = clientWith(product);
    const read = onScreen(client, product);
    const copy = detailOf(ownFood("Oma ladolia"), { barcode: CODE });
    const done = afterOwnFoodSaved(client, copy, "added");
    await waitForRead(read.reads);
    expect(holder(client, product.id)).toEqual({ id: copy.id, name: "Oma ladolia" });
    read.answer({ ...product, barcodeInOwnFood: true, ownFoodWithBarcode: { id: copy.id, name: "Oma ladolia" } });
    await done;
  });

  it("takes the new name of the own food that holds the barcode when it is renamed", async () => {
    const own = detailOf(ownFood("Oma ladolia"), { barcode: CODE });
    const product = offFood("Filos ladolia", CODE, {
      barcodeInOwnFood: true,
      ownFoodWithBarcode: { id: own.id, name: own.name },
    });
    const client = clientWith(own, product);
    await afterOwnFoodSaved(client, { ...own, name: "Ladolia, kotona" }, "renamed");
    expect(holder(client, product.id)).toEqual({ id: own.id, name: "Ladolia, kotona" });
    expect(owned(client, product.id)).toBe(true);
  });

  it("names none once an edit took the barcode off, or the own food is deleted", async () => {
    const own = detailOf(ownFood("Oma ladolia"), { barcode: CODE });
    const held = { barcodeInOwnFood: true, ownFoodWithBarcode: { id: own.id, name: own.name } };
    const product = offFood("Filos ladolia", CODE, held);
    const edited = clientWith(own, product);
    await afterOwnFoodSaved(edited, { ...own, barcode: null }, "edited");
    expect(holder(edited, product.id)).toBeNull();
    const deleted = clientWith(own, product);
    await afterFoodGone(deleted, own.id);
    expect(holder(deleted, product.id)).toBeNull();
    expect(owned(deleted, product.id)).toBe(false);
  });
});
