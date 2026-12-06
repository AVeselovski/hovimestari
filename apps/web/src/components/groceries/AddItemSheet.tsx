"use client";

import { AisleField, AmountField, NameField, useGroceryForm } from "@/components/groceries/GroceryFields";
import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import { FormSheet, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { useFormDirty } from "@/hooks/useFormDirty";
import { getErrorCode } from "@/lib/errors";
import { newId } from "@/lib/newId";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// AddItemSheet: an item of the person's own, such as washing-up liquid. Name,
// Amount in their own words (optional) and Aisle, Other at first. Add sends
// it and closes the sheet, and a toast says it was added. The item joins
// its aisle in name order.
//
// The item's id is chosen once per sheet, so an Add pressed again after an
// answer that was lost sends the same item, which the server answers as a
// replay rather than a second item. Changed fields under that id are another
// item, which the server refuses: the list is read again, so the first item
// shows, and the sheet takes a new id, so the next press adds this one.
// ---------------------------------------------------------------------------

export interface AddItemSheetProps extends FormSheetCallerProps {
  listId: string;
  actions: GroceryActions;
}

export function AddItemSheet({
  open,
  returnFocusTo,
  onClose,
  onSaved,
  listId,
  actions,
}: AddItemSheetProps): ReactElement {
  const t = useTranslations("groceries.add");
  const id = useId();
  const fieldId = (f: "name" | "amount" | "aisle") => `${id}-${f}`;
  const form = useGroceryForm({ name: "", amount: "", aisle: "other" }, true, fieldId);
  const { values, errors, change } = form;
  const [itemId, setItemId] = useState(newId);
  const [saving, setSaving] = useState(false);
  const { dirty } = useFormDirty(JSON.stringify(values), true);

  async function handleSubmit(): Promise<void> {
    if (saving || !form.check()) return;
    setSaving(true);
    const amount = values.amount.trim();
    const done = await actions.addItem(listId, {
      id: itemId,
      name: values.name.trim(),
      amount: amount === "" ? null : amount,
      aisle: values.aisle,
    });
    if (!done.ok) {
      setSaving(false);
      if (getErrorCode(done.cause) === "grocery_item_id_taken") setItemId(newId());
      form.refused(done);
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
      formError={form.formError}
      idle={t("save")}
      busy={t("saving")}
      sheet={{ panelClassName: "md:max-w-md" }}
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
            hint={t("amountHint")}
            error={errors.amount}
            onChange={(amount) => change({ amount })}
          />
          <AisleField id={fieldId("aisle")} value={values.aisle} hint={null} onChange={(aisle) => change({ aisle })} />
        </>
      )}
    </FormSheet>
  );
}
