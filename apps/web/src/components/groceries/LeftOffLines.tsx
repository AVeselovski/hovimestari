"use client";

import { Icon } from "@/components/Icon";
import { btnText, listRow, rowEdges, rowEdgeStart, rowList, rowMain, rowTrailSlotEdge } from "@/components/ui/styles";
import type { GroceryLine } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// LeftOffLines: the lines the person leaves off this and later lists, at the
// list's end, closed at first. Its summary is a row of the same list, so the
// rules run to the page's edges. Each line is a static row with Put back at
// its end. Opening and closing it moves nothing above it. It shows only
// while this list has such a line.
// ---------------------------------------------------------------------------

export function LeftOffLines({
  lines,
  busyKey,
  onPutBack,
}: {
  lines: readonly GroceryLine[];
  /** The line whose Put back is on its way, or null. */
  busyKey: string | null;
  /** Gets the pressed button, for focus to move on from once the line goes. */
  onPutBack: (line: GroceryLine, button: HTMLElement) => void;
}): ReactElement {
  const t = useTranslations("groceries.leftOff");
  return (
    <details data-left-off="" className={`group border-t border-rule ${rowList}`}>
      <summary
        data-row-main=""
        className={`${listRow} ${rowMain} ${rowEdges} min-h-14 cursor-pointer list-none items-center justify-between text-base font-semibold text-ink [&::-webkit-details-marker]:hidden`}
      >
        {t("summary", { count: lines.length })}
        <Icon name="chevronDown" className="size-5 text-ink-muted transition-transform group-open:rotate-180" />
      </summary>
      <ul className="border-t border-rule">
        {lines.map((line) => (
          <li
            key={line.key}
            data-left-off-line={line.key}
            className={`${listRow} min-h-14 items-center border-b border-rule`}
          >
            <span className={`${rowEdgeStart} min-w-0 flex-1 py-2 text-base break-words text-ink`}>{line.name}</span>
            <span className={`${rowTrailSlotEdge} flex items-center pl-2`}>
              <button
                type="button"
                aria-label={t("putBackName", { name: line.name })}
                aria-busy={busyKey === line.key || undefined}
                onClick={(e) => onPutBack(line, e.currentTarget)}
                className={`${btnText} whitespace-nowrap`}
              >
                {t("putBack")}
              </button>
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}
