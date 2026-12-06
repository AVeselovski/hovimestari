"use client";

import { amountLine, spokenLine, type GroceryWords } from "@/components/groceries/groceryFormat";
import { TickMark } from "@/components/groceries/TickMark";
import { shownTick, useTickEntry } from "@/components/groceries/useTick";
import { Icon } from "@/components/Icon";
import { ExternalLink } from "@/components/ui/ExternalLink";
import {
  listRow,
  rowControlProps,
  rowControlShape,
  rowControlWash,
  rowEdgeEnd,
  rowMain,
  rowMainEdges,
} from "@/components/ui/styles";
import type { GroceryLine, GroceryStore } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { memo, useId, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// GroceryLineRow: one line of the list, on the row form.
//
// - The body is the row's main control, a checkbox: the tick, then the name
//   and, under it, the amount line in the mono face. A press ticks or
//   unticks the line and washes the whole row.
// - The store link is a second control after the body, a 44px shape that
//   washes alone. It is absent when the person chose no store.
// - ⋯ is the row's last control, the same 44px shape at the row's end. It
//   opens the line sheet, to change, move, leave off or remove the line.
// - The amount line is one line, cut with an ellipsis at the row's width, so
//   a row never grows when its text changes. A line with no amount keeps the
//   line's room empty. The accessible name reads it whole.
// - Ticked, the name is struck through and both lines turn muted. A strike
//   changes no metrics, so ticking moves nothing.
//
// A row draws its tick from the outbox's entry over the server's line. It
// reads its own entry (`useTickEntry`), which reads only the outbox's stable
// context, so it redraws when that entry changes and not when another does.
// It is memoised on the line, which keeps its identity until it changes, so
// a read that changes nothing re-renders no row.
//
// The tick mark sits beside the name's first line, so a name that wraps
// keeps its mark at the top.
// ---------------------------------------------------------------------------

export interface GroceryLineRowProps {
  line: GroceryLine;
  /** The list the line is on, for this device's press on it. */
  listId: string | null;
  store: GroceryStore;
  words: GroceryWords;
  onTick: (line: GroceryLine, ticked: boolean) => void;
  /** ⋯ was pressed: opens the line sheet, returning focus to `opener`. */
  onChange: (line: GroceryLine, opener: HTMLElement) => void;
}

export const GroceryLineRow = memo(function GroceryLineRow({
  line,
  listId,
  store,
  words,
  onTick,
  onChange,
}: GroceryLineRowProps): ReactElement {
  const t = useTranslations("groceries.line");
  const tStores = useTranslations("groceries.stores");
  const id = useId();
  const entry = useTickEntry(listId, line.key);
  const shown = shownTick(line, entry);
  const amount = amountLine(line, shown, words);
  const link =
    store === "s_kaupat" && line.storeUrl !== null ? { url: line.storeUrl, store: tStores("s_kaupat") } : null;
  const waitingId = `${id}-waiting`;
  return (
    <li data-grocery-line={line.key} className={`${listRow} border-b border-rule`}>
      <button
        type="button"
        role="checkbox"
        aria-checked={shown.ticked}
        aria-label={spokenLine(line, shown, words)}
        aria-describedby={shown.waiting ? waitingId : undefined}
        data-row-main=""
        onClick={() => onTick(line, !shown.ticked)}
        className={`${rowMain} ${rowMainEdges(true)} flex min-h-14 min-w-0 flex-1 items-start gap-3 py-2 text-left`}
      >
        <TickMark ticked={shown.ticked} waiting={shown.waiting} />
        <span className="min-w-0 flex-1">
          <span
            data-line-name=""
            className={`block text-base break-words ${shown.ticked ? "text-ink-muted line-through" : "text-ink"}`}
          >
            {line.name}
          </span>
          <span data-line-amount="" className="block h-5 truncate font-mono text-sm leading-5 text-ink-muted">
            {amount}
          </span>
        </span>
      </button>
      {shown.waiting && (
        <span id={waitingId} hidden>
          {t("waiting")}
        </span>
      )}
      {link !== null && (
        <ExternalLink
          href={link.url}
          label={t("link", { store: link.store, name: line.name })}
          {...rowControlProps("flex items-center pl-1 text-ink-muted")}
        >
          <span className={`${rowControlShape} ${rowControlWash} rounded-pill`}>
            <Icon name="externalLink" className="size-5" />
          </span>
        </ExternalLink>
      )}
      <button
        type="button"
        data-line-change=""
        aria-haspopup="dialog"
        aria-label={t("change", { name: line.name })}
        onClick={(e) => onChange(line, e.currentTarget)}
        {...rowControlProps(`${rowEdgeEnd} flex items-center text-ink-muted ${link === null ? "pl-1" : ""}`)}
      >
        <span className={`${rowControlShape} ${rowControlWash} rounded-pill`}>
          <Icon name="ellipsis" className="size-6" />
        </span>
      </button>
    </li>
  );
});
