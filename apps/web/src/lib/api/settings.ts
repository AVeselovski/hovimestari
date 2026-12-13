import { api } from "@/lib/api";
import type { ListLeftOutBody, Me, SettingsBody } from "@hovimestari/types";

/** `PATCH /users/me/settings`: the food-name language, the time zone, or both. Answers the account. */
export async function updateSettings(body: SettingsBody): Promise<Me> {
  const res = await api.patch<Me>("/users/me/settings", body);
  return res.data;
}

/**
 * `PUT /users/me/list-left-out`: what the gap's list and every fill leave
 * out, the whole choice, replacing the one stored. Answers the account.
 */
export async function setListLeftOut(body: ListLeftOutBody): Promise<Me> {
  const res = await api.put<Me>("/users/me/list-left-out", body);
  return res.data;
}
