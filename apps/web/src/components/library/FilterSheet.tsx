"use client";

import { focusField } from "@/components/form/focus";
import { DecimalField } from "@/components/ui/DecimalField";
import { FormSheet, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { SelectField } from "@/components/ui/SelectField";
import {
  fieldErrorClass,
  labelClass,
  linelessBlock,
  lineRoom,
  pairRowAlways,
  sectionTitle,
} from "@/components/ui/styles";
import { MEAL_SORTS, RECIPE_SORTS, type MealSort, type RecipeSort } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement } from "react";
import {
  BOUND_KEYS,
  draftOf,
  EMPTY_DRAFT,
  readDraft,
  type BoundError,
  type BoundKey,
  type FilterDraft,
  type ListFilter,
} from "./listFilterDraft";

// ---------------------------------------------------------------------------
// FilterSheet: the Library's sort and figure filter, for Recipes and for
// Meals. Sort by, a native select of the segment's sorts, then "Per serving"
// or "Per meal" with four bounds two by two: protein at least and at most,
// calories at least and at most. Every bound is optional. Its words come
// from the segment (`useRecipeFilterCopy`, `useMealFilterCopy`).
//
// The sheet holds a draft. Nothing it holds reaches the list until Show
// recipes (or Show meals), so the list under it never moves while a bound is
// typed. Clear empties the draft, by name with no bound, and Show then shows
// the list so. Only Show applies a draft. Cancel, Escape, a press outside
// and a drag down all close the sheet and drop the draft, changed or not: a
// draft of a filter is not data, so nothing typed here is worth guarding.
//
// A bound is a number with one decimal at most. One that cannot be read is
// said in the one line its pair shares, and Show then changes nothing. A
// lower bound above its upper one is taken as typed: the list then says that
// nothing matches.
// ---------------------------------------------------------------------------

/** A segment's words on the sheet, and its sorts in the order the picker lists them. */
export interface FilterCopy<S extends string> {
  title: string;
  show: string;
  per: string;
  sorts: readonly S[];
  sortLabel: (sort: S) => string;
}

export function useRecipeFilterCopy(): FilterCopy<RecipeSort> {
  const t = useTranslations("recipes.filter");
  return {
    title: t("title"),
    show: t("show"),
    per: t("perServing"),
    sorts: RECIPE_SORTS,
    sortLabel: (sort) => t(`sorts.${sort}`),
  };
}

export function useMealFilterCopy(): FilterCopy<MealSort> {
  const t = useTranslations("recipes.filter");
  return {
    title: t("mealsTitle"),
    show: t("showMeals"),
    per: t("perMeal"),
    sorts: MEAL_SORTS,
    sortLabel: (sort) => (sort === "name" ? t("sorts.name") : t(`mealSorts.${sort}`)),
  };
}

export type FilterSheetProps<S extends string> = FormSheetCallerProps & {
  copy: FilterCopy<S>;
  /** The sort and bounds in force on the list, which the draft starts from. */
  filter: ListFilter<S>;
  /** Show: the list takes this sort and these bounds. */
  onApply: (filter: ListFilter<S>) => void;
};

const PAIRS = [
  { lower: "minProteinG", upper: "maxProteinG", unit: "grams", inputMode: "decimal" },
  { lower: "minEnergyKcal", upper: "maxEnergyKcal", unit: "kcal", inputMode: "numeric" },
] as const;

export function FilterSheet<S extends string>({
  open,
  onClose,
  returnFocusTo,
  onSaved,
  copy,
  filter,
  onApply,
}: FilterSheetProps<S>): ReactElement {
  const t = useTranslations("recipes.filter");
  const tCommon = useTranslations("common");
  const tFigures = useTranslations("figures");
  const id = useId();
  const [draft, setDraft] = useState<FilterDraft<S>>(() => draftOf(filter));
  const [errors, setErrors] = useState<Partial<Record<BoundKey, BoundError>>>({});
  const fieldId = (key: BoundKey | "sort"): string => `${id}-${key}`;

  function setBound(key: BoundKey, raw: string): void {
    setDraft((d) => ({ ...d, [key]: raw }));
    setErrors((e) => ({ ...e, [key]: undefined }));
  }

  function handleSubmit(): void {
    const read = readDraft(draft);
    if (!read.ok) {
      setErrors(read.errors);
      const first = BOUND_KEYS.find((key) => read.errors[key] !== undefined);
      if (first) focusField(fieldId(first));
      return;
    }
    onApply(read.filter);
    onSaved?.();
    onClose();
  }

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title={copy.title}
      returnFocusTo={returnFocusTo}
      // Never dirty: every dismissal is Cancel, and drops the draft.
      dirty={false}
      submitting={false}
      onSubmit={handleSubmit}
      formError={null}
      idle={copy.show}
      busy={copy.show}
      footerStart={{
        label: t("clear"),
        tone: "neutral",
        onPress: () => {
          // By name, which every segment's sorts hold.
          setDraft({ ...EMPTY_DRAFT, sort: "name" as S });
          setErrors({});
        },
      }}
    >
      {({ autoFocus }) => (
        <>
          <div className={linelessBlock}>
            <label htmlFor={fieldId("sort")} className={labelClass}>
              {t("sort")}
            </label>
            <SelectField
              id={fieldId("sort")}
              name="sort"
              value={draft.sort}
              onChange={(e) => setDraft((d) => ({ ...d, sort: e.target.value as S }))}
              autoFocus={autoFocus}
            >
              {copy.sorts.map((sort) => (
                <option key={sort} value={sort}>
                  {copy.sortLabel(sort)}
                </option>
              ))}
            </SelectField>
          </div>
          <fieldset className="min-w-0">
            <legend className={`${sectionTitle} mb-2`}>{copy.per}</legend>
            {PAIRS.map((pair) => {
              const lineId = `${fieldId(pair.lower)}-line`;
              const error = errors[pair.lower] ?? errors[pair.upper];
              const line = error === undefined ? null : error === "group" ? tCommon("digitGroup") : t("invalid");
              return (
                <div key={pair.lower}>
                  <div className={pairRowAlways}>
                    {([pair.lower, pair.upper] as const).map((key) => (
                      <DecimalField
                        key={key}
                        id={fieldId(key)}
                        name={key}
                        label={t(`bounds.${key}`)}
                        unit={pair.unit === "grams" ? tFigures("unitGrams") : tFigures("unitKcal")}
                        inputMode={pair.inputMode}
                        enterKeyHint={key === "maxEnergyKcal" ? "done" : "next"}
                        value={draft[key]}
                        onValueChange={(raw) => setBound(key, raw)}
                        invalid={errors[key] !== undefined}
                        describedBy={line ? lineId : undefined}
                      />
                    ))}
                  </div>
                  <p id={lineId} className={`${fieldErrorClass} ${lineRoom}`}>
                    {line}
                  </p>
                </div>
              );
            })}
          </fieldset>
        </>
      )}
    </FormSheet>
  );
}
