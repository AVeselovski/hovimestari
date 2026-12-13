"use client";

import { Icon } from "@/components/Icon";
import {
  cornerBadge,
  iconButtonBesideField,
  iconButtonInRow,
  iconButtonOff,
  iconButtonOn,
} from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// FilterButton: Filter, the icon button after the search field on the
// Library's Recipes and Meals segments. A square as tall as the field. It
// opens the segment's filter sheet. Plain while the list is by name with no
// bound. While a bound or another order is in force it is in the accent,
// with the count of them on its corner. The count hangs outside the button's
// flow, so the button is one box with and without it. Its name is "Filter",
// or "Filter, 2 on". In a row of text actions, such as the Day tab's
// library list heading, it is the same button at 44px (`inRow`).
// ---------------------------------------------------------------------------

export interface FilterButtonProps {
  /** How many bounds and orders other than by name are in force. */
  inForce: number;
  /** Opens the filter sheet, with this button as its opener. */
  onOpen: (opener: HTMLElement) => void;
  /** In a row of text actions rather than beside a field: 44px, not 48px. */
  inRow?: boolean;
}

export function FilterButton({ inForce, onOpen, inRow = false }: FilterButtonProps): ReactElement {
  const t = useTranslations("recipes.list");
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={inForce > 0 ? t("filterSaid", { count: inForce }) : t("filter")}
      title={t("filter")}
      data-list-filter=""
      onClick={(e) => onOpen(e.currentTarget)}
      className={`${inRow ? iconButtonInRow : iconButtonBesideField} ${inForce > 0 ? iconButtonOn : iconButtonOff}`}
    >
      <Icon name="filter" className="size-6" />
      {inForce > 0 && (
        <span aria-hidden="true" data-list-filter-count="" className={cornerBadge}>
          {inForce}
        </span>
      )}
    </button>
  );
}
