"use client";

import { AddItemSheet } from "@/components/groceries/AddItemSheet";
import { AisleSection } from "@/components/groceries/AisleSection";
import { groceryText, useGroceryWords } from "@/components/groceries/groceryFormat";
import { LeftOffLines } from "@/components/groceries/LeftOffLines";
import { LineSheet } from "@/components/groceries/LineSheet";
import { ListHead } from "@/components/groceries/ListHead";
import { RecipesSheet } from "@/components/groceries/RecipesSheet";
import { useBatchSteps } from "@/components/groceries/useBatchSteps";
import { useGroceryActions } from "@/components/groceries/useGroceryActions";
import { shownTick, useTick } from "@/components/groceries/useTick";
import { btnTextDanger } from "@/components/ui/styles";
import { useToast } from "@/components/ui/Toast";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { restoreFocus } from "@/lib/lastInputModality";
import { queryKeys } from "@/lib/queryKeys";
import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState, type ReactElement, type RefObject } from "react";

// ---------------------------------------------------------------------------
// GroceryListView: a list on the page. Its head, its aisles in order, the
// lines left off, Clear list, and the sheets that change it: recipes, a
// line, a new item. Clear's confirmation lives with the tab, so it slides
// out over the no-list state the clear leads to.
//
// The view stays mounted when another list takes this one's place, so a
// sheet open over it stays open with what was typed. What must not cross
// lists is held with the list's id: a batch count waiting (useBatchSteps),
// a tick (the outbox, by list) and a Put back on its way. An open sheet
// works on the list shown: the line sheet on the line of the same key,
// the add item sheet on the list's id, the recipes sheet on its recipes.
//
// Focus never falls to the page when what held it leaves:
//
// - After a change from a line's sheet, on ⋯ again, also in the line's new
//   aisle. After a removal or a leave off, on the next line's body, else the
//   one before, else the days button.
// - After Put back, on the next line's Put back, else the Left off summary,
//   else the line put back.
// - After an Undo from the keyboard, on the line it brought back.
//
// Each lands on the first render of the list the write answered, once.
// ---------------------------------------------------------------------------

const lineRow = (key: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>("li[data-grocery-line]")].find((li) => li.dataset.groceryLine === key) ??
  null;

/** The body of the line after the one holding `el`, else the one before, read while it is on the page. */
function neighbourLine(el: HTMLElement | null | undefined): HTMLElement | null {
  const row = el?.closest<HTMLElement>("li[data-grocery-line]");
  if (!row) return null;
  const all = [...document.querySelectorAll<HTMLElement>("li[data-grocery-line]")];
  const at = all.indexOf(row);
  return (all[at + 1] ?? all[at - 1])?.querySelector<HTMLElement>("[data-row-main]") ?? null;
}

/** Where focus goes once Put back lands: the next line's Put back, else the Left off summary, else the line's tick. */
function putBackFocus(button: HTMLElement, key: string): () => HTMLElement | null {
  const next = button.closest("li")?.nextElementSibling?.querySelector<HTMLElement>("button") ?? null;
  // The summary stays only while other lines are left off: with the last one put back, Left off goes.
  const others = (button.closest("ul")?.children.length ?? 0) > 1;
  const summary = others ? (button.closest("details")?.querySelector<HTMLElement>("summary") ?? null) : null;
  return () =>
    [next, summary].find((el) => el?.isConnected) ??
    lineRow(key)?.querySelector<HTMLElement>("[data-row-main]") ??
    null;
}

export function GroceryListView({
  list,
  onDays,
  onClear,
  daysButtonRef,
}: {
  list: GroceryList;
  onDays: (opener: HTMLElement) => void;
  onClear: (opener: HTMLElement) => void;
  daysButtonRef: RefObject<HTMLButtonElement | null>;
}): ReactElement {
  const words = useGroceryWords();
  const ticks = useTick(list);
  const toast = useToast();
  const client = useQueryClient();
  const t = useTranslations("groceries");
  const { entryOf, tick } = ticks;
  const recipes = useSheetTarget();
  const lineSheet = useSheetTarget<GroceryLine>();
  const addSheet = useSheetTarget();
  // A Put back on its way, with the list it was pressed on: a line of the same key on another list is free.
  const [busy, setBusy] = useState<{ listId: string; key: string } | null>(null);
  const busyKey = busy !== null && busy.listId === list.list?.id ? busy.key : null;

  /** Where focus goes on the render of the list a write answered, and that list. */
  const pendingFocus = useRef<{ find: () => HTMLElement | null; answer: GroceryList | undefined } | null>(null);
  const focusOnAnswer = useCallback(
    (find: () => HTMLElement | null) => {
      pendingFocus.current = { find, answer: client.getQueryData(queryKeys.groceryList()) };
    },
    [client],
  );
  // One try, so a target missing then never takes focus later, such as a line of that key after the days change.
  useEffect(() => {
    const pending = pendingFocus.current;
    if (!pending || (pending.answer !== undefined && pending.answer !== list)) return;
    pendingFocus.current = null;
    const target = pending.find();
    if (target) restoreFocus(target);
  });

  const actions = useGroceryActions({
    onRestored: (key, fromKeyboard) => {
      if (fromKeyboard) focusOnAnswer(() => lineRow(key)?.querySelector<HTMLElement>("[data-row-main]") ?? null);
    },
  });
  // Here, not in the sheet: a count on its way keeps its place in the list's one queue when the sheet closes.
  const steps = useBatchSteps(list, actions);

  const shownOf = useCallback((line: GroceryLine) => shownTick(line, entryOf(line.key)), [entryOf]);
  const openLineSheet = lineSheet.open;
  const openLine = useCallback(
    (line: GroceryLine, opener: HTMLElement) => openLineSheet(opener, line),
    [openLineSheet],
  );

  function copy(): void {
    const { text, lines } = groceryText(list, shownOf, words);
    if (lines === 0) {
      toast.show({ message: t("toast.copyNothing") });
      return;
    }
    // Inside the press: a browser lets a page write to the clipboard only while the person acts.
    const write = navigator.clipboard?.writeText(text) ?? Promise.reject(new Error("no clipboard"));
    write.then(
      () => toast.show({ message: t("toast.copied", { count: lines }) }),
      () => toast.show({ message: t("toast.copyFailed") }),
    );
  }

  async function putBack(line: GroceryLine, button: HTMLElement): Promise<void> {
    if (busyKey !== null || !list.list) return;
    const pressed = { listId: list.list.id, key: line.key };
    setBusy(pressed);
    const focusTarget = putBackFocus(button, line.key);
    const done = await actions.putBack(pressed.listId, line);
    if (done.ok) focusOnAnswer(focusTarget);
    setBusy((now) => (now === pressed ? null : now));
    toast.show({ message: done.ok ? t("toast.putBack", { name: line.name }) : done.failure });
  }

  /** For the line sheet: read before its write, applied once the write landed. */
  function focusAfterLine(leaving: boolean): () => void {
    const opener = lineSheet.shown?.opener ?? null;
    const key = lineSheet.shown?.value.key ?? "";
    const neighbour = leaving ? neighbourLine(opener) : null;
    return () =>
      focusOnAnswer(() => {
        if (!leaving && opener?.isConnected) return opener;
        const again = leaving ? null : (lineRow(key)?.querySelector<HTMLElement>("[data-line-change]") ?? null);
        return again ?? (neighbour?.isConnected ? neighbour : null) ?? daysButtonRef.current;
      });
  }

  // What the list holds decides what shows under the head: no recipe and no line, or recipes with nothing to buy.
  const nothingPlanned = list.recipes.length === 0 && list.aisles.length === 0 && list.leftOff.length === 0;
  const listId = list.list?.id ?? null;
  return (
    <>
      <ListHead
        list={list}
        waiting={ticks.waiting}
        persistent={ticks.persistent}
        onDays={onDays}
        onRecipes={(opener) => {
          steps.clearFailures();
          recipes.open(opener);
        }}
        onCopy={copy}
        onAdd={(opener) => addSheet.open(opener)}
        daysButtonRef={daysButtonRef}
      />
      <div data-grocery-aisles="" className="flex flex-col gap-8">
        {list.aisles.length === 0 ? (
          <p data-grocery-empty="" className="max-w-prose text-base text-ink-muted">
            {nothingPlanned ? t("empty") : t("nothingToBuy")}
          </p>
        ) : (
          list.aisles.map((a) => (
            <AisleSection
              key={a.aisle}
              aisle={a.aisle}
              lines={a.lines}
              store={list.store}
              words={words}
              listId={listId}
              onTick={tick}
              onChange={openLine}
            />
          ))
        )}
        {list.leftOff.length > 0 && (
          <LeftOffLines
            lines={list.leftOff}
            busyKey={busyKey}
            onPutBack={(line, button) => void putBack(line, button)}
          />
        )}
        <div>
          <button type="button" data-clear-list="" onClick={(e) => onClear(e.currentTarget)} className={btnTextDanger}>
            {t("clear.button")}
          </button>
        </div>
      </div>
      {recipes.shown && (
        <RecipesSheet
          key={recipes.shown.key}
          open={recipes.isOpen}
          onClose={recipes.close}
          returnFocusTo={recipes.shown.opener}
          list={list}
          steps={steps}
        />
      )}
      {lineSheet.shown && (
        <LineSheet
          key={lineSheet.shown.key}
          open={lineSheet.isOpen}
          onClose={lineSheet.close}
          returnFocusTo={lineSheet.shown.opener}
          line={lineSheet.shown.value}
          list={list}
          shownOf={shownOf}
          actions={actions}
          focusAfter={focusAfterLine}
        />
      )}
      {addSheet.shown && listId && (
        <AddItemSheet
          key={addSheet.shown.key}
          open={addSheet.isOpen}
          onClose={addSheet.close}
          returnFocusTo={addSheet.shown.opener}
          listId={listId}
          actions={actions}
        />
      )}
    </>
  );
}
