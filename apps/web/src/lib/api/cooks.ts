import { api } from "@/lib/api";
import type { Cook, CookBody, CookEditBody, CookEditResult, CookWriteResult } from "@hovimestari/types";

/**
 * `POST /cooks`: logs a batch, with the id the app chose, and puts
 * its servings on days in the same request: the entries it attaches, a
 * status for any of those, and the new ones it adds. Sent again with the
 * same id, it writes nothing and answers the same batch with `outcome:
 * "replayed"`.
 */
export async function createCook(body: CookBody): Promise<CookWriteResult> {
  const res = await api.post<CookWriteResult>("/cooks", body);
  return res.data;
}

/** `GET /cooks/:id`: one batch, with its lines, its figures, what it changed from its recipe and every entry from it. */
export async function getCook(id: string): Promise<Cook> {
  const res = await api.get<Cook>(`/cooks/${id}`);
  return res.data;
}

/**
 * `PUT /entries/:id/cook`: the batch of one entry, whole. Only that entry
 * changes. When its batch feeds another entry, the server gives it a batch of
 * its own, so the answer's batch may have a new id. The answer holds the
 * entry's one day. Sent again, it answers `unchanged`.
 */
export async function updateEntryCook(entryId: string, body: CookEditBody): Promise<CookEditResult> {
  const res = await api.put<CookEditResult>(`/entries/${entryId}/cook`, body);
  return res.data;
}
