import { api, type RequestOptions } from "@/lib/api";
import type {
  GroceryBatchesBody,
  GroceryDaysBody,
  GroceryItemBody,
  GroceryLineChangeBody,
  GroceryList,
  GroceryRemovalsBody,
  GroceryTicksBody,
} from "@hovimestari/types";

// The grocery list's calls. Every write but a tick and Clear answers the
// whole list, which the caller puts in the cache. A tick and Clear answer 204.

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

/** `DELETE /groceries/list/:id`: clears the list. Answers nothing, also when it is already gone. */
export async function clearGroceryList(listId: string): Promise<void> {
  await api.delete(`/groceries/list/${listId}`);
}

/** `PUT /groceries/list/:id/batches`: a recipe's batch count, with what the person saw. Answers the list. */
export async function setGroceryBatches(listId: string, body: GroceryBatchesBody): Promise<GroceryList> {
  const res = await api.put<GroceryList>(`/groceries/list/${listId}/batches`, body);
  return res.data;
}

/** `PUT /groceries/list/:id/ticks`: ticks or unticks lines, each with what the device showed. Answers nothing. */
export async function setGroceryTicks(listId: string, body: GroceryTicksBody): Promise<void> {
  await api.put(`/groceries/list/${listId}/ticks`, body);
}

/** `PUT /groceries/list/:id/removals`: removes lines, or takes a removal back. Answers the list. */
export async function setGroceryRemovals(listId: string, body: GroceryRemovalsBody): Promise<GroceryList> {
  const res = await api.put<GroceryList>(`/groceries/list/${listId}/removals`, body);
  return res.data;
}

/** `POST /groceries/list/:id/items`: an item of the person's own, under the id the device chose. Answers the list. */
export async function addGroceryItem(listId: string, body: GroceryItemBody): Promise<GroceryList> {
  const res = await api.post<GroceryList>(`/groceries/list/${listId}/items`, body);
  return res.data;
}

/** `PATCH /groceries/list/:id/lines`: a line's own name, amount, aisle or left-off choice. Answers the list. */
export async function changeGroceryLine(listId: string, body: GroceryLineChangeBody): Promise<GroceryList> {
  const res = await api.patch<GroceryList>(`/groceries/list/${listId}/lines`, body);
  return res.data;
}
