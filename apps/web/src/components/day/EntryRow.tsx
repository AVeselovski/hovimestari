"use client";

import { MacroDot } from "@/components/figures/MacroDot";
import { KindLine, KindWord } from "@/components/items/KindMark";
import { listRow, rowEdgeEnd, rowMain } from "@/components/ui/styles";
import { formatGrams, formatKcal } from "@/lib/foodFormat";
import { entryKind } from "@/lib/itemKind";
import type { Entry } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useEffect, useRef, type ReactElement } from "react";
import { entryMetaLineClass, useEntryMeta } from "./entryMeta";
import { StateMark, type MarkKind } from "./StateMark";

// ---------------------------------------------------------------------------
// EntryRow: one entry, in the order it was added. An `<li>` holding two
// siblings: the 44 px state mark (eaten from the circle, planned again from
// the check) and the row's main button, which opens the entry sheet, so no
// button sits inside another. The main button shows the name, one meta line
// (the amount, or "Estimate", with a meal's source, after the entry's kind
// mark, components/items/KindMark.tsx) and the entry's kcal
// over its protein. A changed batch's batch mark drops to a second meta line
// when the row is too narrow for it. Nothing in a row but the state mark
// depends on its state, so marking it changes no height.
//
// The row takes the one row form (styles.ts, Rows): a press on the main
// button washes the whole row, the mark's column included, and a press on the
// mark washes only the mark's circle.
// ---------------------------------------------------------------------------

export interface EntryRowProps {
  entry: Entry;
  /** The day is after today: its planned entries cannot be marked. */
  future: boolean;
  busy: boolean;
  held: boolean;
  /** Changes when an Undo from the keyboard asks for this row's focus. */
  focusKey?: number;
  /** The row took the focus `focusKey` asked for, so the request is not used again. */
  onFocusTaken?: (focusKey: number) => void;
  /** Marks the entry eaten. Answers whether it was marked. */
  onMark: (entry: Entry) => Promise<boolean>;
  /** Marks the entry planned again. Answers whether it was marked. */
  onUnmark: (entry: Entry) => Promise<boolean>;
  onOpen: (entry: Entry, opener: HTMLElement) => void;
}

export function EntryRow({
  entry,
  future,
  busy,
  held,
  focusKey,
  onFocusTaken,
  onMark,
  onUnmark,
  onOpen,
}: EntryRowProps): ReactElement {
  const t = useTranslations("day.row");
  const meta = useEntryMeta();
  const mainRef = useRef<HTMLButtonElement>(null);
  // An Undo pressed from the keyboard: focus lands here once the row shows it,
  // once. The request is then spent, so this row mounting again later (the
  // day shown again) leaves focus where it is.
  const taken = useRef(onFocusTaken);
  taken.current = onFocusTaken;
  useEffect(() => {
    if (focusKey === undefined) return;
    mainRef.current?.focus();
    taken.current?.(focusKey);
  }, [focusKey]);

  const amount = meta(entry);
  const itemKind = entryKind(entry);
  const kind: MarkKind = entry.status === "eaten" ? "eaten" : future ? "future" : "planned";
  const approx = entry.isEstimate ? (
    <>
      <span aria-hidden="true">{t("approx")}</span>
      <span className="sr-only">{t("estimated")} </span>
    </>
  ) : null;
  return (
    <li data-entry-id={entry.id} className={`${listRow} items-center border-b border-rule`}>
      <StateMark
        kind={kind}
        name={entry.name}
        busy={busy}
        held={held}
        onPress={() => void (kind === "eaten" ? onUnmark(entry) : onMark(entry))}
      />
      <button
        ref={mainRef}
        type="button"
        data-row-action="open"
        data-row-main=""
        aria-haspopup="dialog"
        onClick={(e) => onOpen(entry, e.currentTarget)}
        className={`${rowMain} ${rowEdgeEnd} flex min-h-16 min-w-0 flex-1 items-center gap-3 py-2.5 text-left`}
      >
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-base break-words text-ink">{entry.name}</span>
          <KindWord kind={itemKind} />
          <KindLine kind={itemKind} className="text-sm text-ink-muted" textClassName={entryMetaLineClass(amount)}>
            {amount.text}
          </KindLine>
        </span>
        <span className="mr-1 shrink-0 space-y-0.5 text-right font-mono text-sm text-ink tabular-nums">
          <span className="flex items-center justify-end gap-1.5">
            <MacroDot macro="energy" />
            <span>
              {approx}
              {t("kcal", { value: formatKcal(entry.figures.energyKcal) })}
            </span>
          </span>
          <span className="flex items-center justify-end gap-1.5">
            <MacroDot macro="protein" />
            <span>
              {approx}
              <span aria-hidden="true">{t("protein", { value: formatGrams(entry.figures.proteinG) })}</span>
              <span className="sr-only">{t("proteinSpoken", { value: formatGrams(entry.figures.proteinG) })}</span>
            </span>
          </span>
        </span>
      </button>
    </li>
  );
}
