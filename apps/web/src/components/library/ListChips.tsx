"use client";

import { chip, chipOff, chipOn, pageChipRow } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// ListChips: the Library's one chip row, under the search row on every
// segment. Favourites first, then the segment's own chips: the tags the
// recipes use, or the sources the meals name, or none on Foods
// (librarySegments.ts). Each chip is a toggle, pressed in the accent. For a
// screen reader the row is a group named "Show only".
//
// The page draws it from the first frame, Favourites at least, so every
// segment's list starts at the same place and nothing moves under it when
// the tags or sources load. The row has the page's whole width: on a phone
// it keeps one line that scrolls sideways to both edges of the screen, so a
// chip joining it moves nothing below. From `md` the chips wrap.
// ---------------------------------------------------------------------------

export interface ListChipsProps {
  favourites: boolean;
  onFavourites: () => void;
  /** The segment's own chips, after Favourites, in their order. */
  options: readonly string[];
  /** Whether a chip of `options` is pressed. */
  isOn: (option: string) => boolean;
  onToggle: (option: string) => void;
}

export function ListChips({ favourites, onFavourites, options, isOn, onToggle }: ListChipsProps): ReactElement {
  const t = useTranslations("recipes.list");
  return (
    <div role="group" aria-label={t("chips")} data-list-chips="" className={`${pageChipRow} mb-4`}>
      <button
        type="button"
        aria-pressed={favourites}
        onClick={onFavourites}
        className={`${chip} ${favourites ? chipOn : chipOff}`}
      >
        {t("favourites")}
      </button>
      {options.map((option) => {
        const on = isOn(option);
        return (
          <button
            key={option}
            type="button"
            aria-pressed={on}
            onClick={() => onToggle(option)}
            // A long tag or source is cut short on the chip: the full name shows on hover.
            title={option}
            className={`${chip} ${on ? chipOn : chipOff}`}
          >
            {option}
          </button>
        );
      })}
    </div>
  );
}
