"use client";

import { focusField } from "@/components/form/focus";
import { useTickOutbox, useTickVersion } from "@/components/groceries/TickOutboxProvider";
import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import { FormSheet, type FormFailure, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { NativeDateInput } from "@/components/ui/NativeDateInput";
import { labelClass, pairRow } from "@/components/ui/styles";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { useFormDirty } from "@/hooks/useFormDirty";
import { daysFrom, isIsoDate } from "@/lib/localDate";
import { MAX_GROCERY_DAYS, type GroceryList } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// DaysSheet: the days the list shops for. From and To are the platform's
// own date fields, opening on the list's days, or on the days the server
// suggests when there is no list.
//
// Days that make a span the list can cover and share none with the list's
// days start a new list, and the list's ticks, changes and items go with the
// old one. When anything would go, the sheet says so under the fields before
// the press, and Save reads "Start new list". Days that overlap keep the
// list. Days that make no span show only their error.
// ---------------------------------------------------------------------------

/**
 * Whether the shown list holds anything a new list would not: a tick, the
 * person's own words, an item, or a batch count they set. `waiting` counts
 * this device's ticks the server has not confirmed yet, whether or not they
 * show the waiting cue. A confirmed tick is in the cached list. A removal is
 * not in the read, so a list that holds only removals does not count.
 */
export function listHoldsChanges(list: GroceryList, waiting: number): boolean {
  if (waiting > 0) return true;
  const lines = list.aisles.flatMap((a) => a.lines);
  return (
    lines.some(
      (l) => l.ticked || l.more !== null || l.kind === "item" || l.own.name !== null || l.own.amount !== null,
    ) || list.recipes.some((r) => r.setBefore !== null || r.batches !== r.planBatches)
  );
}

/** Whether `from` to `to` shares no day with the list's days. False with no list. */
export function sharesNoDay(list: GroceryList, from: string, to: string): boolean {
  if (!list.list) return false;
  return to < list.list.from || from > list.list.to;
}

/** Whether `from` to `to` is a span the list can cover: 1 to 14 days, the last on or after the first. */
function validSpan(from: string, to: string): boolean {
  return isIsoDate(from) && isIsoDate(to) && to >= from && daysFrom(from, to) < MAX_GROCERY_DAYS;
}

export interface DaysSheetProps extends FormSheetCallerProps {
  /** The list as it was when the sheet opened. */
  list: GroceryList;
  actions: GroceryActions;
}

export function DaysSheet({ open, returnFocusTo, onClose, onSaved, list, actions }: DaysSheetProps): ReactElement {
  const t = useTranslations("groceries.days");
  const { outbox } = useTickOutbox();
  // The count below is read from the outbox: redraw whenever it changes.
  useTickVersion();
  const waiting = outbox && list.list ? outbox.unsavedCount(list.list.id) : 0;
  const errorCopy = useErrorCopy();
  const id = useId();
  const fromId = `${id}-from`;
  const toId = `${id}-to`;
  const start = list.list ?? list.suggested;
  const [from, setFrom] = useState(start.from);
  const [to, setTo] = useState(start.to);
  const [fromError, setFromError] = useState<string | null>(null);
  const [toError, setToError] = useState<string | null>(null);
  const [formError, setFormError] = useState<FormFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const { dirty } = useFormDirty(`${from}|${to}`, true);
  // Days that are not a list's span start nothing: the error says what to change.
  const startsNew = validSpan(from, to) && sharesNoDay(list, from, to) && listHoldsChanges(list, waiting);

  async function handleSubmit(): Promise<void> {
    setFormError(null);
    const fromBad = !isIsoDate(from);
    setFromError(fromBad ? errorCopy.forCode("invalid_date") : null);
    const toBad = !fromBad && !validSpan(from, to);
    setToError(toBad ? errorCopy.forCode(isIsoDate(to) ? "grocery_days_invalid" : "invalid_date") : null);
    if (fromBad) return focusField(fromId);
    if (toBad) return focusField(toId);
    setSaving(true);
    const done = await actions.setDays(list, from, to);
    if (!done.ok) {
      setSaving(false);
      setFormError({ line: done.failure, cause: done.cause });
      return;
    }
    // Still busy: the sheet slides out showing what was on screen.
    onSaved?.();
    onClose();
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title={t("title")}
      returnFocusTo={returnFocusTo}
      dirty={dirty}
      submitting={saving}
      onSubmit={handleSubmit}
      formError={formError}
      idle={startsNew ? t("startNew") : t("save")}
      busy={t("saving")}
      sheet={{ panelClassName: "md:max-w-md" }}
    >
      {({ autoFocus }) => (
        <>
          <div className={pairRow}>
            <div>
              <label htmlFor={fromId} className={labelClass}>
                {t("from")}
              </label>
              <NativeDateInput
                id={fromId}
                value={from}
                onValueChange={(value) => {
                  setFrom(value);
                  setFromError(null);
                }}
                error={fromError}
                autoFocus={autoFocus}
              />
            </div>
            <div>
              <label htmlFor={toId} className={labelClass}>
                {t("to")}
              </label>
              <NativeDateInput
                id={toId}
                value={to}
                onValueChange={(value) => {
                  setTo(value);
                  setToError(null);
                }}
                error={toError}
                hint={t("hint")}
              />
            </div>
          </div>
          {/* Holds three lines of its own type while empty: the sheet keeps the height it opened at, so
              words that came later would land below the fold. Three lines fit the warning at 320px. */}
          <p data-new-list="" aria-live="polite" className="min-h-[3lh] text-base text-ink">
            {startsNew ? t("newList") : ""}
          </p>
        </>
      )}
    </FormSheet>
  );
}
