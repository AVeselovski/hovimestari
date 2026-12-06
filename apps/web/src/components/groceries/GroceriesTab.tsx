"use client";

import { AisleSection } from "@/components/groceries/AisleSection";
import { DaysSheet } from "@/components/groceries/DaysSheet";
import { groceryText, useGroceryWords } from "@/components/groceries/groceryFormat";
import { LeftOffLines } from "@/components/groceries/LeftOffLines";
import { ListHead, ListHeadFrame } from "@/components/groceries/ListHead";
import { RecipesSheet } from "@/components/groceries/RecipesSheet";
import { useGroceryActions } from "@/components/groceries/useGroceryActions";
import { useGroceryList } from "@/components/groceries/useGroceryList";
import { shownTick, useTick } from "@/components/groceries/useTick";
import { PageContainer } from "@/components/ui/PageContainer";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { useToast } from "@/components/ui/Toast";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { restoreFocus } from "@/lib/lastInputModality";
import { queryKeys } from "@/lib/queryKeys";
import type { GroceryLine, GroceryList } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactElement, type ReactNode, type Ref } from "react";

// ---------------------------------------------------------------------------
// GroceriesTab: the person's one grocery list.
//
// - No list: a line saying what a list is, and Choose days.
// - A list: its head (days, recipes, Copy as text, the waiting line), then
//   its aisles in order, each a list of rows, then the lines left off. With
//   no recipe planned and no line, a line says to plan on the Day tab. With
//   recipes planned and nothing to buy, a line says so, under the chips.
// - Focus never falls to the page: after the first list is saved it lands on
//   the days button, and after Put back on the next line's Put back, else
//   the Left off summary, else the line put back.
// - Before the first read lands: the head's frame, quiet, in its place. A
//   read that fails says so with Try again. Offline with nothing read, the
//   page says the list needs a connection, whether the read waits or failed,
//   and reads the list again once the browser is back online.
//
// A press on a line ticks it at once and is sent from the outbox, which
// outlives this page (TickOutboxProvider). Ticking moves no row: a line
// stays in its aisle and keeps its height.
// ---------------------------------------------------------------------------

/** A note in the page's flow, with an optional action under it. */
function Notice({ text, action }: { text: string; action?: ReactNode }): ReactElement {
  return (
    <div data-grocery-notice="" className="flex flex-col items-start gap-4">
      <p role="status" className="max-w-prose text-base text-ink">
        {text}
      </p>
      {action}
    </div>
  );
}

/** Where focus goes once Put back lands: the next line's Put back, else the Left off summary, else the line's tick. */
function putBackFocus(button: HTMLElement, key: string): () => HTMLElement | null {
  const next = button.closest("li")?.nextElementSibling?.querySelector<HTMLElement>("button") ?? null;
  // The summary stays only while other lines are left off: with the last one put back, Left off goes.
  const others = (button.closest("ul")?.children.length ?? 0) > 1;
  const summary = others ? (button.closest("details")?.querySelector<HTMLElement>("summary") ?? null) : null;
  return () =>
    [next, summary].find((el) => el?.isConnected) ??
    [...document.querySelectorAll<HTMLElement>("[data-grocery-line]")]
      .find((li) => li.dataset.groceryLine === key)
      ?.querySelector<HTMLElement>("[data-row-main]") ??
    null;
}

function ShownList({
  list,
  onDays,
  daysButtonRef,
}: {
  list: GroceryList;
  onDays: (opener: HTMLElement) => void;
  daysButtonRef: Ref<HTMLButtonElement>;
}): ReactElement {
  const words = useGroceryWords();
  const ticks = useTick(list);
  const actions = useGroceryActions();
  const toast = useToast();
  const recipes = useSheetTarget();
  const [busyKey, setBusyKey] = useState<string | null>(null);
  /** Finds where focus goes after Put back, and the list Put back answered. */
  const focusAfterPutBack = useRef<{ find: () => HTMLElement | null; answer: GroceryList | undefined } | null>(null);
  const client = useQueryClient();
  const t = useTranslations("groceries");
  const { entryOf, tick } = ticks;

  // The first render of the list Put back answered: one try, so a target missing then never takes
  // focus later, such as a line of that key after the days change.
  useEffect(() => {
    const pending = focusAfterPutBack.current;
    if (!pending || (pending.answer !== undefined && pending.answer !== list)) return;
    focusAfterPutBack.current = null;
    const target = pending.find();
    if (target) restoreFocus(target);
  });

  function copy(): void {
    const { text, lines } = groceryText(list, (line) => shownTick(line, entryOf(line.key)), words);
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
    setBusyKey(line.key);
    const focusTarget = putBackFocus(button, line.key);
    const done = await actions.putBack(list.list.id, line);
    // The answer is in the cache now. The list shown changes to it on a render to come.
    if (done.ok)
      focusAfterPutBack.current = { find: focusTarget, answer: client.getQueryData(queryKeys.groceryList()) };
    setBusyKey(null);
    toast.show({ message: done.ok ? t("toast.putBack", { name: line.name }) : done.failure });
  }

  // What the list holds decides what shows under the head: no recipe and no line, or recipes with nothing to buy.
  const nothingPlanned = list.recipes.length === 0 && list.aisles.length === 0 && list.leftOff.length === 0;
  return (
    <>
      <ListHead
        list={list}
        waiting={ticks.waiting}
        persistent={ticks.persistent}
        onDays={onDays}
        onRecipes={(opener) => recipes.open(opener)}
        onCopy={copy}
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
              listId={list.list?.id ?? null}
              onTick={tick}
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
      </div>
      {recipes.shown && (
        <RecipesSheet
          key={recipes.shown.key}
          open={recipes.isOpen}
          onClose={recipes.close}
          returnFocusTo={recipes.shown.opener}
          recipes={list.recipes}
        />
      )}
    </>
  );
}

/** No list yet: what a list is, and the days to choose. */
function NoList({ onDays }: { onDays: (opener: HTMLElement) => void }): ReactElement {
  const t = useTranslations("groceries");
  return (
    <Notice
      text={t("none.body")}
      action={
        <button type="button" onClick={(e) => onDays(e.currentTarget)} className={`${btnPrimary} w-full md:w-auto`}>
          {t("none.choose")}
        </button>
      }
    />
  );
}

export function GroceriesTab(): ReactElement {
  const query = useGroceryList();
  const t = useTranslations("groceries");
  const actions = useGroceryActions();
  const offline = useKnownOffline();
  // A page loaded offline: the query client starts out thinking it is online, so its read fails and
  // the browser's return is no change to it. The tab reads again itself when the browser comes back.
  const online = useOnlineStatus();
  const { isError, refetch } = query;
  const wasOnline = useRef(online);
  useEffect(() => {
    const back = online && !wasOnline.current;
    wasOnline.current = online;
    if (back && isError) void refetch();
  }, [online, isError, refetch]);
  // One days sheet for both states, so a save that starts the first list never unmounts the sheet mid-slide.
  // It opens on the list as it was at the press.
  const days = useSheetTarget<GroceryList>();
  // The first list saved from Choose days: the button that opened the sheet has gone with the no-list
  // state, so focus lands on the days button once it is on the page.
  const daysButtonRef = useRef<HTMLButtonElement>(null);
  const focusDays = useRef(false);
  useEffect(() => {
    if (!focusDays.current || days.isOpen || !daysButtonRef.current) return;
    focusDays.current = false;
    restoreFocus(daysButtonRef.current);
  });
  const data = query.data;
  let body: ReactNode;
  if (data) {
    const onDays = (opener: HTMLElement) => days.open(opener, data);
    body = data.list ? (
      <ShownList list={data} onDays={onDays} daysButtonRef={daysButtonRef} />
    ) : (
      <NoList onDays={onDays} />
    );
  } else if (offline && (query.isError || query.fetchStatus === "paused")) {
    body = <Notice text={t("offline")} />;
  } else if (query.isError) {
    body = (
      <Notice
        text={t("failed")}
        action={
          <button type="button" onClick={() => void query.refetch()} className={btnSecondary}>
            {t("tryAgain")}
          </button>
        }
      />
    );
  } else if (query.fetchStatus === "paused") {
    body = <Notice text={t("offline")} />;
  } else {
    body = <ListHeadFrame />;
  }
  return (
    <PageContainer clearToast="full" className="flex flex-col gap-4">
      {body}
      {days.shown && (
        <DaysSheet
          key={days.shown.key}
          open={days.isOpen}
          returnFocusTo={days.shown.opener}
          onClose={days.close}
          onSaved={() => {
            if (days.shown?.value.list === null) focusDays.current = true;
          }}
          list={days.shown.value}
          actions={actions}
        />
      )}
    </PageContainer>
  );
}
