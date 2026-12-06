import { api, type RequestOptions } from "@/lib/api";
import type { GroceryDaysBody, GroceryLineChangeBody, GroceryList, GroceryTicksBody } from "@hovimestari/types";

// The grocery list's calls. Every write but a tick answers the whole list,
// which the caller puts in the cache. A tick answers 204.

/** `GET /groceries`: the person's one list, worked out from the plan now. `list` is null when there is none. */
export async function getGroceryList(req?: RequestOptions): Promise<GroceryList> {
  const res = await api.get<GroceryList>("/groceries", { signal: req?.signal });
  return res.data;
}

/** `PUT /groceries/list`: starts a list, or moves the one there is to new days. Answers the list. */
export async function setGroceryDays(body: GroceryDaysBody): Promise<GroceryList> {
  const res = await api.put<GroceryList>("/groceries/list", body);
  return res.data;
}

/** `PUT /groceries/list/:id/ticks`: ticks or unticks lines, each with what the device showed. Answers nothing. */
export async function setGroceryTicks(listId: string, body: GroceryTicksBody): Promise<void> {
  await api.put(`/groceries/list/${listId}/ticks`, body);
}

/** `PATCH /groceries/list/:id/lines`: a line's own name, amount, aisle or left-off choice. Answers the list. */
export async function changeGroceryLine(listId: string, body: GroceryLineChangeBody): Promise<GroceryList> {
  const res = await api.patch<GroceryList>(`/groceries/list/${listId}/lines`, body);
  return res.data;
}
