"use client";

import { groceryListQuery } from "@/lib/queryOptions";
import type { GroceryList } from "@hovimestari/types";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";

/**
 * The person's one grocery list, worked out from the plan on every read. Read
 * again when the page is shown and when the connection returns
 * (`groceryListQuery`). Ticks waiting on this device are drawn over it by
 * the rows (useTick).
 */
export function useGroceryList(): UseQueryResult<GroceryList> {
  return useQuery(groceryListQuery());
}
