"use client";

import type { ShownTick } from "@/components/groceries/useTick";
import { formatCount } from "@/lib/entryFormat";
import { formatGrams } from "@/lib/foodFormat";
import { formatDayShort } from "@/lib/localDate";
import type { GroceryAmount, GroceryLine, GroceryList } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useMemo } from "react";

// ---------------------------------------------------------------------------
// How a grocery line reads. The server answers each amount in integer steps
// (tenths of a gram, hundredths of anything else), whole units already
// rounded up. The screen only picks a unit to read them in and rounds for
// display: it adds nothing.
//
// - Grams read in g below 1 kg, else in kg. Millilitres read in ml below
//   1 dl, in dl below 1 l, else in l.
// - A line lists its amounts side by side, joined with "+". A food line that
//   lists anything but grams adds its grams in all.
// - The person's own amount leads, with the plan's amounts after it.
// - A lapsed tick leads with what is still to buy.
//
// Numbers follow the device's language with no grouping, as every figure in
// the app does (lib/foodFormat.ts).
// ---------------------------------------------------------------------------

type Words = ReturnType<typeof useTranslations<"groceries">>;
type PortionWords = ReturnType<typeof useTranslations<"foods.portionUnits">>;

/** The catalog's words the formats read: the grocery copy and Fineli's portion names. */
export interface GroceryWords {
  t: Words;
  portions: PortionWords;
}

/** A weight in grams, in g below 1 kg, else in kg to two decimals. */
function gramsText(grams: number, { t }: GroceryWords): string {
  if (grams >= 1000) return t("units.kg", { n: formatCount(grams / 1000) });
  return t("units.g", { n: formatGrams(grams) });
}

/** A volume in millilitres: ml below 1 dl, dl below 1 l, else l. */
function mlText(ml: number, { t }: GroceryWords): string {
  if (ml >= 1000) return t("units.l", { n: formatCount(ml / 1000) });
  if (ml >= 100) return t("units.dl", { n: formatCount(ml / 100) });
  return t("units.ml", { n: formatCount(ml) });
}

/** One amount: "450 g", "7 cloves", "6 × Medium piece", "1 tbsp". */
function amountText(amount: GroceryAmount, words: GroceryWords): string {
  const { unit, steps } = amount;
  if (unit === "g") return gramsText(steps / 10, words);
  const value = steps / 100;
  if (unit === "ml") return mlText(value, words);
  const n = formatCount(value);
  if (typeof unit === "object") {
    const portion = "fineliUnit" in unit ? words.portions(unit.fineliUnit) : unit.ownPortion;
    return words.t("units.portion", { n, portion });
  }
  if (unit === "tbsp" || unit === "tsp") return words.t(`units.${unit}`, { n });
  return words.t(`units.${unit}`, { n, count: value });
}

/** Amounts side by side: "15 g + 1 tbsp". Empty for none. */
function amountsText(amounts: readonly GroceryAmount[], words: GroceryWords): string {
  return amounts
    .filter((a) => a.steps > 0)
    .map((a) => amountText(a, words))
    .reduce((all, next) => (all === "" ? next : words.t("line.plus", { amounts: all, amount: next })), "");
}

/** Whether a line's amounts list anything but grams, so its grams in all are worth reading. */
function listsOtherThanGrams(line: GroceryLine): boolean {
  return line.need.amounts.some((a) => a.steps > 0 && a.unit !== "g");
}

/**
 * A line's amount line, one line under its name, as the screen and the copy
 * text read it: "450 g", "15 g + 1 tbsp · 28.5 g in all", "1 bag · plan
 * 2.05 kg", "150 g more · 450 g in all". Empty when the line has no amount.
 * `spoken` gives the same with commas, for the row's accessible name.
 */
export function amountLine(line: GroceryLine, shown: ShownTick, words: GroceryWords, spoken = false): string {
  const { t } = words;
  const own = line.own.amount;
  if (line.kind === "item") return own ?? "";
  const plan = amountsText(line.need.amounts, words);
  const more = shown.more ? amountsText(shown.more.amounts, words) : "";
  if (more !== "") {
    if (own !== null) return t(spoken ? "line.moreOwnSpoken" : "line.moreOwn", { more, amounts: plan });
    return t(spoken ? "line.moreSpoken" : "line.more", { more, amounts: plan });
  }
  if (own !== null) return plan === "" ? own : t(spoken ? "line.ownSpoken" : "line.own", { own, amounts: plan });
  if (line.need.gramsTenths !== null && listsOtherThanGrams(line)) {
    const grams = gramsText(line.need.gramsTenths / 10, words);
    return t(spoken ? "line.allGramsSpoken" : "line.allGrams", { amounts: plan, grams });
  }
  return plan;
}

/** A row's accessible name: the name and its whole amount line, "Sipuli, 150 g more, 450 g in all". */
export function spokenLine(line: GroceryLine, shown: ShownTick, words: GroceryWords): string {
  const amount = amountLine(line, shown, words, true);
  return amount === "" ? line.name : words.t("line.spoken", { name: line.name, amount });
}

/** The list's days, short: "Mon 7 Dec" and "Sun 13 Dec", with the year only off today's. */
export function listDays(list: GroceryList): { from: string; to: string } | null {
  if (!list.list) return null;
  return {
    from: formatDayShort(list.list.from, undefined, list.today),
    to: formatDayShort(list.list.to, undefined, list.today),
  };
}

/**
 * The list as plain text for Copy as text: a heading naming the days, then
 * each aisle's lines not ticked, a blank line between aisles. A line reads
 * its name, then a colon and its amount line uncut, when it has one. A tick
 * this device has not sent yet counts as a tick. Answers the text and how
 * many lines it holds.
 */
export function groceryText(
  list: GroceryList,
  shownOf: (line: GroceryLine) => ShownTick,
  words: GroceryWords,
): { text: string; lines: number } {
  const { t } = words;
  const days = listDays(list);
  const blocks: string[] = [];
  let lines = 0;
  for (const { aisle, lines: aisleLines } of list.aisles) {
    const rows: string[] = [];
    for (const line of aisleLines) {
      const shown = shownOf(line);
      if (shown.ticked) continue;
      const amount = amountLine(line, shown, words);
      rows.push(amount === "" ? line.name : t("text.line", { name: line.name, amount }));
    }
    if (rows.length === 0) continue;
    lines += rows.length;
    blocks.push([t(`aisles.${aisle}`), ...rows].join("\n"));
  }
  const heading = days ? t("text.heading", days) : "";
  return { text: [heading, ...blocks].join("\n\n"), lines };
}

/** The catalog's words for the formats above. */
export function useGroceryWords(): GroceryWords {
  const t = useTranslations("groceries");
  const portions = useTranslations("foods.portionUnits");
  return useMemo(() => ({ t, portions }), [t, portions]);
}

/** What the plan asks of a line, without the person's own amount or what a lapsed tick asks more: "450 g". Empty for none. */
export function planAmountLine(line: GroceryLine, words: GroceryWords): string {
  return amountLine(
    { ...line, own: { name: null, amount: null } },
    { ticked: false, waiting: false, more: null },
    words,
  );
}
