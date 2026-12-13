"use client";

import { focusField } from "@/components/form/focus";
import { FormSheet, type FormFailure, type FormSheetCallerProps } from "@/components/ui/FormSheet";
import type { EntryActions } from "@/hooks/useEntryActions";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { useFailureLine } from "@/hooks/useFailureLine";
import { useKnownOffline } from "@/hooks/useKnownOffline";
import { useListLeftOut } from "@/hooks/useListLeftOut";
import { useSentIds } from "@/hooks/useSentIds";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { useToday } from "@/hooks/useToday";
import { proposeFill } from "@/lib/api/fills";
import { getErrorCode, LIBRARY_ITEM_GONE } from "@/lib/errors";
import { OfflineError } from "@/lib/failure";
import { focusAfterRowRemoval } from "@/lib/focusAfterRemoval";
import { addDays } from "@/lib/localDate";
import { dayRangeQuery } from "@/lib/queryOptions";
import type { FillAlternativesBody, GapItem, ItemUse } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactElement, type RefObject } from "react";
import { FILL_DAY_COUNT, fillable, FillDays, type FillDaysRead } from "./FillDays";
import { DIFFERENT_PROPOSAL, FillProposal } from "./FillProposal";
import {
  addShown,
  alternativesBodyOf,
  countOf,
  planEntriesOf,
  proposalOf,
  rowAt,
  shownOf,
  withoutRow,
  withSwap,
  type FillSheetProposal,
} from "./fillState";
import { suggestionName } from "./gapLine";
import { LeftOutLine } from "./LeftOutLine";
import { SwapSheet } from "./SwapSheet";

// ---------------------------------------------------------------------------
// FillSheet: "Fill days". Proposes planned entries from the person's library
// for the days they choose, lets them swap or remove items, and adds what is
// left to the plan in one request with one Undo.
//
// - One tall form sheet with two views, so its top edge, title and footer
//   never move: the days (FillDays) and the proposal (FillProposal). The
//   footer holds Cancel and the submit, Propose in the days view and Add to
//   plan in the proposal. Different proposal sits in the proposal's first
//   row, opposite Days, and submits the form in its own mode.
// - Propose sends the ticked days and starts afresh. Different proposal sends
//   the same days again with every item shown since the last Propose as
//   `shownBefore`. A new proposal replaces the body's content, scrolled to
//   its top, and focus goes to its first day's heading, so a screen reader
//   hears that it arrived. Days puts focus on the first box that can be
//   ticked.
// - Swap opens the swap sheet stacked on this one. While it is open this
//   sheet takes no Escape, outside press or drag, its footer is covered, and
//   a close of its own is refused.
// - The ids belong to this open: each item gets its id when it arrives in a
//   proposal or is swapped in, and keeps it while it stays. Add to plan
//   again after "Could not confirm." sends the same ids, so each entry lands
//   once. Every id sent and no longer on screen is removed once a send
//   succeeds, and Undo removes every id this open sent. A press that sent
//   nothing (offline, or held while the app asks for today) counts as no
//   send.
// - A read that fails says so in the footer line, and the view stays: a
//   server without the fill routes answers 404, which reads "The proposal
//   did not load." and nothing else changes.
// - The days view says what the list leaves out (`LeftOutLine`), the line
//   the Day tab shows under From your library. It has no control of its
//   own: Filter there changes it. A proposal built under another choice,
//   after a change on another device, makes that choice the one in force.
// - The toast shows once the sheet has slid out. Focus is back on Fill
//   days, brought into view when the new entries pushed it off screen.
// ---------------------------------------------------------------------------

export interface FillSheetProps extends FormSheetCallerProps {
  /** The day on screen when it opened: the first of the days it lists. */
  fromDate: string;
  actions: EntryActions;
}

/** Shows the toast `ref` holds, once. */
function announceOnce(ref: RefObject<(() => void) | null>): void {
  const show = ref.current;
  ref.current = null;
  show?.();
}

interface SwapOpen {
  slot: string;
  name: string;
  body: FillAlternativesBody;
}

export function FillSheet({ open, returnFocusTo, onClose, onSaved, fromDate, actions }: FillSheetProps): ReactElement {
  const t = useTranslations("day.fill");
  const errorCopy = useErrorCopy();
  const failureLine = useFailureLine("form", "save");
  const offline = useKnownOffline();
  const { today } = useToday();
  const listed = useListLeftOut();
  const id = useId();
  const boxId = (date: string): string => `${id}-day-${date}`;

  const range = useQuery(dayRangeQuery(fromDate, addDays(fromDate, FILL_DAY_COUNT - 1)));
  const days = range.data?.days;
  const read: FillDaysRead =
    days !== undefined
      ? { status: "ready", days }
      : range.isError || range.fetchStatus === "paused"
        ? { status: "failed", offline: range.fetchStatus === "paused" || offline, retry: () => void range.refetch() }
        : { status: "loading" };

  // The shown day is ticked when it can be filled, once the days arrive.
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);
  if (ticked === null && days !== undefined) {
    const shown = days.find((d) => d.date === fromDate);
    setTicked(new Set(shown && fillable(shown) ? [fromDate] : []));
  }
  const [ticksChanged, setTicksChanged] = useState(false);
  const [noneChosen, setNoneChosen] = useState(false);
  const [view, setView] = useState<"days" | "proposal">("days");
  const [proposal, setProposal] = useState<FillSheetProposal | null>(null);
  const [formError, setFormError] = useState<FormFailure | null>(null);
  const [running, setRunning] = useState<"propose" | "plan" | null>(null);
  const swap = useSheetTarget<SwapOpen>();

  // Every item shown since the last Propose, by date, for Different proposal.
  const shownRef = useRef<ItemUse[]>([]);
  // Every id this open sent, with its date.
  const sentIds = useSentIds();
  // A plan went through: once the sheet has slid out, Fill days is brought into view.
  const plannedRef = useRef(false);
  // The plan's toast, shown once the sheet has slid out, or as it unmounts mid-slide.
  const announceRef = useRef<(() => void) | null>(null);
  // False once the sheet has left the page, such as on Back while a plan is out.
  const mountedRef = useRef(false);
  useEffect(() => {
    mountedRef.current = true;
    const pending = announceRef;
    return () => {
      mountedRef.current = false;
      announceOnce(pending);
    };
  }, []);

  // A new view shows from its top, with focus at its start: a new proposal's
  // first heading, or the days' first box that can be ticked.
  const bodyRef = useRef<HTMLDivElement>(null);
  const [arrival, setArrival] = useState<{ n: number; focus: "heading" | "box" } | null>(null);
  useLayoutEffect(() => {
    if (arrival === null) return;
    const view = bodyRef.current;
    const body = view?.closest<HTMLElement>("[data-sheet-body]");
    if (body) body.scrollTop = 0;
    const target =
      arrival.focus === "heading"
        ? view?.querySelector<HTMLElement>("[data-fill-heading]")
        : view?.querySelector<HTMLElement>('input[type="checkbox"]:not(:disabled)');
    target?.focus({ preventScroll: true });
  }, [arrival]);
  const arrive = (focus: "heading" | "box"): void => setArrival((a) => ({ n: (a?.n ?? 0) + 1, focus }));

  const count = proposal ? countOf(proposal) : { entries: 0, days: 0 };

  function tick(date: string, on: boolean): void {
    const next = new Set(ticked ?? []);
    if (on) next.add(date);
    else next.delete(date);
    setTicked(next);
    setTicksChanged(true);
    if (noneChosen) {
      setNoneChosen(false);
      setFormError(null);
    }
  }

  function close(): void {
    // The swap sheet is on top: this sheet never closes alone under it.
    if (swap.isOpen) return;
    onClose();
  }

  /** The line for a read of the fill routes that failed. */
  function readFailure(err: unknown): string {
    const code = getErrorCode(err);
    if (code === "fill_item_not_found" || code === "fill_date_past") return errorCopy.forCode(code);
    return t("failed");
  }

  async function propose(dates: string[], shownBefore: ItemUse[]): Promise<void> {
    if (offline) {
      setFormError({ line: t("offline"), cause: null });
      return;
    }
    setRunning("propose");
    try {
      const answer = await proposeFill({ dates, shownBefore });
      const next = proposalOf(answer);
      listed.adopt(next.leftOut);
      shownRef.current = addShown(shownBefore, shownOf(next));
      setProposal(next);
      setView("proposal");
      arrive("heading");
    } catch (err) {
      setFormError({ line: readFailure(err), cause: null });
    } finally {
      setRunning(null);
    }
  }

  async function addToPlan(current: FillSheetProposal): Promise<void> {
    const entries = planEntriesOf(current);
    if (entries.length === 0) return;
    const { sent, stale, unsend } = sentIds.record(entries.map((e) => ({ id: e.id, date: e.date })));

    setRunning("plan");
    let done;
    try {
      done = await actions.plan({ entries, stale, sent });
    } catch (err) {
      if (err instanceof OfflineError) unsend();
      const code = getErrorCode(err);
      const line =
        code !== undefined && LIBRARY_ITEM_GONE.has(code) ? errorCopy.forCode("fill_item_not_found") : failureLine(err);
      setFormError({ line, cause: err });
      setRunning(null);
      return;
    }
    if (done === "held") {
      unsend();
      setRunning(null);
      return;
    }
    if (!mountedRef.current) return done.announce();
    // Still busy: the sheet slides out showing what was on screen.
    announceRef.current = done.announce;
    plannedRef.current = true;
    onSaved?.();
    onClose();
  }

  async function handleSubmit(mode?: string): Promise<void> {
    if (running !== null || actions.holding || swap.isOpen) return;
    setFormError(null);
    if (mode === DIFFERENT_PROPOSAL && proposal) {
      const shownBefore = addShown(shownRef.current, shownOf(proposal));
      return propose(
        proposal.days.map((d) => d.date),
        shownBefore,
      );
    }
    if (view === "proposal" && proposal) return addToPlan(proposal);

    const chosen = (days ?? []).filter((d) => fillable(d) && ticked?.has(d.date) === true).map((d) => d.date);
    if (chosen.length === 0) {
      if (days === undefined) return;
      setNoneChosen(true);
      setFormError({ line: t("noneChosen"), cause: null });
      const first = days.find(fillable);
      if (first) focusField(boxId(first.date));
      return;
    }
    // A Propose from the days starts afresh: nothing shown before counts.
    return propose(chosen, []);
  }

  function remove(slot: string, opener: HTMLElement): void {
    if (!proposal || running !== null) return;
    const at = rowAt(proposal, slot);
    if (!at) return;
    // Read before the row goes: the same control in the next row, else the
    // one before, else the day's heading.
    const heading = opener.closest("section")?.querySelector<HTMLElement>("h3") ?? null;
    const next = focusAfterRowRemoval(opener, heading);
    // The next row keeps its node (its key is its slot), so it takes focus now.
    next?.focus();
    setProposal(withoutRow(proposal, slot));
    setFormError(null);
  }

  function openSwap(slot: string, opener: HTMLElement): void {
    if (!proposal || running !== null) return;
    const at = rowAt(proposal, slot);
    if (!at) return;
    setFormError(null);
    swap.open(opener, {
      slot,
      name: suggestionName(at.row.item),
      body: alternativesBodyOf(proposal, at.date, at.row),
    });
  }

  function pick(slot: string, item: GapItem): void {
    setProposal((p) => (p ? withSwap(p, slot, item) : p));
    swap.close();
  }

  const inProposal = view === "proposal" && proposal !== null;
  const swapShown = swap.shown;
  return (
    <FormSheet
      open={open}
      onClose={close}
      title={t("title")}
      description={inProposal ? undefined : t("description")}
      returnFocusTo={returnFocusTo}
      dirty={proposal !== null || ticksChanged}
      submitting={running !== null}
      held={actions.holding}
      onSubmit={handleSubmit}
      formError={formError}
      idle={inProposal ? t("addToPlan") : t("propose")}
      busy={inProposal ? t("adding") : t("proposing")}
      submitDisabled={inProposal && count.entries === 0}
      sheet={{
        size: "tall",
        panelClassName: "md:max-w-lg",
        onClosed: () => {
          announceOnce(announceRef);
          // The new entries may have pushed Fill days, which holds focus again, off screen.
          if (plannedRef.current && returnFocusTo && document.activeElement === returnFocusTo) {
            returnFocusTo.scrollIntoView({ block: "nearest" });
          }
        },
        stacked: swapShown && (
          <SwapSheet
            key={swapShown.key}
            open={swap.isOpen}
            onClose={swap.close}
            returnFocusTo={swapShown.opener}
            openKey={swapShown.key}
            name={swapShown.value.name}
            body={swapShown.value.body}
            onPick={(item) => pick(swapShown.value.slot, item)}
          />
        ),
      }}
    >
      {() => (
        <div ref={bodyRef} data-fill-view={inProposal ? "proposal" : "days"}>
          {inProposal ? (
            <FillProposal
              proposal={proposal}
              today={today}
              inert={running !== null}
              proposing={running === "propose"}
              held={actions.holding}
              onBack={() => {
                if (running !== null) return;
                setFormError(null);
                setView("days");
                arrive("box");
              }}
              onSwap={openSwap}
              onRemove={remove}
            />
          ) : (
            <>
              <LeftOutLine leftOut={listed.leftOut} className="mb-3" />
              <FillDays
                read={read}
                today={today}
                ticked={ticked ?? new Set()}
                onTick={tick}
                noneChosen={noneChosen}
                boxId={boxId}
              />
            </>
          )}
        </div>
      )}
    </FormSheet>
  );
}
