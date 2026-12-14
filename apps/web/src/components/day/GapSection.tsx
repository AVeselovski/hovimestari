"use client";

import { FilterButton } from "@/components/library/FilterButton";
import { useLogAgain, type LogAgainFailure, type LogAgainItem } from "@/components/log/useLogAgain";
import { Checkbox } from "@/components/ui/Checkbox";
import { RowActionButton } from "@/components/ui/RowActionButton";
import {
  btnSecondary,
  btnText,
  dayEntriesHeading,
  dayGapActions,
  dayGapHead,
  fieldHintClass,
  rowList,
  sectionTitle,
} from "@/components/ui/styles";
import { useToast } from "@/components/ui/Toast";
import { useArmedAfterChange } from "@/hooks/useArmedAfterChange";
import type { AddDone, EntryActions } from "@/hooks/useEntryActions";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useListLeftOut } from "@/hooks/useListLeftOut";
import { OfflineError, unconfirmed } from "@/lib/failure";
import { formatKcal } from "@/lib/foodFormat";
import { afterFoodGone, afterRecipeGone, afterSavedMealGone } from "@/lib/invalidation";
import { answeredLeftOut, leftOutCountOf, leftOutInEffect, leftOutKey } from "@/lib/leftOut";
import { suggestionsQuery } from "@/lib/queryOptions";
import { formatTarget } from "@/lib/targetFormat";
import { leftOutSize, type Suggestion } from "@hovimestari/types";
import { useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactElement } from "react";
import {
  plannedToUpper,
  readingKey,
  suggestionAgainItem,
  suggestionAmount,
  suggestionKey,
  useHeldRows,
  useRowOrderKey,
  useSuggestionAmountLabels,
  type GapDay,
} from "./gapLine";
import { LeftOutLine } from "./LeftOutLine";
import { GAP_ROW_ATTRIBUTE, SuggestionRow } from "./SuggestionRow";
import { useGapList } from "./useGapList";
import { useRowFocusKeeper } from "./useRowFocusKeeper";

// ---------------------------------------------------------------------------
// GapSection: "From your library" on the Day tab, after the entries, on today
// and later days with targets. The person's recipes, saved meals and the
// favourite foods they have eaten, ranked against the day's gap by the app's
// one rule (docs/features/the-gap.md), each at its last amount.
//
// Top to bottom: the heading row with Filter and Fill, the line that
// says what the list leaves out, the Planned line, the rule line, up to five
// rows and "Show more" with the count of the rest, then the box that adds
// the items past the upper bound under their own heading. The Planned line is there only while it
// holds a figure: the calories to the upper bound while Planned is below the
// range. A closed day says so in one line, read from the day itself, so it
// shows at once. The heading row is the same in every state, so Filter and
// Fill sit in the same place on a loading, closed, empty or listed day. Fill
// shows the word "Fill" and is named "Fill days", the title of the sheet it
// opens.
//
// What the list leaves out is the account's choice (`useListLeftOut`).
// Filter shows how many kinds and sources it leaves out, and the line names
// them, both from the first frame. The list is read under that choice. An
// answer built under another, after a change on another device, becomes the
// choice in force, and the list it came with is kept under the new choice,
// so the line, the count and the rows agree. A list with everything left
// out, or with nothing listed that fits, says so in words of its own.
//
// A row's body opens the log sheet on the item, with its amount and Planned
// chosen (`onOpenItem`). Its "+" adds the item to the plan, on today too,
// through `useLogAgain`. The answer's toast says so, with Undo. A failure goes
// to the toast, with Try again where the add may not have landed. An item
// found gone leaves the list, which is read again.
//
// What holds between states:
// - The section is the last thing on the tab, so nothing in it moves what is
//   above it.
// - The rows hold their order while the planned reading is the same
//   (`useHeldRows`). A new item shows after the last row, and a new reading
//   replaces the rows in one render.
// - From a press on "+", no row and no "+" takes a press until the list for
//   the new plan shows, and for half a second after it shows when it moves a
//   row (`useArmedAfterChange`). A list that keeps the row order takes
//   presses as soon as it lands. Any change of the plan, and any read that
//   moves a row or takes one away, holds presses the same way. A read that
//   moves no row holds nothing. Every answered add counts as a change, so an
//   add that moves no figure still ends with the rows taking presses, half a
//   second after its answer. A failed, replayed or held add takes presses
//   again at once, and a Try again that sends nothing takes no press away. A
//   section that opens with its list already read takes presses at once. A
//   read that fails or waits for a connection shows its line in place of the
//   rows.
// - While the plan on screen is newer than the list's answer, every row's
//   "Planned becomes" line holds nothing and keeps its room, and the list is
//   read again.
// - Ticking the box adds rows under it, and the rows above it stay: the
//   list without the items past the bound stays on screen while the list
//   with them loads.
// ---------------------------------------------------------------------------

/** How many rows show before "Show more". */
export const GAP_ROWS_SHOWN = 5;
/** How many empty rows the loading frame draws. */
const LOADING_ROWS = 3;

export interface GapSectionProps {
  /** The day shown, with a gap: today or later, with targets. */
  day: GapDay;
  actions: EntryActions;
  /** Opens the log sheet on the item, with its amount and Planned chosen. */
  onOpenItem: (item: Suggestion, opener: HTMLElement) => void;
  /** Fill days was pressed: open the fill sheet on this day and the six after it. */
  onFillDays: (opener: HTMLElement) => void;
  /** Filter was pressed: open the sheet that chooses what the list leaves out. */
  onLeftOut: (opener: HTMLElement) => void;
}

export function GapSection({ day, actions, onOpenItem, onFillDays, onLeftOut }: GapSectionProps): ReactElement {
  const t = useTranslations("day.gap");
  const tSummary = useTranslations("day.summary");
  const tToast = useTranslations("toast");
  const tLog = useTranslations("log");
  const tFoods = useTranslations("foods.sheet");
  const client = useQueryClient();
  const toast = useToast();
  const toastLine = useFailureLine("full", "save");
  const date = day.date;
  const gap = day.gap;

  const [ticked, setTicked] = useState(false);
  const [all, setAll] = useState(false);
  // Rows whose item a press found gone. Kept out for the life of the section: a deleted item does not come back.
  const [gone, setGone] = useState<ReadonlySet<string>>(new Set());

  const plan = readingKey(day.withPlan);
  const listed = useListLeftOut();
  const { shown, over, list, includeOver, current, listReading, waiting } = useGapList(
    date,
    gap,
    plan,
    ticked,
    listed.key,
  );

  // What the line and Filter show: the choice the list on screen was built under, read during render, so its
  // rows never paint beside another choice's line. Before a list has come, and for a server that does not say,
  // the choice in force.
  const shownLeftOut = (list === undefined ? null : answeredLeftOut(list)) ?? listed.leftOut;

  // An answer built under another choice than the one in force: that choice was made elsewhere, and becomes
  // the one in force. The list stays on screen under it. This only brings the cache in step: the line and
  // Filter already show the answer's choice.
  const { adopt } = listed;
  useEffect(() => {
    if (list === undefined) return;
    const answered = answeredLeftOut(list);
    if (answered === null || leftOutKey(answered) === listed.key) return;
    // Adopting drops every cached list, this one too, so it is seeded under its own choice after.
    adopt(answered);
    client.setQueryData(suggestionsQuery(date, includeOver, leftOutKey(answered)).queryKey, list);
  }, [adopt, client, date, includeOver, list, listed.key]);

  const fittingAll = useMemo(
    () => list?.suggestions.filter((s) => s.fits && !gone.has(suggestionKey(s))),
    [list, gone],
  );
  const overAll = useMemo(
    () =>
      ticked && over.data !== undefined
        ? over.data.suggestions.filter((s) => !s.fits && !gone.has(suggestionKey(s)))
        : undefined,
    [ticked, over.data, gone],
  );
  const fitting = useHeldRows(fittingAll, listReading);
  const overRows = useHeldRows(overAll, listReading);
  // How many of this section's adds were answered. Each answer changes the key, so the rows take presses again
  // once the wait for the list and the delay end, even when the add moved no figure and no row.
  const [answered, setAnswered] = useState(0);
  // Rows for this plan on the first render were read before the section mounted: they take presses at once.
  const arming = useArmedAfterChange(
    `${useRowOrderKey(plan, fitting, overRows)}@${answered}`,
    waiting,
    current && fitting !== undefined,
  );
  const { release, disarm } = arming;

  const onLogged = useCallback(
    (done: AddDone) => {
      done.announce();
      // A replay changes nothing on the day, so no new list follows it.
      if (done.outcome === "replayed") release();
      else setAnswered((n) => n + 1);
    },
    [release],
  );
  const onGone = useCallback(
    (kind: LogAgainItem["kind"], id: string) => {
      release();
      setGone((prev) => new Set(prev).add(`${kind}:${id}`));
      if (kind === "recipe") {
        toast.show({ message: tLog("recipeGone") });
        void afterRecipeGone(client, id);
      } else if (kind === "saved_meal") {
        toast.show({ message: tLog("mealGone") });
        void afterSavedMealGone(client, id);
      } else {
        toast.show({ message: tFoods("gone") });
        void afterFoodGone(client, id);
      }
    },
    [client, release, tFoods, tLog, toast],
  );
  // Whether writes wait while the app asks for today, and whether another add is out, as they are when the
  // toast's Try again is pressed. `busyRef` follows `again.busyKey` below.
  const holdingRef = useRef(actions.holding);
  useLayoutEffect(() => {
    holdingRef.current = actions.holding;
  }, [actions.holding]);
  const busyRef = useRef(false);
  const sayFailure = useCallback(
    (_text: string, failure: LogAgainFailure) => {
      release();
      const { error, retry } = failure;
      // Try again is a press of "+" from the toast: the rows wait for its answer as for the first.
      // While writes wait or another add is out it sends nothing, as "+" does, so it takes no press away.
      const again = (): void => {
        if (holdingRef.current || busyRef.current) return;
        disarm();
        retry();
      };
      // The line words every failure. Try again is offered where the request went out and may not have landed.
      const mayRetry = !(error instanceof OfflineError) && unconfirmed(error);
      toast.show({
        message: toastLine(error),
        action: mayRetry ? { label: tToast("retry"), onPress: again } : undefined,
      });
    },
    [disarm, release, tToast, toast, toastLine],
  );
  const statusAt = useCallback(() => "planned" as const, []);
  const again = useLogAgain({
    date,
    statusAt,
    actions,
    onLogged,
    onGone,
    sayFailure,
    staysBusy: false,
    onHeld: release,
  });
  useLayoutEffect(() => {
    busyRef.current = again.busyKey !== null;
  }, [again.busyKey]);

  const labels = useSuggestionAmountLabels();
  const itemOf = (s: Suggestion): LogAgainItem => suggestionAgainItem(s, suggestionAmount(s, labels));
  const onAdd = (s: Suggestion): void => {
    if (actions.holding || again.busyKey !== null) return;
    disarm();
    again.press(itemOf(s));
  };

  // A focused row that a new list took away hands focus to the row now in its place, else to the heading.
  const sectionRef = useRef<HTMLElement>(null);
  const keeper = useRowFocusKeeper(sectionRef, GAP_ROW_ATTRIBUTE, [fitting, overRows]);

  // "Show more" takes its own button away: focus goes to the first row it revealed.
  const revealing = useRef(false);
  useLayoutEffect(() => {
    if (!all || !revealing.current) return;
    revealing.current = false;
    sectionRef.current?.querySelectorAll<HTMLElement>(`[${GAP_ROW_ATTRIBUTE}]`)[GAP_ROWS_SHOWN]?.focus();
  }, [all]);

  const upper = formatKcal(day.targets.energyKcal.upper);
  const approx = gap.includesEstimate ? tSummary("approx") : "";
  const toUpper = plannedToUpper(gap);

  const rowsOf = (rows: readonly Suggestion[], name: string) => (
    <ul
      data-gap-rows={name}
      className={`${rowList} border-t border-rule`}
      onFocus={keeper.onFocus}
      onBlur={keeper.onBlur}
      {...arming.guardProps}
    >
      {rows.map((s) => {
        const key = suggestionKey(s);
        const item = itemOf(s);
        const busyKey = again.keyOf(item);
        return (
          <SuggestionRow
            key={key}
            suggestion={s}
            rowKey={key}
            amount={item.amount}
            afterShown={current}
            busy={again.busyKey === busyKey}
            unavailable={actions.holding || again.busyKey !== null}
            onOpen={onOpenItem}
            onAdd={onAdd}
          />
        );
      })}
    </ul>
  );

  const ruleLine = <p className={`${fieldHintClass} mt-0 mb-2`}>{t("rule")}</p>;
  // Empty rows as tall as a row with a one-line name, so the rows that replace them move nothing under them.
  const loadingRows = (
    <div aria-hidden="true" data-gap-loading-rows="" className={`${rowList} border-t border-rule`}>
      {Array.from({ length: LOADING_ROWS }, (_, i) => (
        // The row's 88 pixels and its rule under them, as an `<li>` of the rows is.
        <div key={i} className="border-b border-rule">
          <div className="h-22" />
        </div>
      ))}
    </div>
  );
  const overCount = list?.overCount ?? 0;
  const box = (overCount > 0 || ticked) && (
    <Checkbox
      checked={ticked}
      onChange={setTicked}
      className="mt-2 flex min-h-11 items-center gap-3 text-base text-ink"
    >
      {t("includeOver", { upper })}
    </Checkbox>
  );
  const overPart = ticked && (
    <div data-gap-over="">
      {overRows !== undefined && overRows.length > 0 && (
        <>
          <h3 className={`${sectionTitle} mt-4 mb-1`}>{t("overHeading", { upper })}</h3>
          {rowsOf(overRows, "over")}
        </>
      )}
      {over.data === undefined && !over.isError && over.fetchStatus !== "paused" && (
        <div className="mt-4">{loadingRows}</div>
      )}
      {over.data === undefined && !over.isError && over.fetchStatus === "paused" && (
        <p role="status" className="mt-2 py-3 text-base text-ink">
          {t("offline")}
        </p>
      )}
      {over.data === undefined && over.isError && (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <p role="status" className="text-base text-ink">
            {t("failed")}
          </p>
          <button type="button" onClick={() => void over.refetch()} className={btnSecondary}>
            {t("retry")}
          </button>
        </div>
      )}
    </div>
  );

  let body: ReactElement;
  if (gap.closed) {
    body = <p className="py-3 text-base text-ink-muted">{t("closed")}</p>;
  } else if (list === undefined || (!current && (shown.isError || shown.fetchStatus === "paused"))) {
    if (shown.isError) {
      body = (
        <div className="flex flex-wrap items-center gap-3 py-2">
          <p role="status" className="text-base text-ink">
            {t("failed")}
          </p>
          <button type="button" onClick={() => void shown.refetch()} className={btnSecondary}>
            {t("retry")}
          </button>
        </div>
      );
    } else if (shown.fetchStatus === "paused") {
      body = (
        <p role="status" className="py-3 text-base text-ink">
          {t("offline")}
        </p>
      );
    } else {
      body = (
        <div data-gap-loading="">
          {ruleLine}
          {loadingRows}
        </div>
      );
    }
  } else if (fitting === undefined || (fitting.length === 0 && overCount === 0 && !ticked)) {
    body = (
      <p className="py-3 text-base text-ink-muted">
        {leftOutCountOf(list) > 0 ? t("emptyLeftOut") : t("emptyLibrary")}
      </p>
    );
  } else if (fitting.length === 0) {
    body = (
      <div>
        <p className="py-3 text-base text-ink-muted">
          {leftOutCountOf(list) > 0 ? t("noneListedFits", { upper }) : t("noneFits", { upper })}
        </p>
        {box}
        {overPart}
      </div>
    );
  } else {
    const capped = !all && fitting.length > GAP_ROWS_SHOWN;
    body = (
      <div>
        {ruleLine}
        {rowsOf(capped ? fitting.slice(0, GAP_ROWS_SHOWN) : fitting, "fitting")}
        {capped && (
          <button
            type="button"
            data-gap-more=""
            onClick={() => {
              revealing.current = true;
              setAll(true);
            }}
            className={`${btnText} mt-1 w-full justify-center`}
          >
            {t("more", { count: fitting.length - GAP_ROWS_SHOWN })}
          </button>
        )}
        {box}
        {overPart}
      </div>
    );
  }

  return (
    <section ref={sectionRef} aria-labelledby="day-gap" data-gap-section="">
      <div className={dayGapHead} data-gap-head="">
        <h2 id="day-gap" tabIndex={-1} className={dayEntriesHeading}>
          {t("title")}
        </h2>
        <div className={dayGapActions}>
          <FilterButton inForce={leftOutSize(leftOutInEffect(shownLeftOut))} onOpen={onLeftOut} withWord />
          <RowActionButton
            icon="squaresPlus"
            data-fill-days=""
            aria-haspopup="dialog"
            aria-label={t("fillDays")}
            aria-disabled={actions.holding || undefined}
            onClick={(e) => {
              if (!actions.holding) onFillDays(e.currentTarget);
            }}
          >
            {t("fill")}
          </RowActionButton>
        </div>
      </div>
      <LeftOutLine leftOut={shownLeftOut} className="mb-2" />
      {toUpper !== null && (
        <p data-gap-planned="" className="mb-2 text-sm text-ink">
          {t("plannedToUpper", { upper: `${approx}${formatTarget(toUpper)}` })}
        </p>
      )}
      {body}
    </section>
  );
}
