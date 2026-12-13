"use client";

import { sourcesOf } from "@/components/log/mealFilter";
import { Checkbox } from "@/components/ui/Checkbox";
import { FormSheet, type FormFailure, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { fieldHintClass, listRow, rowEdges, rowList, sectionStart, sectionTitle } from "@/components/ui/styles";
import { useFailureLine } from "@/hooks/useFailureLine";
import { savedMealsQuery } from "@/lib/queryOptions";
import {
  GAP_KINDS,
  normalLeftOut,
  sameLeftOut,
  sortedSources,
  type GapKind,
  type ListLeftOut,
} from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement, type ReactNode } from "react";

// ---------------------------------------------------------------------------
// LeftOutSheet: "What to list". The boxes that choose what "From your
// library" and every fill leave out (docs/features/the-gap.md, "Leaving
// things out of the list"). A tick means listed.
//
// - Kinds: Recipes, Saved meals, Favourite foods.
// - Saved meals from: one box per source the active saved meals name, then
//   each left-out source no meal names any more, in Finnish order. Last in
//   the sheet, so it moves nothing above it. It shows once the meals are
//   read, and not at all when there is no source. While Saved meals is
//   unticked, its boxes are dimmed and take no press, keep their ticks, and
//   a line under the legend says why.
//
// The sheet holds a draft: two sets of what is left out. List all empties
// both. Save sends the whole draft and closes once the account answers. A
// save that fails keeps the sheet and the draft, and says why in the footer.
// The draft is dirty while it differs from the choice in force, so a stray
// swipe keeps it. Cancel always closes and sends nothing. The sheet works
// nothing out: what the choice leaves out of the list is the server's.
// ---------------------------------------------------------------------------

export interface LeftOutSheetProps extends FormSheetCallerProps {
  /** The choice in force, which the draft starts from. */
  leftOut: ListLeftOut;
  /** Stores the whole choice. Throws what the write threw. */
  onSave: (leftOut: ListLeftOut) => Promise<void>;
}

interface Draft {
  kinds: ReadonlySet<GapKind>;
  sources: ReadonlySet<string>;
}

const draftOf = (leftOut: ListLeftOut): Draft => ({ kinds: new Set(leftOut.kinds), sources: new Set(leftOut.sources) });
const choiceOf = (draft: Draft): ListLeftOut => normalLeftOut({ kinds: [...draft.kinds], sources: [...draft.sources] });

/** `set` with `value` in it when `on`, else without it. */
function toggled<T>(set: ReadonlySet<T>, value: T, on: boolean): ReadonlySet<T> {
  const next = new Set(set);
  if (on) next.add(value);
  else next.delete(value);
  return next;
}

interface BoxRowProps {
  label: string;
  /** Ticked means listed. */
  ticked: boolean;
  onTick: (on: boolean) => void;
  disabled?: boolean;
  autoFocus?: boolean;
}

/** One box of the sheet: the whole row is its press target, 44 px tall at least. */
function BoxRow({ label, ticked, onTick, disabled = false, autoFocus = false }: BoxRowProps): ReactElement {
  return (
    <li className={`${listRow} border-b border-rule`}>
      <Checkbox
        checked={ticked}
        disabled={disabled}
        autoFocus={autoFocus}
        onChange={onTick}
        rowMain
        className={`${rowEdges} flex min-h-11 flex-1 items-center gap-3 py-2 text-base text-ink`}
      >
        <span className="min-w-0 flex-1 break-words">{label}</span>
      </Checkbox>
    </li>
  );
}

export function LeftOutSheet({
  open,
  returnFocusTo,
  onClose,
  onSaved,
  leftOut,
  onSave,
}: LeftOutSheetProps): ReactElement {
  const t = useTranslations("day.leftOut");
  const failureLine = useFailureLine("form", "save");
  const id = useId();
  const meals = useQuery(savedMealsQuery(false)).data?.meals;
  const [draft, setDraft] = useState<Draft>(() => draftOf(leftOut));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<FormFailure | null>(null);

  const chosen = choiceOf(draft);
  const dirty = !sameLeftOut(chosen, leftOut);
  // The sources to offer: every one a meal names, and every one left out that no meal names any more.
  const sources = meals === undefined ? [] : sortedSources([...sourcesOf(meals), ...leftOut.sources]);
  const mealsOut = draft.kinds.has("saved_meal");

  function change(next: Draft): void {
    setDraft(next);
    setFormError(null);
  }

  async function handleSubmit(): Promise<void> {
    if (!dirty) {
      onClose();
      return;
    }
    setSaving(true);
    setFormError(null);
    try {
      await onSave(chosen);
    } catch (err) {
      setFormError({ line: failureLine(err), cause: err });
      setSaving(false);
      return;
    }
    // Still busy: the sheet slides out showing what was on screen.
    onSaved?.();
    onClose();
  }

  const group = (legend: string, rows: ReactNode, hint: ReactNode = null, className = "") => (
    <fieldset className={`min-w-0 ${className}`} aria-describedby={hint ? `${id}-hint` : undefined}>
      <legend className={`${sectionTitle} mb-2`}>{legend}</legend>
      {hint && (
        <p id={`${id}-hint`} className={`${fieldHintClass} mt-0 mb-2`}>
          {hint}
        </p>
      )}
      <ul className={`${rowList} border-t border-rule`}>{rows}</ul>
    </fieldset>
  );

  return (
    <FormSheet
      open={open}
      onClose={onClose}
      title={t("title")}
      description={t("description")}
      returnFocusTo={returnFocusTo}
      dirty={dirty}
      submitting={saving}
      onSubmit={handleSubmit}
      formError={formError}
      idle={t("save")}
      busy={t("saving")}
      footerStart={{
        label: t("listAll"),
        tone: "neutral",
        onPress: () => change({ kinds: new Set(), sources: new Set() }),
      }}
    >
      {({ autoFocus }) => (
        <>
          <div data-left-out-kinds="">
            {group(
              t("kindsLegend"),
              GAP_KINDS.map((kind, i) => (
                <BoxRow
                  key={kind}
                  label={t(`kinds.${kind}`)}
                  ticked={!draft.kinds.has(kind)}
                  onTick={(on) => change({ ...draft, kinds: toggled(draft.kinds, kind, !on) })}
                  autoFocus={autoFocus && i === 0}
                />
              )),
            )}
          </div>
          {sources.length > 0 && (
            <div data-left-out-sources="" className={sectionStart}>
              {group(
                t("sourcesLegend"),
                sources.map((source) => (
                  <BoxRow
                    key={source}
                    label={source}
                    ticked={!draft.sources.has(source)}
                    onTick={(on) => change({ ...draft, sources: toggled(draft.sources, source, !on) })}
                    disabled={mealsOut}
                  />
                )),
                mealsOut ? t("sourcesOff") : null,
              )}
            </div>
          )}
        </>
      )}
    </FormSheet>
  );
}
