"use client";

import { useFailureLine } from "@/hooks/useFailureLine";
import { useToday } from "@/hooks/useToday";
import { getErrorCode } from "@/lib/errors";
import { foodDetailQuery } from "@/lib/queryOptions";
import type { FoodDetail, FoodSummary } from "@hovimestari/types";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFoodFavourite } from "./useFoodFavourite";

// ---------------------------------------------------------------------------
// useFoodViewState: what a view of one food holds around its body, for the
// log sheet's food view and the Library's (`FoodSheet`, `FoodViewSheet`).
//
// - `detail`: the food's detail, read while a food is on show.
// - The star (`favouriteOf`, `toggleFavourite`): a press shows its mark at
//   once, before any cache moves, until its answer lands. The marks follow
//   every favourite's rules (`useFoodFavourite`). While writes wait the star
//   dims (`favouriteHeld`) and a press sends nothing.
// - `favouriteError`: the line for the last press of this food that failed,
//   or that could not be sent, cleared by the next press. It is the line a
//   row's star shows in its toast (`useFavouriteMarks`), so one failure reads
//   one way in both places. A press of another food starts clean.
// - With `onFailure`, a failed press says its line there instead, in the
//   status line's own short words (`useFailureLine("status", "save")`), and
//   `favouriteError` stays null. The log sheet's food view passes it, so its
//   line shows where the meal and recipe views show theirs, and nothing in
//   its body moves.
// - A food found gone, by its detail or a mark, calls `onGone` once, while
//   the view is `active`.
// ---------------------------------------------------------------------------

export interface FoodViewState {
  detail: UseQueryResult<FoodDetail>;
  /** Whether the star shows on for `food`: a press still out first, else the food's own mark. */
  favouriteOf: (food: FoodSummary) => boolean;
  /** Turns the star of `food`, from what it shows. */
  toggleFavourite: (food: FoodSummary) => void;
  /** Writes wait: the star dims. */
  favouriteHeld: boolean;
  /** The last failed press's line, or null. */
  favouriteError: string | null;
}

/** The last press of the food on show. */
interface Press {
  id: string;
  /** Which press of the view this is, so an earlier answer never overwrites a later press. */
  seq: number;
  /** The mark on its way, or null once its answer has landed. */
  pending: boolean | null;
  error: string | null;
  gone: boolean;
}

export function useFoodViewState(
  /** The food on show, or null while none is. */
  id: string | null,
  { active, onGone, onFailure }: { active: boolean; onGone: (id: string) => void; onFailure?: (line: string) => void },
): FoodViewState {
  const { holding } = useToday();
  const statusLine = useFailureLine("status", "save");
  const said = useRef(onFailure);
  const detail = useQuery({ ...foodDetailQuery(id ?? ""), enabled: id !== null });
  const press = useFoodFavourite();
  const [last, setLast] = useState<Press | null>(null);
  const seq = useRef(0);
  // A press belongs to the food it was about.
  const mine = last !== null && last.id === id ? last : null;

  function toggleFavourite(food: FoodSummary): void {
    const now = ++seq.current;
    const sent = press({ ...food, isFavourite: favouriteOf(food) });
    if (!sent.sent) {
      if (said.current && sent.failure !== null) said.current(statusLine(sent.error));
      const error = said.current ? null : sent.failure;
      setLast({ id: food.id, seq: now, pending: null, error, gone: false });
      return;
    }
    setLast({ id: food.id, seq: now, pending: sent.favourite, error: null, gone: false });
    void sent.answer.then((answer) => {
      const failure = answer.ok || answer.gone ? null : answer.failure;
      // Said only while this press is the view's last: a later press decides the line.
      if (said.current && failure !== null && !answer.ok && seq.current === now) said.current(statusLine(answer.error));
      setLast((p) => {
        if (p === null || p.id !== food.id) return p;
        const gone = !answer.ok && answer.gone;
        // A later press decides the star and the line. A gone food is gone whichever press found it.
        if (p.seq !== now) return gone ? { ...p, gone } : p;
        return { ...p, pending: null, error: said.current ? null : failure, gone };
      });
    });
  }

  function favouriteOf(food: FoodSummary): boolean {
    return mine?.pending ?? food.isFavourite;
  }

  const gone = id !== null && (getErrorCode(detail.error) === "food_not_found" || mine?.gone === true);
  const goneRef = useRef(onGone);
  useLayoutEffect(() => {
    goneRef.current = onGone;
    said.current = onFailure;
  });
  useEffect(() => {
    if (active && gone && id !== null) goneRef.current(id);
    // Runs when the food turns out to be gone, not on every render.
  }, [gone]);

  return {
    detail,
    favouriteOf,
    toggleFavourite,
    favouriteHeld: holding,
    favouriteError: mine?.error ?? null,
  };
}
