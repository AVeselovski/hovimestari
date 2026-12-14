"use client";

import { Icon } from "@/components/Icon";
import { RowActionButton } from "@/components/ui/RowActionButton";
import { cornerBadge, iconButtonBesideField, iconButtonOff, iconButtonOn } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { MouseEvent, ReactElement } from "react";

// ---------------------------------------------------------------------------
// FilterButton: Filter, the icon button after the search field on the
// Library's Recipes and Meals segments. A square as tall as the field. It
// opens the segment's filter sheet. Plain while the list is by name with no
// bound. While a bound or another order is in force it is in the accent,
// with the count of them on its corner. The count hangs outside the button's
// flow, so the button is one box with and without it. Its name is "Filter",
// or "Filter, 2 on". In a row of text actions, such as the Day tab's
// library list heading, it shows its word beside a smaller icon, in the same
// outline and colours (`withWord`, a `RowActionButton`). Its name
// there is the same, so the count is still said.
// ---------------------------------------------------------------------------

export interface FilterButtonProps {
  /** How many bounds and orders other than by name are in force. */
  inForce: number;
  /** Opens the filter sheet, with this button as its opener. */
  onOpen: (opener: HTMLElement) => void;
  /** In a row of text actions rather than beside a field: the icon and the word "Filter", 44px tall. */
  withWord?: boolean;
}

export function FilterButton({ inForce, onOpen, withWord = false }: FilterButtonProps): ReactElement {
  const t = useTranslations("recipes.list");
  const name = inForce > 0 ? t("filterSaid", { count: inForce }) : t("filter");
  const count = inForce > 0 && (
    <span aria-hidden="true" data-list-filter-count="" className={cornerBadge}>
      {inForce}
    </span>
  );
  // What both forms share: the sheet it opens, its name and its opener.
  const opens = {
    "aria-haspopup": "dialog",
    "aria-label": name,
    "data-list-filter": "",
    onClick: (e: MouseEvent<HTMLButtonElement>) => onOpen(e.currentTarget),
  } as const;
  if (withWord) {
    return (
      <RowActionButton icon="filter" on={inForce > 0} {...opens}>
        {t("filter")}
        {count}
      </RowActionButton>
    );
  }
  return (
    <button
      type="button"
      title={t("filter")}
      {...opens}
      className={`${iconButtonBesideField} ${inForce > 0 ? iconButtonOn : iconButtonOff}`}
    >
      <Icon name="filter" className="size-6" />
      {count}
    </button>
  );
}
