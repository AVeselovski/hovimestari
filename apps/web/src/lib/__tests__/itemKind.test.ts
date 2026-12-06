import { detailOf, favouriteOf, fineliFood, offFood, ownFood } from "@/components/foods/__tests__/support";
import {
  FavouriteFoodSchema,
  FOOD_SOURCES,
  FoodDetailSchema,
  FoodSummarySchema,
  type Entry,
  type FoodSource,
  type FoodSummary,
  type Suggestion,
} from "@hovimestari/types";
import { entryKind, foodKind, sourceKind, suggestionKind } from "../itemKind";

const food = (source: FoodSource): Entry["food"] => ({ id: "f", source, retired: false, deleted: false });
const entry = (kind: Entry["kind"], source?: FoodSource): Pick<Entry, "kind" | "food"> => ({
  kind,
  food: source ? food(source) : null,
});

describe("itemKind", () => {
  it.each<[FoodSource, string]>([
    ["fineli", "food"],
    ["open_food_facts", "food"],
    ["user", "ownFood"],
  ])("maps a food from %s to %s", (source, kind) => {
    expect(foodKind({ source })).toBe(kind);
    expect(entryKind(entry("food", source))).toBe(kind);
  });

  it.each<[FoodSource, string]>([
    ["fineli", "fineliFood"],
    ["open_food_facts", "offFood"],
    ["user", "ownFood"],
  ])("marks a food row from %s as %s, by its source", (source, kind) => {
    expect(sourceKind({ source })).toBe(kind);
  });

  it("draws a food from a source this build does not know as an unmarked food, never as another source", () => {
    // A server one deploy ahead can send a source this build has no case for.
    expect(sourceKind({ source: "later" as FoodSource })).toBe("food");
  });

  it("keeps a Fineli food and an Open Food Facts product one unmarked kind on the Day tab and in From your library", () => {
    const of = (s: unknown): Suggestion => s as Suggestion;
    for (const source of ["fineli", "open_food_facts"] as const) {
      expect(entryKind(entry("food", source))).toBe("food");
      expect(suggestionKind(of({ kind: "food", food: { source } }))).toBe("food");
      expect(sourceKind({ source })).not.toBe("food");
    }
  });

  it("never takes an Open Food Facts or a Fineli food for the person's own, nor an own food for the catalogue", () => {
    expect(foodKind({ source: "open_food_facts" })).not.toBe("ownFood");
    expect(foodKind({ source: "fineli" })).not.toBe("ownFood");
    expect(foodKind({ source: "user" })).not.toBe("food");
    expect(entryKind(entry("food", "user"))).not.toBe("food");
  });

  it.each<[Entry["kind"], string]>([
    ["recipe", "recipe"],
    ["saved_meal", "meal"],
    ["estimate", "estimate"],
  ])("maps a %s entry to %s", (kind, expected) => {
    expect(entryKind(entry(kind))).toBe(expected);
  });

  it("counts a food entry with no food named as a catalogue food", () => {
    expect(entryKind(entry("food"))).toBe("food");
  });

  it("maps a library item on the Day tab by its kind and its food's source", () => {
    const of = (s: unknown): Suggestion => s as Suggestion;
    expect(suggestionKind(of({ kind: "recipe" }))).toBe("recipe");
    expect(suggestionKind(of({ kind: "saved_meal" }))).toBe("meal");
    expect(suggestionKind(of({ kind: "food", food: { source: "user" } }))).toBe("ownFood");
    expect(suggestionKind(of({ kind: "food", food: { source: "open_food_facts" } }))).toBe("food");
  });

  // `foodKind` reads `source` only, and the `isOwn` it is compared with here comes from the fixtures.
  // So this block checks two things: the fixtures of every food shape the app receives keep the two in
  // step, and every member of `FOOD_SOURCES` has a decided kind, so a new source fails the suite until
  // someone decides it. The real guard that `isOwn` is true exactly for a "user" food is on the server:
  // the database constraint `foods_owner_matches_source` and the backend's `isOwn` assertions, such as
  // those in `apps/backend/src/routes/__tests__/foods.db.test.ts`.
  describe("fixtures of every food shape, and a decided kind for every source", () => {
    const shapes: [string, FoodSummary][] = [
      ["a Fineli food in a list", FoodSummarySchema.parse(fineliFood("Rahka"))],
      ["an own food in a list", FoodSummarySchema.parse(ownFood("Mummon puuro"))],
      ["a Fineli food's detail", FoodDetailSchema.parse(detailOf(fineliFood("Rahka")))],
      ["an own food's detail", FoodDetailSchema.parse(detailOf(ownFood("Mummon puuro")))],
      ["an Open Food Facts product's detail", FoodDetailSchema.parse(offFood("Kaurajuoma", "6408430000000"))],
      ["a favourite Fineli food", FavouriteFoodSchema.parse(favouriteOf(fineliFood("Rahka")))],
      ["a favourite own food", FavouriteFoodSchema.parse(favouriteOf(ownFood("Mummon puuro")))],
    ];

    it.each(shapes)("%s: its fixture keeps the kind and isOwn in step", (_name, food) => {
      expect(foodKind(food) === "ownFood").toBe(food.isOwn);
      expect(sourceKind(food) === "ownFood").toBe(food.isOwn);
    });

    it("covers every source, so a new one fails until its kind is decided", () => {
      const seen = new Set(shapes.map(([, food]) => food.source));
      expect([...seen].sort()).toEqual([...FOOD_SOURCES].sort());
      expect(shapes.some(([, food]) => food.isOwn)).toBe(true);
      expect(shapes.some(([, food]) => !food.isOwn)).toBe(true);
    });
  });
});
