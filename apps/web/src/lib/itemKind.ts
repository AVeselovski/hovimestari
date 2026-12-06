import type { Entry, FoodSource, Suggestion } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// What kind a row stands for, as a person tells the rows apart: a recipe, a
// saved meal, one of their own foods, a catalogue food or an estimate.
// `KindMark` draws it at the start of the row's amount line.
//
// Two readings of a food. On the Day tab and in "From your library" a
// catalogue food is one kind, `food`, with no mark (`foodKind`). On a food
// row, where foods are searched or browsed, a food is told by its source:
// the person's own, a Fineli food or an Open Food Facts product
// (`sourceKind`), each with its own mark.
// ---------------------------------------------------------------------------

export type ItemKind = "recipe" | "meal" | "ownFood" | "fineliFood" | "offFood" | "food" | "estimate";

/**
 * A food row's kind, by where the food's figures come from: the person's own, Fineli or Open Food Facts.
 * A source this build does not know, from a newer server, is an unmarked food.
 */
export function sourceKind(food: { source: FoodSource }): "ownFood" | "fineliFood" | "offFood" | "food" {
  switch (food.source) {
    case "user":
      return "ownFood";
    case "fineli":
      return "fineliFood";
    case "open_food_facts":
      return "offFood";
    default: {
      // Every source has its case above: a new one is a type error here. A
      // newer server can still send a source this build has no case for, so
      // at run time it draws as a food with no mark, never as another
      // source's, which would say something false about its figures.
      const unknown: never = food.source;
      void unknown;
      return "food";
    }
  }
}

/** A food's kind by where its figures come from: the person's own, or the catalogue. */
export function foodKind(food: { source: FoodSource }): "ownFood" | "food" {
  return sourceKind(food) === "ownFood" ? "ownFood" : "food";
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
