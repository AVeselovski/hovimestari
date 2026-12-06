import type { Entry, FoodSource, Suggestion } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// What kind a row stands for, as a person tells the rows apart: a recipe, a
// saved meal, one of their own foods, a catalogue food (Fineli or Open Food
// Facts, one kind) or an estimate. `KindMark` draws it at the start of the
// row's amount line.
// ---------------------------------------------------------------------------

export type ItemKind = "recipe" | "meal" | "ownFood" | "food" | "estimate";

/** A food's kind by where its figures come from: the person's own, or the catalogue. */
export function foodKind(food: { source: FoodSource }): "ownFood" | "food" {
  return food.source === "user" ? "ownFood" : "food";
}

/** An entry's kind. A food entry whose food is not named (`food` null) counts as a catalogue food. */
export function entryKind(entry: Pick<Entry, "kind" | "food">): ItemKind {
  if (entry.kind === "recipe") return "recipe";
  if (entry.kind === "saved_meal") return "meal";
  if (entry.kind === "estimate") return "estimate";
  return entry.food ? foodKind(entry.food) : "food";
}

/** A library item's kind on the Day tab's "From your library". */
export function suggestionKind(suggestion: Suggestion): ItemKind {
  if (suggestion.kind === "recipe") return "recipe";
  if (suggestion.kind === "saved_meal") return "meal";
  return foodKind(suggestion.food);
}
