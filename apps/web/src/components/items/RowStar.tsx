"use client";

import { Icon } from "@/components/Icon";
import { rowControlProps, rowControlShape, rowControlWash } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// RowStar: a row's favourite star as a control of its own, so a favourite is
// marked or cleared from a list without opening the item. It is the row's
// second control, a button beside the row's main control inside the `<li>`,
// never inside it.
//
// It lies over the slot the main control already keeps for its static star,
// so no text in the row changes width with it there. The main control keeps
// that slot, empty. The row says where the slot is (`place`): the button's
// box runs from 22px before the glyph's centre to the row's end edge, so the
// 44px shape inside it (`rowControlShape`) is centred on the glyph's place,
// and the gutter past the row's content presses the star too.
//
// Off, an outline star in muted ink. On, a filled star in the accent, as
// every favourite star draws a choice the person made. Its name says what it
// is for and whose it is, "Favourite, Shakshuka", and `aria-pressed` says
// whether it is on, so the name stays the same as it turns. A press washes
// its own shape only (`rowControlWash`), never the row.
//
// While writes wait (`held`, the app asking the server for today) it dims,
// says so with `aria-disabled`, and a press sends nothing. It keeps focus.
// ---------------------------------------------------------------------------

/**
 * Where the star lies in a row whose star slot is 24px wide, centred on the
 * row's height: the glyph's centre 12px before the row's content edge.
 */
export const STAR_PLACE_CENTRED_24 = "inset-y-0 my-auto w-[calc(var(--row-bleed-r)+--spacing(8.5))]";

export interface RowStarProps {
  /** The item is a favourite. */
  on: boolean;
  /** The item's name, for the star's name. */
  name: string;
  /** Writes wait: the star dims and a press does nothing. */
  held?: boolean;
  /** Turns the favourite to `!on`. */
  onToggle: () => void;
  /** The button's place in the row: its vertical place and its width, from the row's star slot. */
  place: string;
}

export function RowStar({ on, name, held = false, onToggle, place }: RowStarProps): ReactElement {
  const t = useTranslations("rowStar");
  return (
    <button
      type="button"
      data-row-star=""
      aria-pressed={on}
      aria-label={t("name", { name })}
      aria-disabled={held || undefined}
      onClick={() => {
        if (!held) onToggle();
      }}
      {...rowControlProps(
        `absolute right-0 flex h-11 items-center justify-start aria-disabled:cursor-not-allowed aria-disabled:opacity-60 ${on ? "text-accent" : "text-ink-muted"} ${place}`,
      )}
    >
      <span data-star-shape="" className={`${rowControlShape} ${rowControlWash} rounded-pill`}>
        <Icon name="star" filled={on} className="size-5" />
      </span>
    </button>
  );
}
