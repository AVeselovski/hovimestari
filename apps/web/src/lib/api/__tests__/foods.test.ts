import { api } from "@/lib/api";
import { getOwnFoods, lookupBarcode, searchFoodsSplit } from "../foods";

// The own-food list asks the route for its most: without a limit the server
// answers its default of 100, and every list of own foods stopped there.

jest.mock("@/lib/api", () => ({ api: { get: jest.fn(), post: jest.fn() } }));

it("asks GET /foods/own for 200 foods, the route's maximum", async () => {
  jest.mocked(api.get).mockResolvedValue({ data: { foods: [] } });
  const signal = new AbortController().signal;
  await getOwnFoods({ signal });
  expect(api.get).toHaveBeenCalledWith("/foods/own", { params: { limit: 200 }, signal });
});

describe("lookupBarcode", () => {
  beforeEach(() =>
    jest
      .mocked(api.post)
      .mockReset()
      .mockResolvedValue({ data: { result: "not_found", barcode: "1" } }),
  );

  it("sends a typed code alone, in the body", async () => {
    await lookupBarcode("6408430000258");
    expect(api.post).toHaveBeenCalledWith("/foods/lookup", { barcode: "6408430000258" });
  });

  it("sends a scan's format with the code", async () => {
    await lookupBarcode("40000017", "ean_8");
    expect(api.post).toHaveBeenCalledWith("/foods/lookup", { barcode: "40000017", format: "ean_8" });
  });
});

describe("searchFoodsSplit", () => {
  beforeEach(() =>
    jest
      .mocked(api.get)
      .mockReset()
      .mockResolvedValue({ data: { own: [], foods: [], near: [] } }),
  );

  it("asks for the person's own foods apart, and no filter, without Favourites", async () => {
    const signal = new AbortController().signal;
    await searchFoodsSplit("rahka", { signal });
    await searchFoodsSplit("rahka", { signal, favourites: undefined });
    for (const call of jest.mocked(api.get).mock.calls)
      expect(call).toEqual(["/foods/search", { params: { q: "rahka", own: "true" }, signal }]);
  });

  it("sends favourites=true with Favourites, and never favourites=false", async () => {
    await searchFoodsSplit("rahka", { favourites: true });
    await searchFoodsSplit("rahka", { favourites: false });
    expect(jest.mocked(api.get).mock.calls).toEqual([
      ["/foods/search", { params: { q: "rahka", own: "true", favourites: "true" }, signal: undefined }],
      ["/foods/search", { params: { q: "rahka", own: "true" }, signal: undefined }],
    ]);
  });
});
