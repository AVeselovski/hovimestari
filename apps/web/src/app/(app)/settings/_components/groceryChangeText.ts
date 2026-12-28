import { formatWeekRange } from "@/lib/localDate";
import type { AssistantChange, GroceryChangeSummary, GroceryLineFieldChange } from "@hovimestari/types";
import type { useTranslations } from "next-intl";
import type { ChangeLine, ChangeText, ChangeWords } from "./changeText";

// ---------------------------------------------------------------------------
// A change to the grocery list as the Activity sheet reads it: its headline,
// then the lines under it. The days read as the device writes a short range,
// "7 to 13 Dec", with the year only when it is not the year of the change.
// Line names and amount words are data, each in its own slot. An aisle reads
// by its name on the list, under its label, as on a changed line.
// ---------------------------------------------------------------------------

type T = ReturnType<typeof useTranslations<"settings.connectedAi.activitySheet">>;
type Days = { from: string; to: string };

/** Which part of the summary each grocery action records. */
const CHANGE_OF = {
  "grocery_list.days_set": "days",
  "grocery_list.cleared": "cleared",
  "grocery_list.batches_set": "batches",
  "grocery_list.ticks_set": "ticks",
  "grocery_list.item_added": "item",
  "grocery_list.line_changed": "line",
  "grocery_list.lines_removed": "removed",
} as const satisfies Partial<Record<AssistantChange["action"], GroceryChangeSummary["change"]>>;

export type GroceryAction = keyof typeof CHANGE_OF;

const line = (parts: string[], label: string | null = null): ChangeLine => ({ label, parts });
const names = (parts: string[]): ChangeLine[] => (parts.length === 0 ? [] : [{ label: null, parts, names: true }]);

/**
 * One part of a line, from what to what, under its field's name. Leaving off
 * and putting back read as what they did. A field only a newer server knows
 * reads as none.
 */
function fieldLines(change: GroceryLineFieldChange, item: boolean, words: ChangeWords): ChangeLine[] {
  const t: T = words.t;
  const { aisles } = words;
  const fromTo = (from: string, to: string) => t("part.fromTo", { from, to });
  switch (change.field) {
    case "name":
      return [line([fromTo(change.from, change.to)], t("field.name"))];
    case "amount": {
      const none = item ? t("part.none") : t("part.planAmount");
      return [line([fromTo(change.from ?? none, change.to ?? none)], t("field.amount"))];
    }
    case "aisle":
      return [line([fromTo(aisles(change.from), aisles(change.to))], t("field.aisle"))];
    case "leftOff":
      return [line([change.to ? t("part.leftOff") : t("part.putBack")])];
    default:
      // Every field has its case above: a new one is a type error here.
      change satisfies never;
      return [];
  }
}

/**
 * What one grocery list change reads as, or null when its summary is not of
 * the kind its action records.
 */
export function groceryChangeText(
  action: GroceryAction,
  s: GroceryChangeSummary,
  at: string,
  words: ChangeWords,
): ChangeText | null {
  const t: T = words.t;
  const { aisles } = words;
  const days = ({ from, to }: Days) => formatWeekRange(from, to, at.slice(0, 10), t("part.daysTo"));
  if (s.change !== CHANGE_OF[action]) return null;
  switch (s.change) {
    case "days": {
      if (s.started) {
        return {
          headline: t("headline.groceryStarted", { days: days(s.days) }),
          lines: s.before ? [line([t("part.groceryInPlaceOf", { days: days(s.before) })])] : [],
        };
      }
      return {
        headline: t("headline.groceryDaysSet", { days: days(s.days) }),
        lines: s.before ? [line([t("part.groceryDaysWere", { days: days(s.before) })])] : [],
      };
    }
    case "cleared":
      return { headline: t("headline.groceryCleared"), lines: [line([t("part.forDay", { date: days(s.days) })])] };
    case "batches":
      return {
        headline: t("headline.groceryBatches", { count: s.to, name: s.recipeName }),
        lines: s.from === s.to ? [] : [line([t("part.groceryBatchesWere", { count: s.from })])],
      };
    case "ticks": {
      const count = s.lines.length;
      return {
        headline: s.ticked ? t("headline.groceryTicked", { count }) : t("headline.groceryUnticked", { count }),
        lines: names(s.lines),
      };
    }
    case "item":
      return {
        headline: t("headline.groceryItemAdded", { name: s.name }),
        lines: [
          ...(s.amount === null ? [] : [line([s.amount], t("field.amount"))]),
          line([aisles(s.aisle)], t("field.aisle")),
        ],
      };
    case "line":
      return {
        headline: t("headline.groceryLineChanged", { name: s.name }),
        lines: s.changes.flatMap((c) => fieldLines(c, s.item, words)),
      };
    case "removed":
      return { headline: t("headline.groceryLinesRemoved", { count: s.lines.length }), lines: names(s.lines) };
  }
}
