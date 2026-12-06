"use client";

import { Field } from "@/components/form/Field";
import { focusField } from "@/components/form/focus";
import type { GroceryOutcome } from "@/components/groceries/useGroceryActions";
import type { FormFailure } from "@/components/ui/FormSheet";
import { SelectField } from "@/components/ui/SelectField";
import { fieldErrorClass, fieldHintClass, inputClass, labelClass, lineRoom } from "@/components/ui/styles";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { getErrorCode } from "@/lib/errors";
import {
  GROCERY_AISLES,
  MAX_GROCERY_AMOUNT_LENGTH,
  MAX_GROCERY_NAME_LENGTH,
  type ErrorCode,
  type GroceryAisle,
} from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useState, type Dispatch, type ReactElement, type SetStateAction } from "react";

// ---------------------------------------------------------------------------
// The fields the line sheet and the add item sheet share: Name, Amount and
// Aisle, each with one line under it that keeps its room, and the form
// state both keep (`useGroceryForm`): the values, the refusals under the
// fields, the check before a send and where an answered refusal goes.
//
// Amount's hint can be longer than one line, such as "From the plan: 15 g +
// 1 tbsp · 28.5 g in all. Leave it empty to use that.". Its line keeps the
// room of the hint whichever it shows, the hint or a refusal, so a refusal
// that replaces it moves nothing under it.
// ---------------------------------------------------------------------------

/** What a grocery form holds while it is typed. */
export interface GroceryFormValues {
  name: string;
  amount: string;
  aisle: GroceryAisle;
}

export type GroceryFieldErrors = Partial<Record<"name" | "amount", ErrorCode>>;

/**
 * The refusals for a form's values, before anything is sent. A plan line
 * may have no name of its own (`nameRequired` false): an empty Name puts the
 * plan's name back.
 */
export function groceryFieldErrors(values: GroceryFormValues, nameRequired: boolean): GroceryFieldErrors {
  const errors: GroceryFieldErrors = {};
  const name = values.name.trim();
  if (name === "" && nameRequired) errors.name = "grocery_name_required";
  else if ([...name].length > MAX_GROCERY_NAME_LENGTH) errors.name = "grocery_name_too_long";
  if ([...values.amount.trim()].length > MAX_GROCERY_AMOUNT_LENGTH) errors.amount = "grocery_amount_too_long";
  return errors;
}

/** Which field an answered error code belongs to, if any. */
export function groceryFieldOf(code: string | undefined): "name" | "amount" | null {
  if (code === "grocery_name_required" || code === "grocery_name_too_long") return "name";
  if (code === "grocery_amount_too_long") return "amount";
  return null;
}

export interface GroceryForm {
  values: GroceryFormValues;
  errors: GroceryFieldErrors;
  /** The footer's line, or null. */
  formError: FormFailure | null;
  setFormError: Dispatch<SetStateAction<FormFailure | null>>;
  /** Changes fields, and clears the refusal under each one changed. */
  change: (patch: Partial<GroceryFormValues>) => void;
  /** Checks the values before a send: false shows the refusals and focuses the first field refused. */
  check: () => boolean;
  /** A refusal answered: under its field, focused, when its code names one, else in the footer. */
  refused: (outcome: Extract<GroceryOutcome, { ok: false }>) => void;
}

/** The state of a grocery form whose fields carry the ids `fieldId` gives. */
export function useGroceryForm(
  initial: GroceryFormValues | (() => GroceryFormValues),
  nameRequired: boolean,
  fieldId: (field: "name" | "amount" | "aisle") => string,
): GroceryForm {
  const [values, setValues] = useState<GroceryFormValues>(initial);
  const [errors, setErrors] = useState<GroceryFieldErrors>({});
  const [formError, setFormError] = useState<FormFailure | null>(null);

  function change(patch: Partial<GroceryFormValues>): void {
    setValues((prev) => ({ ...prev, ...patch }));
    setErrors((prev) => {
      const next = { ...prev };
      if ("name" in patch) delete next.name;
      if ("amount" in patch) delete next.amount;
      return next;
    });
  }

  function check(): boolean {
    setFormError(null);
    const found = groceryFieldErrors(values, nameRequired);
    setErrors(found);
    const first = found.name ? "name" : found.amount ? "amount" : null;
    if (first) focusField(fieldId(first));
    return first === null;
  }

  function refused(outcome: Extract<GroceryOutcome, { ok: false }>): void {
    const code = getErrorCode(outcome.cause);
    const field = groceryFieldOf(code);
    if (field && code) {
      setErrors({ [field]: code });
      focusField(fieldId(field));
    } else {
      setFormError({ line: outcome.failure, cause: outcome.cause });
    }
  }

  return { values, errors, formError, setFormError, change, check, refused };
}

export function NameField({
  id,
  value,
  error,
  autoFocus,
  onChange,
}: {
  id: string;
  value: string;
  error: ErrorCode | undefined;
  autoFocus: boolean;
  onChange: (value: string) => void;
}): ReactElement {
  const t = useTranslations("groceries.line.sheet");
  const errorCopy = useErrorCopy();
  return (
    <Field
      id={id}
      name="grocery-name"
      label={t("name")}
      type="text"
      autoComplete="off"
      autoCapitalize="sentences"
      enterKeyHint="done"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      error={error ? errorCopy.forCode(error) : null}
      autoFocus={autoFocus}
    />
  );
}

export function AmountField({
  id,
  value,
  hint,
  error,
  onChange,
}: {
  id: string;
  value: string;
  hint: string | null;
  error: ErrorCode | undefined;
  onChange: (value: string) => void;
}): ReactElement {
  const t = useTranslations("groceries.line.sheet");
  const errorCopy = useErrorCopy();
  const lineId = `${id}-line`;
  const errorLine = error ? errorCopy.forCode(error) : null;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {t("amount")}
      </label>
      <input
        id={id}
        name="grocery-amount"
        type="text"
        autoComplete="off"
        enterKeyHint="done"
        className={inputClass}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={errorLine ? true : undefined}
        aria-describedby={errorLine || hint ? lineId : undefined}
      />
      {/* The hint and the refusal share one cell: the line is as tall as the hint whichever shows. */}
      <p className={`grid ${errorLine ? fieldErrorClass : fieldHintClass} ${lineRoom}`}>
        <span id={lineId} className="[grid-area:1/1]">
          {errorLine ?? hint}
        </span>
        {errorLine && hint && (
          <span aria-hidden="true" className="invisible [grid-area:1/1]">
            {hint}
          </span>
        )}
      </p>
    </div>
  );
}

export function AisleField({
  id,
  value,
  hint,
  disabled = false,
  onChange,
}: {
  id: string;
  value: GroceryAisle;
  hint: string | null;
  disabled?: boolean;
  onChange: (value: GroceryAisle) => void;
}): ReactElement {
  const t = useTranslations("groceries");
  const lineId = `${id}-line`;
  return (
    // Unavailable, the whole field dims: the label, the select and its line.
    <div data-aisle-field="" className={disabled ? "opacity-50" : undefined}>
      <label htmlFor={id} className={labelClass}>
        {t("line.sheet.aisle")}
      </label>
      <SelectField
        id={id}
        name="grocery-aisle"
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value as GroceryAisle)}
        aria-describedby={hint ? lineId : undefined}
      >
        {GROCERY_AISLES.map((a) => (
          <option key={a} value={a}>
            {t(`aisles.${a}`)}
          </option>
        ))}
      </SelectField>
      <p id={lineId} className={`${fieldHintClass} ${lineRoom}`}>
        {hint}
      </p>
    </div>
  );
}
