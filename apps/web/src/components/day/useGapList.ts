import { suggestionsQuery } from "@/lib/queryOptions";
import type { DayGap, SuggestionList } from "@hovimestari/types";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { gapKey } from "./gapLine";

// ---------------------------------------------------------------------------
// useGapList: the list "From your library" shows, and whether it belongs to
// the plan on screen.
//
// The list without the items past the upper bound and the list with them are
// two queries, and one is read at a time. Ticked, the section shows the
// second once it has answered, and the first until then. So the fitting rows
// stay on screen while the longer list loads, and stay when its read fails.
// One key with the earlier answer as a placeholder would lose them on a
// failure. A closed day reads neither, since it shows no list. Both are
// keyed by the choice of what the list leaves out: a new choice reads both
// again, and the list read under the old one leaves the screen at once.
// ---------------------------------------------------------------------------

export interface GapList {
  /** The query whose answer is on screen. */
  shown: UseQueryResult<SuggestionList>;
  /** The query with the items past the bound. */
  over: UseQueryResult<SuggestionList>;
  /** The answer on screen. Undefined until one has come. */
  list: SuggestionList | undefined;
  /** The answer on screen holds the items past the bound: it is the ticked read's. */
  includeOver: boolean;
  /** The answer was ranked for the plan on screen, as far as its gap tells (`gapKey`). */
  current: boolean;
  /** The answer's own gap, as a key: what the rows' order is held for. */
  listReading: string;
  /** The answer is for another plan, and the read for this one is on its way. */
  waiting: boolean;
}

/**
 * The list for `date`, whose gap is `gap`, with the items past the bound when `ticked`, under the choice of
 * what the list leaves out whose key is `leftOut`.
 */
export function useGapList(date: string, gap: DayGap, plan: string, ticked: boolean, leftOut: string): GapList {
  const base = useQuery({ ...suggestionsQuery(date, false, leftOut), enabled: !ticked && !gap.closed });
  const over = useQuery({ ...suggestionsQuery(date, true, leftOut), enabled: ticked && !gap.closed });
  const includeOver = ticked && over.data !== undefined;
  const shown = includeOver ? over : base;
  const list = shown.data;
  const current = list !== undefined && gapKey(list.gap) === gapKey(gap);
  const listReading = list === undefined ? "none" : gapKey(list.gap);
  const fetching = shown.isFetching;

  // A plan the list was not answered for, with no read on its way: read it again, once for that plan.
  const readFor = useRef<string | null>(null);
  const refetch = shown.refetch;
  useEffect(() => {
    if (list === undefined || current || fetching || readFor.current === plan) return;
    readFor.current = plan;
    void refetch();
  }, [current, fetching, list, plan, refetch]);

  return { shown, over, list, includeOver, current, listReading, waiting: !current && fetching };
}
