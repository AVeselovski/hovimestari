import type { Entry, FoodSource, Suggestion } from "@hovimestari/types";
import { entryKind, foodKind, suggestionKind } from "../itemKind";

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
});
