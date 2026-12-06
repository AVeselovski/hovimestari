import { isSplitSearchKey, queryKeys } from "@/lib/queryKeys";

describe("isSplitSearchKey", () => {
  it("knows the split answer's key from the plain search's", () => {
    expect(isSplitSearchKey(queryKeys.foodSearch("Rahka", { own: true }))).toBe(true);
    expect(isSplitSearchKey(queryKeys.foodSearch("Rahka"))).toBe(false);
  });

  it("still knows a split key that carries a filter after its marker", () => {
    expect(isSplitSearchKey([...queryKeys.foodSearch("rahka", { own: true }), { favourites: true }])).toBe(true);
  });

  it("knows no other family's key", () => {
    expect(isSplitSearchKey(["foods", "detail", "own"])).toBe(false);
    expect(isSplitSearchKey(["recipes", "search", "rahka", "own"])).toBe(false);
  });
});
