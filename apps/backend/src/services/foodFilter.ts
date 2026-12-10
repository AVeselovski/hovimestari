import type { FoodFilter } from "@hovimestari/types";
import type { SQL } from "drizzle-orm";
import { isFavourite } from "./foodRows.js";

/**
 * The food filter as one SQL test on `foods`, for the WHERE of a food read
 * before its LIMIT, so it narrows every food the read could find and never
 * only the first page. Favourites alone when `favourites` is true. Nothing to
 * test otherwise.
 */
export function foodFilterWhere(userId: string, filter: FoodFilter): SQL | undefined {
  return filter.favourites === true ? isFavourite(userId) : undefined;
}
