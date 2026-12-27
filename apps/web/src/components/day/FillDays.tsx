"use client";

import { Checkbox } from "@/components/ui/Checkbox";
import { btnSecondary, listRow, rowEdges, rowList } from "@/components/ui/styles";
import { useDayWord } from "@/hooks/useDayWord";
import type { DaySummary } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useId, type ReactElement, type ReactNode } from "react";
import { Distances } from "./Distances";
import { readingDistances } from "./distanceCopy";

// ---------------------------------------------------------------------------
// FillDays: the fill sheet's first view. One row per day, the shown day and
// the six after it, each with the shared checkbox. A row names the day
// ("Today", "Tomorrow", or "Wed 2 Dec" in the device's format) and its
// Planned distances in the summary's own words. A distance is kept whole, so
// a line wraps between the two, and a screen reader hears the spoken form.
//
// A day that cannot be filled has its box disabled, with one muted phrase in
// place of the distances: "Untracked", "No targets", or "Planned: at the floor
// and range".
//
// While the days load, seven empty rows keep their room. A read that fails
// says so in place of the rows, with Try again.
// ---------------------------------------------------------------------------

/** How many days the view lists: the shown day and the six after it. */
export const FILL_DAY_COUNT = 7;

/** Whether a fill can apply to the day: today or later, with targets, not untracked and not yet at the floor and range. */
export function fillable(day: DaySummary): boolean {
  return day.targets !== null && day.gap !== null && !day.gap.closed;
}

export type FillDaysRead =
  | { status: "loading" }
  | { status: "failed"; offline: boolean; retry: () => void }
  | { status: "ready"; days: readonly DaySummary[] };

export interface FillDaysProps {
  read: FillDaysRead;
  today: string | null;
  ticked: ReadonlySet<string>;
  onTick: (date: string, on: boolean) => void;
  /** Nothing is ticked and Propose was pressed: every box reads as refused. */
  noneChosen: boolean;
  /** The id of a day's box, so the sheet can put focus on one. */
  boxId: (date: string) => string;
}

export function FillDays({ read, today, ticked, onTick, noneChosen, boxId }: FillDaysProps): ReactElement {
  const t = useTranslations("day.fill");
  const tSummary = useTranslations("day.summary");
  const tReading = useTranslations("day.reading");
  const dayWord = useDayWord(today);
  const id = useId();

  if (read.status === "failed") {
    return (
      <div data-fill-days-failed="" className="flex flex-wrap items-center gap-3 py-2">
        <p role="status" className="text-base text-ink">
          {read.offline ? t("daysOffline") : t("daysFailed")}
        </p>
        <button type="button" onClick={read.retry} className={btnSecondary}>
          {t("retry")}
        </button>
      </div>
    );
  }

  return (
    <fieldset data-fill-day-list="" className={`${rowList} min-w-0`} aria-busy={read.status === "loading" || undefined}>
      <legend className="sr-only">{t("days")}</legend>
      <ul className="border-t border-rule">
        {read.status === "loading"
          ? Array.from({ length: FILL_DAY_COUNT }, (_, i) => (
              // A row's room: the day's name over its line.
              <li key={i} aria-hidden="true" className="border-b border-rule">
                <div className="h-16" />
              </li>
            ))
          : read.days.map((day) => {
              const can = fillable(day);
              const rowId = `${id}-${day.date}`;
              const distances = readingDistances(tSummary, day.withPlan);
              const detail: ReactNode = day.untracked ? (
                tReading("untracked")
              ) : day.targets === null ? (
                t("noTargets")
              ) : !can ? (
                t("atFloorAndRange")
              ) : distances === null ? (
                ""
              ) : (
                <>
                  {t("planned")} <Distances distances={distances} />
                </>
              );
              return (
                <li key={day.date} data-fill-day={day.date} className={`${listRow} border-b border-rule`}>
                  <Checkbox
                    id={boxId(day.date)}
                    checked={can && ticked.has(day.date)}
                    disabled={!can}
                    onChange={(on) => onTick(day.date, on)}
                    aria-labelledby={`${rowId}-name`}
                    aria-describedby={`${rowId}-detail`}
                    aria-invalid={(can && noneChosen) || undefined}
                    rowMain
                    className={`${rowEdges} flex min-h-16 flex-1 items-center gap-3 py-2`}
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        id={`${rowId}-name`}
                        className={`block text-base font-semibold ${can ? "text-ink" : "text-ink-muted"}`}
                      >
                        {dayWord(day.date)}
                      </span>
                      <span id={`${rowId}-detail`} className="block text-sm text-ink-muted tabular-nums">
                        {detail}
                      </span>
                    </span>
                  </Checkbox>
                </li>
              );
            })}
      </ul>
    </fieldset>
  );
}
