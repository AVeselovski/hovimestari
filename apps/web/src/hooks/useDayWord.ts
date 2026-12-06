"use client";

import { dayLabel, formatDayShort } from "@/lib/localDate";
import { useTranslations } from "next-intl";
import { useCallback } from "react";

/** The three days that read as a word. */
export type DayWord = "today" | "yesterday" | "tomorrow";

/**
 * How a date reads against `today`: its word from `words` for today,
 * yesterday and tomorrow, otherwise `other` of its short date in the device's format
 * ("Wed 2 Dec"). While today is not known, every date takes `other`. Each
 * caller brings its own words: the date bar's "Today", a toast's "today",
 * the log sheet's "Logging to today".
 */
export function dayWordOf(
  date: string,
  today: string | null,
  words: Readonly<Record<DayWord, string>>,
  other: (shortDate: string) => string = (shortDate) => shortDate,
): string {
  const word = today === null ? null : dayLabel(date, today);
  return word === null ? other(formatDayShort(date, undefined, today ?? undefined)) : words[word];
}

/**
 * How a date reads as a day's name against `today`: "Today", "Yesterday",
 * "Tomorrow", or a short date ("Wed 2 Dec"). The date bar and the fill
 * sheet's days use it.
 */
export function useDayWord(today: string | null): (date: string) => string {
  const t = useTranslations("day.dateBar");
  return useCallback(
    (date: string): string =>
      dayWordOf(date, today, { today: t("today"), yesterday: t("yesterday"), tomorrow: t("tomorrow") }),
    [t, today],
  );
}
