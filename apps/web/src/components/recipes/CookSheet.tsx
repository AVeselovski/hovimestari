"use client";

import { DecimalField } from "@/components/ui/DecimalField";
import { FormSheet, type FormFailure, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import { NativeDateInput } from "@/components/ui/NativeDateInput";
import { fieldErrorClass, fieldHintClass, labelClass, sectionStart } from "@/components/ui/styles";
import type { EntryActions } from "@/hooks/entryActions";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { useToday } from "@/hooks/useToday";
import { cookOutdated } from "@/lib/failure";
import { focusAfterRowRemoval } from "@/lib/focusAfterRemoval";
import { formatGrams, formatKcal, formatMacroGrams } from "@/lib/foodFormat";
import { isIsoDate } from "@/lib/localDate";
import { newId } from "@/lib/newId";
import type { Cook, Entry, EntryStatus, Recipe } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useId, useRef, useState, type ReactElement } from "react";
import { CookBatchEntries } from "./CookBatchEntries";
import {
  batchFigures,
  canAddRow,
  MOST_SERVINGS,
  newRow,
  nextRowDate,
  readCook,
  readCookEdit,
  renewLineIds,
  resetLine,
  rowHasServings,
  sameBatch,
  startsInRecipe,
  startState,
  type CookDraftLine,
  type CookErrors,
  type CookSheetState,
} from "./cookDraft";
import { cookFailure } from "./cookFailure";
import { CookIngredients } from "./CookIngredients";
import { CookLineSheets } from "./CookLineSheets";
import { CookServings } from "./CookServings";
import { servingsOf, type CountedDraft, type DraftLine, type PlainDraft } from "./recipeDraft";
import { RecipeFigures } from "./RecipeFigures";
import { useCookFocus } from "./useCookFocus";
import { useOtherServings } from "./useOtherServings";

// ---------------------------------------------------------------------------
// CookSheet: Log a batch, in a tall form sheet. One batch of a recipe, with
// its own ingredients, the servings it gave and the days its servings are
// on. Stacked on the sheet it opens from (an entry's sheet, the log sheet's
// recipe view) or on its own on the recipe's page. Top to bottom: Made on,
// It gave, Ingredients (`CookIngredients`: a line pressed opens the picker
// with Leave out, a line left out stays in its place with Put back, the
// recipe itself is never changed here), Figures (`recipeBasis` over the
// lines kept, the server's function, with the recipe's serving under them)
// and From this batch (`CookServings`).
//
// Log a batch sends one request: the batch, the entries it attaches (the one
// it opened from, each ticked serving), a state for the opening entry when
// it changes, and the new servings. The batch's id is made when the sheet
// opens and kept across resends, so a press after a lost answer writes
// nothing twice. Such a press is answered with the batch as first stored:
// when that is not the batch on screen, the sheet stays and says so in the
// footer, and Cancel then closes the sheet under it too, which still shows
// the entry as it was. A refusal lands under its field with focus on it, a
// line's under that line, anything else in the footer. The toast has no
// Undo, since each serving has its own through its entry. The press waits
// for today, for a serving ticked or added, for no more than a batch takes,
// and for a tick's days to be read again after Made on changed.
//
// Given a logged batch (`cook`), the sheet changes it: it starts as the
// batch was logged, with its own marks, and "Servings from this batch"
// (`CookBatchEntries`) lists every serving from it, read-only. The footer
// says above Save that saving changes every serving from the batch, and Save
// is described by that line. Save sends the batch whole, or nothing when
// nothing changed, and waits only for today. A save that got no answer may
// have been stored. From then on Save always sends, and closing the sheet
// closes the entry's sheet under it, which still holds the earlier figures.
// Closing does the same once a save is told the batch is gone.
//
// The sheet holds one height: its top edge and footer stay as lines change.
// ---------------------------------------------------------------------------

export type CookSheetProps = FormSheetCallerProps & {
  /** The recipe as the server holds it, read before the sheet opens. */
  recipe: Recipe;
  /** The entry the sheet opened from: a plain entry of this recipe. None with `cook`. */
  entry?: Entry;
  /** The day the batch was made, to start with, when there is no entry: the day on screen, or today. */
  day: string;
  /** What the first row of new servings starts with, when there is no entry. */
  start?: { servings: string; status: EntryStatus };
  /** A logged batch to change. The sheet then attaches and adds no servings. */
  cook?: Cook;
  actions: Pick<EntryActions, "logCook" | "saveCook" | "holding">;
  /**
   * The batch was logged, or saved. Given by a sheet this one is stacked on, which
   * closes itself and this one in one update and then calls `announce`.
   * Left out, this sheet closes itself and shows the toast once it has.
   */
  onLogged?: (announce: () => void) => void;
};

export function CookSheet(props: CookSheetProps): ReactElement {
  const { open, onClose, returnFocusTo, onSaved, recipe, entry, day, start, actions, onLogged, cook } = props;
  const t = useTranslations("recipes.cook");
  const tEditor = useTranslations("recipes.editor");
  const tRow = useTranslations("day.row");
  const errorCopy = useErrorCopy();
  const failureLine = useFailureLine("full", "save");
  const { today } = useToday();
  const id = useId();

  const [initial] = useState<CookSheetState>(() => startState({ recipe, day, entry, start, cook }));
  const [state, setState] = useState<CookSheetState>(initial);
  const [errors, setErrors] = useState<CookErrors>({});
  const [lineRefusal, setLineRefusal] = useState<{ id: string; line: string } | null>(null);
  const [formError, setFormError] = useState<FormFailure | null>(null);
  const [saving, setSaving] = useState(false);
  // The sheet under this one shows an entry that has changed: an earlier press stored the batch, or may
  // have, or the batch is gone. Closing then closes that sheet too.
  const [outdatedBelow, setOutdatedBelow] = useState(false);
  // Made once per open and kept across resends, so a repeated request applies once.
  const [cookId, setCookId] = useState(newId);
  const picker = useSheetTarget<CountedDraft | null>();
  const plain = useSheetTarget<PlainDraft>();
  // Where focus goes when a line's sheet closes after an added line was removed: its row is gone.
  const [afterRemove, setAfterRemove] = useState<HTMLElement | null>(null);
  const announce = useRef<(() => void) | null>(null);
  const dirty = JSON.stringify(state) !== JSON.stringify(initial);

  const { focusRow, focus } = useCookFocus(id);

  const read = useOtherServings(recipe.id, state.date, entry?.id ?? null, cookId, !cook);
  // A row this batch added shows as a row, also once a press whose answer never came has stored it.
  const others = read.entries.filter((e) => !state.rows.some((r) => r.id === e.id));
  const ticked = others.filter((e) => state.ticked.includes(e.id));
  const attached = (entry ? 1 : 0) + ticked.length;
  const hasServings = attached > 0 || state.rows.some(rowHasServings);
  const count = attached + state.rows.length;
  // A tick must not be lost to a list that is being read again: the press waits for it.
  const ticksUnread = !read.settled && state.ticked.length > 0;
  const waits = actions.holding || (!cook && (!hasServings || count > MOST_SERVINGS || ticksUnread));

  const servings = servingsOf(state.servings);
  const figures = batchFigures(state.lines, servings);

  function change(patch: Partial<CookSheetState>, cleared: Partial<CookErrors> = {}): void {
    setState((s) => ({ ...s, ...patch }));
    setErrors((e) => ({ ...e, ...cleared }));
  }

  function setLines(edit: (lines: CookDraftLine[]) => CookDraftLine[]): void {
    setState((s) => ({ ...s, lines: edit(s.lines) }));
    setLineRefusal(null);
    setErrors((e) => ({ ...e, lines: undefined, figures: undefined }));
  }

  /** What a line's sheet does to the lines: a new one at the end, one changed in place, one left out or removed. */
  const lineEdits = {
    onAdd: (line: Omit<CountedDraft, "id">) =>
      setLines((lines) => [...lines, { ...line, id: newId(), fromLineId: null, leftOut: false }]),
    onSave: (line: DraftLine) =>
      setLines((lines) =>
        lines.map((l) => (l.id === line.id ? { ...line, fromLineId: l.fromLineId, leftOut: l.leftOut } : l)),
      ),
    /** A recipe's line is left out and stays in its place. A line the batch added goes. */
    onRemove: (lineId: string, opener: HTMLElement | null) => {
      const line = state.lines.find((l) => l.id === lineId);
      if (line && startsInRecipe(recipe, line)) {
        setLines((lines) => lines.map((l) => (l.id === lineId ? { ...l, leftOut: true } : l)));
        focusRow(lineId);
        return;
      }
      // Read while the row is still there: the next line, else the one before, else Add ingredient.
      setAfterRemove(focusAfterRowRemoval(opener, document.getElementById(`${id}-lines`)));
      setLines((lines) => lines.filter((l) => l.id !== lineId));
    },
  };

  function openLine(index: number, opener: HTMLElement): void {
    setAfterRemove(null);
    const line = state.lines[index];
    if (line.kind === "counted") picker.open(opener, line);
    else plain.open(opener, line);
  }

  function putBack(index: number): void {
    const lineId = state.lines[index].id;
    setLines((lines) => lines.map((l) => (l.id === lineId ? { ...l, leftOut: false } : l)));
    focusRow(lineId);
  }

  /** A changed line goes back to the recipe's. Focus goes to its row's body, since Reset is gone once the line is back. */
  function reset(index: number): void {
    const lineId = state.lines[index].id;
    setLines((lines) => lines.map((l) => (l.id === lineId ? resetLine(recipe, l) : l)));
    focusRow(lineId);
  }

  function failed(err: unknown, sent: readonly CookDraftLine[]): void {
    const failure = cookFailure(err, sent);
    switch (failure.kind) {
      case "idTaken":
        // Another account holds an id the app made: the ids of that kind are made anew for the next press.
        if (failure.code === "cook_id_taken") setCookId(newId());
        else if (failure.code === "entry_id_taken") change({ rows: state.rows.map((r) => ({ ...r, id: newId() })) });
        else setLines((lines) => renewLineIds(lines));
        setFormError({ line: t("tryAgain"), cause: err });
        return;
      case "line": {
        const at = failure.line;
        if (failure.portionGone && at.kind === "counted") {
          // The portion went away since the recipe was read: the line is in grams from here on, and says so.
          setState((s) => ({
            ...s,
            lines: s.lines.map((l) => (l.id === at.id && l.kind === "counted" ? { ...l, portion: null } : l)),
          }));
          const amount = tRow("grams", { grams: formatGrams(at.grams) });
          setLineRefusal({ id: at.id, line: tEditor("portionGone", { amount }) });
        } else setLineRefusal({ id: at.id, line: errorCopy.forError(err) });
        setFormError(null);
        focusRow(at.id);
        return;
      }
      case "field":
        setErrors({ [failure.field]: failure.code });
        focus(failure.field);
        return;
      case "form":
        setFormError({ line: failureLine(err), cause: err });
    }
  }

  /** What a press refused before sending: each refusal under its field, focus on the first. */
  function refused(found: CookErrors): void {
    setErrors(found);
    const refusedRow = state.rows.find((r) => found.rows?.[r.id]);
    if (found.date) focus("date");
    else if (found.servings) focus("servings");
    else if (found.lines) focus("lines");
    else if (refusedRow) focus(`row-${refusedRow.id}-${found.rows?.[refusedRow.id].date ? "date" : "servings"}`);
    else if (found.entries) focus("entries");
    else if (found.form) setFormError({ line: errorCopy.forCode(found.form), cause: null });
  }

  /** Stored: the sheet slides out, still busy, showing what was on screen, and the toast follows. */
  function finish(shown: () => void): void {
    onSaved?.();
    if (onLogged) onLogged(shown);
    else {
      announce.current = shown;
      onClose();
    }
  }

  /**
   * Save on a logged batch: the batch whole, or nothing when nothing changed.
   * After a press that got no answer it always sends: the fields may be back
   * where they started while the server holds what that press sent.
   */
  async function saveEdit(batch: Cook): Promise<void> {
    if (!dirty && !outdatedBelow) return onClose();
    const read = readCookEdit({ ...state, today });
    if (!read.ok) return refused(read.errors);
    setErrors({});
    setSaving(true);
    let done;
    try {
      const dates = batch.entries.map((e) => e.date);
      done = await actions.saveCook({ cookId: batch.id, body: read.body, name: recipe.name, dates });
    } catch (err) {
      setSaving(false);
      if (cookOutdated(err)) setOutdatedBelow(true);
      failed(err, read.lines);
      return;
    }
    // Held, nothing was sent: the sheet stays as it is, for Save again.
    if (done === "held") setSaving(false);
    else finish(done.announce);
  }

  async function handleSubmit(): Promise<void> {
    if (saving || waits) return;
    setFormError(null);
    setLineRefusal(null);
    if (cook) return saveEdit(cook);
    const read = readCook({
      id: cookId,
      recipe,
      date: state.date,
      servings: state.servings,
      lines: state.lines,
      opening: entry ? { entry, chosen: state.chosen } : null,
      ticked,
      rows: state.rows,
      today,
    });
    if (!read.ok) return refused(read.errors);
    setErrors({});
    setSaving(true);
    let done;
    try {
      done = await actions.logCook({ body: read.body, name: recipe.name, dates: read.dates });
    } catch (err) {
      setSaving(false);
      failed(err, read.lines);
      return;
    }
    if (done === "held") {
      // Nothing was sent: the sheet stays as it is, for Log a batch again.
      setSaving(false);
      return;
    }
    if (done.result.outcome === "replayed" && !sameBatch(read.body, done.result.cook, read.opening)) {
      // An earlier press stored the batch and its answer never came. What is on screen now was not stored.
      setSaving(false);
      setOutdatedBelow(true);
      setFormError({ line: t("loggedAsFirstSent"), cause: null });
      return;
    }
    finish(done.announce);
  }

  /** "From this batch", for a new batch: the days its servings go on. */
  function servingsSection(): ReactElement {
    // A new row starts on the first day from Made on with no serving of the recipe on the sheet.
    const taken = new Set([...(entry ? [entry] : []), ...others, ...state.rows].map((e) => e.date));
    const rowDate = nextRowDate(isIsoDate(state.date) ? state.date : (today ?? day), taken);
    const atMost = count >= MOST_SERVINGS;
    const needs = state.rows.length > 0 ? t("needsServings") : others.length > 0 ? t("needsTickOrRow") : t("needsRow");
    return (
      <CookServings
        idPrefix={id}
        recipeName={recipe.name}
        today={today}
        opening={entry ? { entry, chosen: state.chosen } : null}
        onOpeningStatus={(chosen) => change({ chosen })}
        rows={state.rows}
        rowErrors={errors.rows ?? {}}
        onRow={(rowId, patch) => {
          setState((s) => ({ ...s, rows: s.rows.map((r) => (r.id === rowId ? { ...r, ...patch } : r)) }));
          setErrors((e) => ({ ...e, rows: { ...e.rows, [rowId]: {} }, entries: undefined }));
        }}
        onRemoveRow={(rowId) => {
          const first = state.firstStands && state.rows[0]?.id === rowId;
          change({ rows: state.rows.filter((r) => r.id !== rowId), firstStands: state.firstStands && !first });
          focus("add-servings");
        }}
        onAddRow={() => change({ rows: [...state.rows, newRow(rowDate)] }, { entries: undefined })}
        firstStands={state.firstStands}
        canAdd={canAddRow(attached, state.rows.length)}
        others={others}
        ticked={new Set(state.ticked)}
        canTick={!atMost}
        onTick={(entryId, on) => {
          // One more than a batch takes is not ticked. The section's line says why.
          if (on && atMost) return;
          change(
            { ticked: on ? [...state.ticked, entryId] : state.ticked.filter((x) => x !== entryId) },
            { entries: undefined },
          );
        }}
        error={errors.entries ?? null}
        hint={!hasServings ? needs : atMost ? t("mostServings", { count: MOST_SERVINGS }) : null}
      />
    );
  }

  const lineOf = (field: "servings", hint: string): string =>
    errors[field] !== undefined ? errorCopy.forCode(errors[field]) : hint;

  return (
    <FormSheet
      open={open}
      // An outdated sheet under this one closes with it, with no toast.
      onClose={outdatedBelow && onLogged ? () => onLogged(() => {}) : onClose}
      title={t("title", { name: recipe.name })}
      returnFocusTo={returnFocusTo}
      dirty={dirty}
      submitting={saving}
      held={waits}
      onSubmit={handleSubmit}
      formError={formError}
      // What Save reaches, above Save, in sight however the body scrolls. A refusal takes its place.
      footerNote={cook ? t("editReaches") : undefined}
      idle={cook ? t("save") : t("log")}
      busy={cook ? t("saving") : t("logging")}
      sheet={{
        size: "tall",
        panelClassName: "md:max-w-xl",
        titleClassName: "line-clamp-2 break-words",
        holdScroll: true,
        onClosed: () => {
          const shown = announce.current;
          announce.current = null;
          shown?.();
        },
        stacked: (
          <CookLineSheets
            recipeName={recipe.name}
            picker={picker}
            plain={plain}
            fromRecipe={state.lines.some((l) => l.id === picker.shown?.value?.id && startsInRecipe(recipe, l))}
            afterRemove={afterRemove}
            {...lineEdits}
          />
        ),
      }}
    >
      {({ autoFocus }) => (
        <>
          <div>
            <label htmlFor={`${id}-date`} className={labelClass}>
              {t("madeOn")}
            </label>
            <NativeDateInput
              id={`${id}-date`}
              autoFocus={autoFocus}
              value={state.date}
              onValueChange={(date) => change({ date }, { date: undefined })}
              error={errors.date ? errorCopy.forCode(errors.date) : null}
            />
          </div>
          <DecimalField
            id={`${id}-servings`}
            name="servings"
            label={t("gave")}
            unit={tEditor("servingsUnit")}
            inputMode="numeric"
            value={state.servings}
            onValueChange={(raw) => change({ servings: raw }, { servings: undefined, figures: undefined })}
            invalid={errors.servings !== undefined}
            line={lineOf("servings", t("recipeMakes", { count: recipe.servings }))}
          />
          <CookIngredients
            id={id}
            recipe={recipe}
            lines={state.lines}
            refusal={lineRefusal}
            error={errors.lines ?? null}
            onOpen={openLine}
            onPutBack={putBack}
            onReset={reset}
            onAdd={(opener) => {
              setAfterRemove(null);
              picker.open(opener, null);
            }}
          />
          <div className={sectionStart}>
            <RecipeFigures
              headingId={`${id}-figures-title`}
              perServing={figures?.perServing ?? null}
              whole={figures?.whole ?? null}
              inSheet
              note={
                errors.figures !== undefined ? (
                  <p id={`${id}-figures`} tabIndex={-1} className={fieldErrorClass}>
                    {errorCopy.forCode(errors.figures)}
                  </p>
                ) : (
                  <p data-recipe-serving="" className={fieldHintClass}>
                    {t("recipeFigures", {
                      kcal: formatKcal(recipe.perServing.energyKcal),
                      protein: formatMacroGrams(recipe.perServing.proteinG),
                    })}
                  </p>
                )
              }
            />
          </div>
          <div className={sectionStart}>
            {cook ? <CookBatchEntries idPrefix={id} entries={cook.entries} today={today} /> : servingsSection()}
          </div>
        </>
      )}
    </FormSheet>
  );
}
