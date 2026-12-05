import { api, type RequestOptions } from "@/lib/api";
import type { IsoDate, SuggestionList } from "@hovimestari/types";

/**
 * `GET /days/:date/suggestions`: the person's recipes, saved meals and
 * favourite foods ranked against the day's gap, each at its last amount.
 * With `includeOver`, the items that would take the plan past the upper
 * calorie bound follow the rest.
 */
export async function getSuggestions(
  date: IsoDate,
  includeOver: boolean,
  req?: RequestOptions,
): Promise<SuggestionList> {
  const res = await api.get<SuggestionList>(`/days/${date}/suggestions`, {
    params: { includeOver: String(includeOver) },
    signal: req?.signal,
  });
  return res.data;
}
