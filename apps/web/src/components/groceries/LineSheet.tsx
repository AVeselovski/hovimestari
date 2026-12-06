"use client";

import { focusField } from "@/components/form/focus";
import {
  AisleField,
  AmountField,
  groceryFieldErrors,
  groceryFieldOf,
  NameField,
  type GroceryFieldErrors,
  type GroceryFormValues,
} from "@/components/groceries/GroceryFields";
import { planAmountLine, useGroceryWords } from "@/components/groceries/groceryFormat";
import type { GroceryActions, GroceryOutcome } from "@/components/groceries/useGroceryActions";
import type { ShownTick } from "@/components/groceries/useTick";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormSheet, type FormFailure, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { fieldHintClass, lineRoom, sectionStart } from "@/components/ui/styles";
import { useFormDirty } from "@/hooks/useFormDirty";
import { getErrorCode } from "@/lib/errors";
import type { GroceryLine, GroceryLineChangeBody, GroceryList } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// LineSheet: one line of the list, opened from its ⋯. Its title is the
// line's name.
//
// - Name, filled with the name shown. Emptied on a plan line, it puts the
//   plan's name back. An item needs one.
// - Amount, empty unless the person gave one. On a plan line, the line under
//   it says what the plan asks, and that leaving it empty uses that.
// - Aisle, the platform's own select of the eight aisles, kept for later
//   lists.
// - Leave off my lists, on a plan line only. Checked, Aisle is unavailable:
//   a line left off is in no aisle, and the save forgets its move.
// - A note naming the recipes the line is for.
// - Remove from list, or Remove item, in the footer. It sends at once, and
//   its toast offers Undo.
//
// Saving sends only what changed, in one request. Nothing changed closes the
// sheet. A save that leaves the line off and a removal take the line off the
// page: the caller moves focus to the next line (`focusAfter`).
// ---------------------------------------------------------------------------

export interface LineSheetProps extends FormSheetCallerProps {
  /** The line as it was when the sheet opened. */
  line: GroceryLine;
  /** The list as it is now. */
  list: GroceryList;
  /** What a line's row shows now, the outbox's press included. */
  shownOf: (line: GroceryLine) => ShownTick;
  actions: GroceryActions;
  /**
   * Read before a write, while the row is on the page: `leaving` when the
   * line leaves the page. Answers what to call once the write landed, which
   * moves focus where it belongs.
   */
  focusAfter: (leaving: boolean) => () => void;
}

/** "Chili con carne and Shakshuka": English copy, so English joins. */
const namesJoin = new Intl.ListFormat("en", { type: "conjunction" });

export function LineSheet({
  open,
  returnFocusTo,
  onClose,
  onSaved,
  line: opened,
  list,
  shownOf,
  actions,
  focusAfter,
}: LineSheetProps): ReactElement {
  const t = useTranslations("groceries.line.sheet");
  const tAdd = useTranslations("groceries.add");
  const words = useGroceryWords();
  const id = useId();
  const fieldId = (f: "name" | "amount" | "aisle") => `${id}-${f}`;
  // The line as the list holds it now, else as it was opened: a read can land under the sheet.
  const line = list.aisles.flatMap((a) => a.lines).find((l) => l.key === opened.key) ?? opened;
  const isItem = line.kind === "item";

  const [values, setValues] = useState<GroceryFormValues>(() => ({
    name: opened.name,
    amount: opened.own.amount ?? "",
    aisle: opened.aisle,
  }));
  const [leaveOff, setLeaveOff] = useState(false);
  const [errors, setErrors] = useState<GroceryFieldErrors>({});
  const [formError, setFormError] = useState<FormFailure | null>(null);
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const { dirty } = useFormDirty(JSON.stringify({ values, leaveOff }), true);

  const plan = isItem ? "" : planAmountLine(line, words);
  const amountHint = isItem ? null : plan === "" ? tAdd("amountHint") : t("amountHint", { amounts: plan });
  const names = line.sources.map((s) => s.name);

  function change(patch: Partial<GroceryFormValues>): void {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      if ("name" in patch) delete next.name;
      if ("amount" in patch) delete next.amount;
      return next;
    });
  }

  /** What the save changes, field by field: only what differs from the line as opened. */
  function changes(): Omit<GroceryLineChangeBody, "key"> {
    const name = values.name.trim();
    const amount = values.amount.trim() === "" ? null : values.amount.trim();
    return {
      ...(name !== opened.name && { name: name === "" ? null : name }),
      ...(amount !== opened.own.amount && { amount }),
      ...(!leaveOff && values.aisle !== opened.aisle && { aisle: values.aisle }),
    };
  }

  /** A refusal: a field's line when it names a field, else the footer's. */
  function refused(done: Extract<GroceryOutcome, { ok: false }>): void {
    const code = getErrorCode(done.cause);
    const field = groceryFieldOf(code);
    if (field && code) {
      setErrors({ [field]: code });
      focusField(fieldId(field));
    } else {
      setFormError({ line: done.failure, cause: done.cause });
    }
  }

  async function handleSubmit(): Promise<void> {
    if (busy) return;
    setFormError(null);
    const found = groceryFieldErrors(values, isItem);
    setErrors(found);
    if (found.name) return focusField(fieldId("name"));
    if (found.amount) return focusField(fieldId("amount"));
    const body = changes();
    if (!leaveOff && Object.keys(body).length === 0) {
      onClose();
      return;
    }
    const landed = focusAfter(leaveOff);
    setBusy("save");
    const done = leaveOff
      ? await actions.leaveOff(list, line, shownOf(line), { name: body.name, amount: body.amount })
      : list.list
        ? await actions.changeLine(list.list.id, { key: line.key, ...body })
        : null;
    if (done && !done.ok) {
      setBusy(null);
      refused(done);
      return;
    }
    // Still busy: the sheet slides out showing what was on screen.
    onSaved?.();
    onClose();
    landed();
  }

  async function handleRemove(): Promise<void> {
    if (busy) return;
    setFormError(null);
    const landed = focusAfter(true);
    setBusy("remove");
    const done = await actions.removeLine(list, line, shownOf(line));
    if (!done.ok) {
      setBusy(null);
      setFormError({ line: done.failure, cause: done.cause });
      return;
    }
    onClose();
    landed();
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title={opened.name}
      returnFocusTo={returnFocusTo}
      dirty={dirty}
      submitting={busy !== null}
      onSubmit={handleSubmit}
      formError={formError}
      idle={t("save")}
      busy={busy === "save" ? t("saving") : t("save")}
      // Nobody removes a line while typing: the row gives its room to the keyboard.
      footerStart={{
        label: isItem ? t("removeItem") : t("remove"),
        onPress: () => void handleRemove(),
        yieldsToKeyboard: true,
      }}
      // A long name keeps two lines, so the fields under the title stay in reach.
      sheet={{ panelClassName: "md:max-w-md", titleClassName: "line-clamp-2 break-words" }}
    >
      {({ autoFocus }) => (
        <>
          <NameField
            id={fieldId("name")}
            value={values.name}
            error={errors.name}
            autoFocus={autoFocus}
            onChange={(name) => change({ name })}
          />
          <AmountField
            id={fieldId("amount")}
            value={values.amount}
            hint={amountHint}
            error={errors.amount}
            onChange={(amount) => change({ amount })}
          />
          <AisleField
            id={fieldId("aisle")}
            value={values.aisle}
            hint={isItem ? null : t("aisleHint")}
            disabled={leaveOff}
            onChange={(aisle) => change({ aisle })}
          />
          {!isItem && (
            <div>
              <Checkbox
                id={`${id}-off`}
                checked={leaveOff}
                onChange={setLeaveOff}
                aria-describedby={`${id}-off-line`}
                className="flex min-h-11 items-center gap-3 text-base font-semibold text-ink"
              >
                <span>{t("leaveOff")}</span>
              </Checkbox>
              <p id={`${id}-off-line`} className={`${fieldHintClass} ${lineRoom}`}>
                {t("leaveOffHint")}
              </p>
            </div>
          )}
          {names.length > 0 && (
            <p data-line-sources="" className={`${sectionStart} text-sm text-ink-muted`}>
              {t("sources", { names: namesJoin.format(names) })}
            </p>
          )}
        </>
      )}
    </FormSheet>
  );
}
