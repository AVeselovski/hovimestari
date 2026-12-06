"use client";

import { DaysSheet } from "@/components/groceries/DaysSheet";
import { GroceryListView } from "@/components/groceries/GroceryListView";
import { ListHeadFrame } from "@/components/groceries/ListHead";
import { useGroceryActions } from "@/components/groceries/useGroceryActions";
import { useGroceryList } from "@/components/groceries/useGroceryList";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { PageContainer } from "@/components/ui/PageContainer";
import { btnPrimary, btnSecondary } from "@/components/ui/styles";
import { useToast } from "@/components/ui/Toast";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { useOnlineStatus } from "@/hooks/useOnlineStatus";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { getErrorCode } from "@/lib/errors";
import { restoreFocus } from "@/lib/lastInputModality";
import type { GroceryList } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState, type ReactElement, type ReactNode, type Ref } from "react";

// ---------------------------------------------------------------------------
// GroceriesTab: the person's one grocery list.
//
// - No list: a line saying what a list is, and Choose days.
// - A list: GroceryListView. Its head (days, recipes, Add item, Copy as
//   text, the waiting line), its aisles, the lines left off and Clear list.
//   With no recipe planned and no line, a line says to plan on the Day tab
//   or add items. With recipes planned and nothing to buy, a line says so.
// - The days sheet and Clear's confirmation live here, so a save that starts
//   the first list, or a clear that ends one, never unmounts them mid-slide.
// - Focus never falls to the page: after days are saved it lands on the
//   days button, also on a new list, and after a clear on Choose days.
// - A clear that met a list another device put in its place has nothing
//   left to confirm: the dialog closes, a toast says the list changed, and
//   focus lands on the new list's Clear list.
// - One list view per list, keyed by its id (see GroceryListView).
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

/** No list yet: what a list is, and the days to choose. */
function NoList({
  onDays,
  chooseRef,
}: {
  onDays: (opener: HTMLElement) => void;
  chooseRef: Ref<HTMLButtonElement>;
}): ReactElement {
  const t = useTranslations("groceries");
  return (
    <Notice
      text={t("none.body")}
      action={
        <button
          ref={chooseRef}
          type="button"
          data-choose-days=""
          onClick={(e) => onDays(e.currentTarget)}
          className={`${btnPrimary} w-full md:w-auto`}
        >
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
  // Days saved: the button that opened the sheet may have gone, with the no-list state or with a list that
  // days sharing none replaced, so focus lands on the days button once it is on the page.
  const daysButtonRef = useRef<HTMLButtonElement>(null);
  const focusDays = useRef(false);
  useEffect(() => {
    if (!focusDays.current || days.isOpen || !daysButtonRef.current) return;
    focusDays.current = false;
    restoreFocus(daysButtonRef.current);
  });
  // Clear's confirmation, kept here: the clear leads to the no-list state, and the dialog slides out over it.
  // Once cleared, focus lands on Choose days.
  const clear = useSheetTarget<GroceryList>();
  const [clearing, setClearing] = useState(false);
  const [clearError, setClearError] = useState<string | null>(null);
  const chooseRef = useRef<HTMLButtonElement>(null);
  const focusChoose = useRef(false);
  useEffect(() => {
    if (!focusChoose.current || clear.isOpen || !chooseRef.current) return;
    focusChoose.current = false;
    restoreFocus(chooseRef.current);
  });
  // A clear that met another list: the button that opened the dialog went with the list it was on.
  const clearButtonRef = useRef<HTMLButtonElement>(null);
  const focusClear = useRef(false);
  useEffect(() => {
    if (!focusClear.current || clear.isOpen || !clearButtonRef.current) return;
    focusClear.current = false;
    restoreFocus(clearButtonRef.current);
  });
  const toast = useToast();
  async function confirmClear(): Promise<void> {
    const shown = clear.shown?.value;
    if (clearing || !shown) return;
    setClearError(null);
    setClearing(true);
    const done = await actions.clear(shown);
    setClearing(false);
    if (!done.ok) {
      if (getErrorCode(done.cause) === "grocery_list_changed") {
        // The list confirmed is gone, and the page shows the one there is now.
        toast.show({ message: done.failure });
        focusClear.current = true;
        clear.close();
        return;
      }
      setClearError(done.failure);
      return;
    }
    focusChoose.current = true;
    clear.close();
  }
  const data = query.data;
  let body: ReactNode;
  if (data) {
    const onDays = (opener: HTMLElement) => days.open(opener, data);
    body = data.list ? (
      <GroceryListView
        key={data.list.id}
        list={data}
        onDays={onDays}
        onClear={(opener) => {
          setClearError(null);
          clear.open(opener, data);
        }}
        daysButtonRef={daysButtonRef}
        clearButtonRef={clearButtonRef}
      />
    ) : (
      <NoList onDays={onDays} chooseRef={chooseRef} />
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
            focusDays.current = true;
          }}
          list={days.shown.value}
          actions={actions}
        />
      )}
      {clear.shown && (
        <ConfirmDialog
          key={clear.shown.key}
          open={clear.isOpen}
          title={t("clear.title")}
          message={t("clear.body")}
          confirmLabel={t("clear.confirm")}
          busyLabel={t("clear.busy")}
          isLoading={clearing}
          error={clearError}
          returnFocusTo={clear.shown.opener}
          onConfirm={() => void confirmClear()}
          onCancel={clear.close}
        />
      )}
    </PageContainer>
  );
}
