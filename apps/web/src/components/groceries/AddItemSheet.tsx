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
import type { GroceryActions } from "@/components/groceries/useGroceryActions";
import { FormSheet, type FormFailure, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { useFormDirty } from "@/hooks/useFormDirty";
import { getErrorCode } from "@/lib/errors";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// AddItemSheet: an item of the person's own, such as washing-up liquid. Name,
// Amount in their own words (optional) and Aisle, Other at first. Add sends
// it and closes the sheet, and a toast says it was added. The item joins
// its aisle in name order.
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
  const [values, setValues] = useState<GroceryFormValues>({ name: "", amount: "", aisle: "other" });
  const [errors, setErrors] = useState<GroceryFieldErrors>({});
  const [formError, setFormError] = useState<FormFailure | null>(null);
  const [saving, setSaving] = useState(false);
  const { dirty } = useFormDirty(JSON.stringify(values), true);

  function change(patch: Partial<GroceryFormValues>): void {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      if ("name" in patch) delete next.name;
      if ("amount" in patch) delete next.amount;
      return next;
    });
  }

  async function handleSubmit(): Promise<void> {
    if (saving) return;
    setFormError(null);
    const found = groceryFieldErrors(values, true);
    setErrors(found);
    if (found.name) return focusField(fieldId("name"));
    if (found.amount) return focusField(fieldId("amount"));
    setSaving(true);
    const amount = values.amount.trim();
    const done = await actions.addItem(listId, {
      name: values.name.trim(),
      amount: amount === "" ? null : amount,
      aisle: values.aisle,
    });
    if (!done.ok) {
      setSaving(false);
      const code = getErrorCode(done.cause);
      const field = groceryFieldOf(code);
      if (field && code) {
        setErrors({ [field]: code });
        focusField(fieldId(field));
      } else {
        setFormError({ line: done.failure, cause: done.cause });
      }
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
