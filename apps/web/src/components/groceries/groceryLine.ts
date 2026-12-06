import { seenToKeep, type GroceryLine, type GrocerySeen } from "@hovimestari/types";

/**
 * What the line showed when it was pressed: the list's days and each
 * recipe's amounts on it. A tick sends it, and so will a removal. It keeps
 * what the server keeps (`seenToKeep`): recipes that give the line no
 * amounts are left out, and recipe ids are in lower case.
 */
export function seenOf(line: GroceryLine, days: { from: string; to: string }): GrocerySeen {
  return seenToKeep({
    from: days.from,
    to: days.to,
    recipes: line.sources.map((s) => ({ recipeId: s.id, amounts: s.amounts })),
  });
}
