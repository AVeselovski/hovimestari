"use client";

import { parseCount } from "@/components/entries/amount";
import type { EntryActions } from "@/hooks/entryActions";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { getCook } from "@/lib/api/cooks";
import { AnsweredRefusal, getErrorCode } from "@/lib/errors";
import { OfflineError } from "@/lib/failure";
import { afterCookUnconfirmed } from "@/lib/invalidation";
import { queryKeys } from "@/lib/queryKeys";
import { heldRecipeForForm, readRecipeForForm } from "@/lib/recipeRead";
import type { Cook, Entry, EntryStatus, Recipe } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { CookSheet } from "./CookSheet";

// ---------------------------------------------------------------------------
// useCookSheet: the batch sheet for the three places that open it,
// an entry's sheet, the log sheet's recipe view and the recipe's page. Each
// has a Log a batch button that calls `open`, and renders `sheet` where its
// own sheets go: in a sheet's stacked slot, or on the page.
//
// The batch starts from the recipe's lines, so the recipe is read first when
// the device holds no fresh copy (lib/recipeRead.ts), the button busy
// meanwhile, and the sheet opens on that answer. Nothing the sheet shows is
// filled in later. A read that fails opens nothing, and the place that
// asked says why where its own failures show.
//
// Edit batch, in the entry sheet of a serving from a batch, opens the sheet
// on that batch to change it for that entry alone. The batch is read fresh
// for every press, with the recipe beside it, and the sheet opens once both
// have answered. Either failing opens nothing, and a batch that cannot be
// read offline is a failed read: the sheet never opens to log a new batch
// from Edit batch.
//
// The entry can have moved to a batch of its own since its day was read, by
// a change made on another device or by a connected assistant. The batch
// asked for then no longer lists the entry, or is gone. Opening it would
// save old values over that change, so nothing opens: the entry sheet says
// to close and open it again, and the day is read again for that.
//
// The answer can arrive after the place that asked has moved on: its form
// was changed, its entry removed, its view left, another sheet opened. So
// the place is asked again when the answer arrives (`mayOpen`), and a later
// press takes the place of an earlier one. An answer that may no longer
// open the sheet does nothing at all, a failure included.
// ---------------------------------------------------------------------------

/** What a press on Log a batch, or Edit batch, opens the sheet on. */
export type CookOpening = {
  recipeId: string;
  /** The day the batch was made, to start with, when there is no entry. */
  day: string;
  /** What the first row of new servings starts with, when there is no entry. */
  start?: { servings: string; status: EntryStatus };
} & (
  | {
      cookId?: undefined;
      /** The entry Log a batch was pressed in: a plain entry of the recipe. */
      entry?: Entry;
    }
  | {
      /** The logged batch to change, from Edit batch. */
      cookId: string;
      /** The entry Edit batch was pressed in: the one entry a save changes. */
      entry: Entry;
    }
);

/** A batch's first row from a log block: the servings typed there when they are a count, else 1, and its state. */
export function batchStartOf(form: { amount: string; status: EntryStatus }): { servings: string; status: EntryStatus } {
  return { servings: typeof parseCount(form.amount) === "number" ? form.amount : "1", status: form.status };
}

/** What the sheet opens on: a logged batch always with the entry it is changed for, or a new one. */
type CookTarget = Pick<CookOpening, "day" | "start"> & { recipe: Recipe } & (
    { cook?: undefined; entry?: Entry } | { cook: Cook; entry: Entry }
  );

export interface CookSheetHandle {
  /**
   * Reads the recipe if it must, then opens the sheet. A second press while
   * it is read joins that read, and the sheet opens once.
   */
  open: (opener: HTMLElement, opening: CookOpening) => void;
  /** The recipe is being read for a press. */
  reading: boolean;
  isOpen: boolean;
  close: () => void;
  /** The sheet, kept while it slides out, or null. */
  sheet: ReactElement | null;
}

export interface CookSheetOptions {
  /**
   * The recipe could not be read for a press, with the line that says why.
   * Each place says it where its own failures show: an entry's sheet in its
   * footer, the log sheet on its status line, the recipe's page in a toast.
   */
  onReadFailed: (line: string, cause: unknown) => void;
  /** Given by a sheet the batch sheet is stacked on: it closes both in one update, then calls `announce`. */
  onLogged?: (announce: () => void) => void;
  /**
   * Whether the place that asked can still take the sheet, asked when a
   * recipe read answers: its own form unchanged, its view still on that
   * recipe, no other sheet open. Read as the latest render gave it.
   */
  mayOpen: (opening: CookOpening) => boolean;
}

export function useCookSheet(
  actions: Pick<EntryActions, "logCook" | "saveCook" | "holding">,
  { onReadFailed, onLogged, mayOpen }: CookSheetOptions,
): CookSheetHandle {
  const client = useQueryClient();
  const failureLine = useFailureLine("full", "other");
  const offline = useKnownOffline();
  const target = useSheetTarget<CookTarget>();
  const [reading, setReading] = useState(false);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Set after each render, never during one: an answer reads what the host says now.
  const host = useRef({ mayOpen, onReadFailed });
  useLayoutEffect(() => {
    host.current = { mayOpen, onReadFailed };
  });
  // One ticket per press that reads: only the latest press's answer counts.
  const presses = useRef(0);

  const { open: openTarget } = target;
  function open(opener: HTMLElement, opening: CookOpening): void {
    const held = opening.cookId === undefined && heldRecipeForForm(client, opening.recipeId, offline);
    if (held) {
      openTarget(opener, { ...opening, cook: undefined, recipe: held });
      return;
    }
    presses.current += 1;
    const ticket = presses.current;
    const current = (): boolean => mounted.current && ticket === presses.current;
    /** Whether this press's answer may still act: the host is there, no later press took its place, and the host agrees. */
    const may = (): boolean => current() && host.current.mayOpen(opening);
    setReading(true);
    const { cookId } = opening;
    // The batch is always read fresh: the sheet sends it back whole.
    const readCook =
      cookId === undefined || offline
        ? Promise.resolve(undefined)
        : client.fetchQuery({ queryKey: queryKeys.cook(cookId), queryFn: () => getCook(cookId), staleTime: 0 });
    void Promise.all([readRecipeForForm(client, opening.recipeId, offline), readCook])
      .then(([recipe, cook]) => {
        if (!may()) return;
        if (cook && !cook.entries.some((e) => e.id === opening.entry?.id)) throw new AnsweredRefusal("cook_not_found");
        const opened: CookTarget | null =
          recipe === null
            ? null
            : opening.cookId === undefined
              ? { ...opening, cook: undefined, recipe }
              : cook
                ? { ...opening, recipe, cook }
                : null;
        // Only a read the device could not make answers nothing: offline, with no copy at hand.
        if (opened === null) host.current.onReadFailed(failureLine(new OfflineError()), new OfflineError());
        else openTarget(opener, opened);
      })
      .catch((err: unknown) => {
        if (!may()) return;
        host.current.onReadFailed(failureLine(err), err);
        if (opening.entry && getErrorCode(err) === "cook_not_found") {
          void afterCookUnconfirmed(client, [opening.entry.date]);
        }
      })
      .finally(() => {
        if (current()) setReading(false);
      });
  }

  const shown = target.shown;
  const opened = shown?.value;
  const sheet = opened ? (
    <CookSheet
      key={`cook-${shown.key}`}
      open={target.isOpen}
      onClose={target.close}
      returnFocusTo={shown.opener}
      recipe={opened.recipe}
      // Edit batch: the batch with the entry it is changed for. Log a batch: the entry it opened from, if any.
      edit={opened.cook && { cook: opened.cook, entry: opened.entry }}
      entry={opened.cook ? undefined : opened.entry}
      day={opened.day}
      start={opened.start}
      actions={actions}
      onLogged={onLogged}
    />
  ) : null;
  return { open, reading, isOpen: target.isOpen, close: target.close, sheet };
}
