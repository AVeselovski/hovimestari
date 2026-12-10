import { createTestQueryClient } from "@/__tests__/helpers/queryClient";
import { detailOf, fineliFood, ownFood } from "@/components/foods/__tests__/support";
import type { FoodList, FoodSearchResult } from "@hovimestari/types";
import { dropFood, putFavourite, putNewFoodInSearches, putSavedFood } from "../foodCache";
import { isFavouritesSearchKey, isSplitSearchKey, queryKeys } from "../queryKeys";

// A search's answer holds two lists, the foods with every word and the foods
// with all but one. A write that knows a food's new state puts it into both,
// in every cached search.

const key = queryKeys.foodSearch("oma rahka 2");
const other = queryKeys.foodSearch("rahka");

function seeded() {
  const client = createTestQueryClient();
  const quark = fineliFood("Rahka, maustamaton");
  const mine = ownFood("Oma rahka");
  const twin = ownFood("Oma rahka, toinen");
  client.setQueryData<FoodSearchResult>(key, { foods: [quark], near: [mine, twin] });
  client.setQueryData<FoodSearchResult>(other, { foods: [quark, mine], near: [] });
  const read = (k: readonly unknown[]) => client.getQueryData<FoodSearchResult>(k)!;
  return { client, quark, mine, twin, read };
}

describe("foodCache, the near list of a cached search", () => {
  it("renames a saved own food in the near list, and where it is among the foods", () => {
    const { client, mine, twin, quark, read } = seeded();
    putSavedFood(client, detailOf({ ...mine, name: "Oma maitorahka" }));
    expect(read(key).near.map((f) => f.name)).toEqual(["Oma maitorahka", twin.name]);
    expect(read(key).foods).toEqual([quark]);
    expect(read(other).foods.map((f) => f.name)).toEqual([quark.name, "Oma maitorahka"]);
  });

  it("drops a deleted food from the near list and leaves the rest in their order", () => {
    const { client, mine, twin, quark, read } = seeded();
    dropFood(client, mine.id);
    expect(read(key)).toEqual({ foods: [quark], near: [twin] });
    expect(read(other)).toEqual({ foods: [quark], near: [] });
  });

  it("flips a favourite's star in the near list", () => {
    const { client, twin, read } = seeded();
    putFavourite(client, twin, true);
    expect(read(key).near.map((f) => f.isFavourite)).toEqual([false, true]);
    putFavourite(client, twin, false);
    expect(read(key).near.map((f) => f.isFavourite)).toEqual([false, false]);
  });

  it("leaves an answer that holds no row of the food as the object it was", () => {
    const { client, read } = seeded();
    const before = read(key);
    dropFood(client, fineliFood("Kaurahiutale").id);
    expect(read(key)).toBe(before);
  });

  it("puts a new own food among the foods of the search for its name, and keeps the near foods under it", () => {
    const client = createTestQueryClient();
    const near = fineliFood("Rahka, maustamaton");
    const made = detailOf(ownFood("Oma rahka 2"));
    client.setQueryData<FoodSearchResult>(key, { foods: [], near: [near] });
    expect(putNewFoodInSearches(client, made).size).toBe(1);
    const held = client.getQueryData<FoodSearchResult>(key)!;
    expect(held.foods.map((f) => f.id)).toEqual([made.id]);
    expect(held.near).toEqual([near]);
  });

  it("takes a food renamed to the searched text out of the near list as it goes among the foods", () => {
    const client = createTestQueryClient();
    const other = fineliFood("Rahka, maustamaton");
    const mine = ownFood("Oma rahka");
    client.setQueryData<FoodSearchResult>(key, { foods: [], near: [mine, other] });
    const renamed = detailOf({ ...mine, name: "Oma rahka 2" });
    putSavedFood(client, renamed);
    putNewFoodInSearches(client, renamed);
    const held = client.getQueryData<FoodSearchResult>(key)!;
    expect(held.foods.map((f) => [f.id, f.name])).toEqual([[mine.id, "Oma rahka 2"]]);
    // A food is never in both lists.
    expect(held.near).toEqual([other]);
  });
});

describe("foodCache, the Library's lists", () => {
  const split = queryKeys.foodSearch("Oma rahka", { own: true });
  const scanned = queryKeys.foodScannedList(5);

  function library() {
    const client = createTestQueryClient();
    const product = fineliFood("Valio rahka", { source: "open_food_facts", otherName: null });
    const mine = ownFood("Oma rahka");
    const quark = fineliFood("Rahka, maustamaton");
    client.setQueryData<FoodList>(scanned, { foods: [product] });
    client.setQueryData<FoodList>(queryKeys.foodOwn(), { foods: [mine] });
    client.setQueryData<Required<FoodSearchResult>>(split, { own: [mine], foods: [quark], near: [] });
    const list = (k: readonly unknown[]) => client.getQueryData<FoodList>(k)!.foods;
    const answer = () => client.getQueryData<Required<FoodSearchResult>>(split)!;
    return { client, product, mine, quark, list, answer };
  }

  it("flips a star in Recently scanned", () => {
    const { client, product, list } = library();
    putFavourite(client, product, true);
    expect(list(scanned).map((f) => f.isFavourite)).toEqual([true]);
  });

  it("renames a food in Recently scanned and in a split search's own list, and drops it from both", () => {
    const { client, product, mine, list, answer } = library();
    putSavedFood(client, detailOf({ ...mine, name: "Oma maitorahka" }));
    expect(answer().own.map((f) => f.name)).toEqual(["Oma maitorahka"]);
    putSavedFood(client, detailOf({ ...product, name: "Valio maitorahka" }));
    expect(list(scanned).map((f) => f.name)).toEqual(["Valio maitorahka"]);
    dropFood(client, product.id);
    dropFood(client, mine.id);
    expect(list(scanned)).toEqual([]);
    expect(answer().own).toEqual([]);
  });

  it("puts a new own food into the split search for its name when its own list is empty, and no other", () => {
    const client = createTestQueryClient();
    const quark = fineliFood("Rahka, maustamaton");
    const made = detailOf(ownFood("Oma rahka 2"));
    const exact = queryKeys.foodSearch(" OMA rahka 2 ", { own: true });
    const wider = queryKeys.foodSearch("rahka", { own: true });
    client.setQueryData<Required<FoodSearchResult>>(exact, { own: [], foods: [quark], near: [] });
    client.setQueryData<Required<FoodSearchResult>>(wider, { own: [], foods: [quark], near: [] });
    putNewFoodInSearches(client, made);
    const held = client.getQueryData<Required<FoodSearchResult>>(exact)!;
    expect(held.own.map((f) => f.id)).toEqual([made.id]);
    // An own food is never among a split answer's other matches.
    expect(held.foods).toEqual([quark]);
    expect(client.getQueryData<Required<FoodSearchResult>>(wider)!.own).toEqual([]);
  });
});

describe("foodCache, a search of favourites only", () => {
  const all = queryKeys.foodSearch("rahka", { own: true });
  const favourites = queryKeys.foodSearch("rahka", { own: true, favourites: true });

  it("keys the search with Favourites apart from the one without, and the plain key never names the filter", () => {
    expect(favourites).toEqual(["foods", "search", "rahka", "own", "favourites"]);
    expect(all).toEqual(["foods", "search", "rahka", "own"]);
    expect(queryKeys.foodSearch("rahka", { own: true, favourites: false })).toEqual(all);
    expect(isFavouritesSearchKey(favourites)).toBe(true);
    expect(isFavouritesSearchKey(all)).toBe(false);
    expect(isSplitSearchKey(favourites)).toBe(true);
  });

  it("drops a food whose mark is cleared from the favourites search only, and adds none when one is set", () => {
    const client = createTestQueryClient();
    const mine = ownFood("Oma rahka", { isFavourite: true });
    const quark = fineliFood("Rahka, maustamaton", { isFavourite: true });
    client.setQueryData<FoodSearchResult>(all, { own: [mine], foods: [quark], near: [] });
    client.setQueryData<FoodSearchResult>(favourites, { own: [mine], foods: [quark], near: [] });
    const read = (k: readonly unknown[]) => client.getQueryData<FoodSearchResult>(k)!;
    putFavourite(client, quark, false);
    expect(read(favourites).foods).toEqual([]);
    expect(read(favourites).own).toEqual([mine]);
    expect(read(all).foods).toEqual([{ ...quark, isFavourite: false }]);
    putFavourite(client, quark, true);
    expect(read(favourites).foods).toEqual([]);
    expect(read(all).foods).toEqual([quark]);
  });
});
