"use client";

import { portionName } from "@/components/entries/portionLabel";
import { Icon } from "@/components/Icon";
import {
  backButton,
  btnSecondary,
  btnTextDanger,
  errorTextClass,
  listRow,
  noticeClass,
  rowEdges,
  rowList,
  rowMain,
  sectionTitle,
} from "@/components/ui/styles";
import { foodNameLangs, useFoodNameLanguage } from "@/hooks/useFoodNameLanguage";
import { formatGrams } from "@/lib/foodFormat";
import type { FoodDetail as FoodDetailData, FoodSummary, Portion } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement, Ref } from "react";
import { CopyToOwnButton } from "./CopyToOwnButton";
import { FavouriteButton } from "./FavouriteButton";
import { FoodSourceLine } from "./FoodSourceLine";
import { Per100gFigures } from "./Per100gFigures";
import type { CopyToOwn } from "./useFoodFinder";

// ---------------------------------------------------------------------------
// The log sheet's food view, under its log block. The header holds Back, the
// food's name on one line, and the favourite star. The meal view's header is
// the same row, with the meal's star. The body scrolls under it
// and holds the food's name, the other language's name, where the figures
// come from, then for a Fineli or Open Food Facts food, which nobody edits,
// Copy as my food (`CopyToOwnButton`), so it is in view as the food opens.
// Then the figures per 100 g, the portions, and for the user's own food Edit
// and Delete. The name scrolls with the body, so a long one never squeezes
// the body under a fixed header.
// Edit shows once the detail has loaded, since the form opens on what was
// saved. Until the detail has loaded it shows the row it was opened from, so
// the name and figures are there at once.
//
// The screen shows the API's figures and computes none.
// ---------------------------------------------------------------------------

export interface FoodDetailHeaderProps {
  /** The food's, the meal's or the recipe's name, on one line between Back and the star. */
  name: string;
  /** The item's star. A view with no star (the archived meals) leaves both out, and the star's room stays. */
  favourite?: boolean;
  onToggleFavourite?: () => void;
  /** Writes wait: the star dims and a press does nothing. */
  favouriteHeld?: boolean;
  onBack: () => void;
  backRef?: Ref<HTMLButtonElement>;
  /** The name's language, for its hyphenation and its voice. */
  lang?: string;
  /**
   * A view with no star whose body does not show the name: the name takes
   * the star's room and two lines, smaller, inside the row's same 44 px.
   */
  wide?: boolean;
}

/**
 * A view's header row: Back, the name cut to one line (the body shows it in
 * full), and the favourite star. Always one 44 px row, so moving between
 * views moves nothing under it.
 */
export function FoodDetailHeader({
  name,
  favourite,
  onToggleFavourite,
  favouriteHeld = false,
  onBack,
  backRef,
  lang,
  wide = false,
}: FoodDetailHeaderProps): ReactElement {
  const t = useTranslations("foods.detail");
  return (
    <div className="pb-1">
      <div className="-mx-2 flex items-center gap-1">
        <button ref={backRef} type="button" onClick={onBack} className={backButton}>
          <Icon name="chevronLeft" className="size-5" strokeWidth={2} />
          {t("back")}
        </button>
        <p
          lang={lang}
          aria-hidden="true"
          data-view-name=""
          className={
            wide
              ? "mr-2 line-clamp-2 min-w-0 flex-1 text-sm leading-5 break-words text-ink-muted"
              : "min-w-0 flex-1 truncate text-base text-ink-muted"
          }
        >
          {name}
        </p>
        {favourite !== undefined && onToggleFavourite ? (
          <FavouriteButton on={favourite} onToggle={onToggleFavourite} held={favouriteHeld} />
        ) : (
          !wide && <span aria-hidden="true" className="size-11 shrink-0" />
        )}
      </div>
    </div>
  );
}

/** The attribute Add a portion carries, so focus can find it after a portion is deleted. */
export const ADD_PORTION_ATTRIBUTE = "data-add-portion";

/** A portion's label: Fineli's measure from the catalog, or the user's own name. */
export function usePortionLabel(): (portion: Portion) => string {
  const t = useTranslations("foods.portionUnits");
  return (portion) => portionName(portion, t) ?? "";
}

export interface FoodDetailBodyProps {
  /** The row it was opened from, until the detail loads. */
  summary: FoodSummary;
  detail: FoodDetailData | undefined;
  /** The detail could not be read, for a reason other than the food being gone. */
  unavailable: boolean;
  /** Why the last favourite mark failed. Left out where the view says it on its status line. */
  favouriteError?: string | null;
  onLeave: () => void;
  onAddPortion: (opener: HTMLElement) => void;
  onEditPortion: (portion: Portion, opener: HTMLElement) => void;
  /** Opens the edit form on the loaded detail. Edit food shows only once the detail is there. */
  onEdit: (detail: FoodDetailData, opener: HTMLElement) => void;
  onDelete: (opener: HTMLElement) => void;
  /** Copy as my food, for a Fineli or Open Food Facts food: the finder's. */
  copy: CopyToOwn;
}

export function FoodDetailBody({
  summary,
  detail,
  unavailable,
  favouriteError = null,
  onLeave,
  onAddPortion,
  onEditPortion,
  onEdit,
  onDelete,
  copy,
}: FoodDetailBodyProps): ReactElement {
  const t = useTranslations("foods.detail");
  const portionLabel = usePortionLabel();
  const food = detail ?? summary;
  const lang = foodNameLangs(food, useFoodNameLanguage());
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        {/* Always in the page, so a screen reader announces a failure as it arrives. */}
        <p role="alert" className={`${errorTextClass} empty:hidden`}>
          {favouriteError}
        </p>
        <h2
          lang={lang.name}
          className="font-display text-2xl font-medium break-words hyphens-auto text-balance text-ink"
        >
          {food.name}
        </h2>
        {food.otherName !== null && (
          <p lang={lang.other} className="text-base break-words hyphens-auto text-ink-muted">
            {food.otherName}
          </p>
        )}
        <FoodSourceLine source={food.source} barcode={detail?.barcode} onLeave={onLeave} />
      </div>
      {food.retired && <p className={noticeClass}>{t("retired")}</p>}
      <CopyToOwnButton source={food.source} detail={detail} unavailable={unavailable} copy={copy} />
      <section aria-labelledby="food-per-100g">
        <h3 id="food-per-100g" className={`${sectionTitle} mb-2`}>
          {t("per100g")}
        </h3>
        <Per100gFigures figures={food.per100g} />
      </section>
      <section aria-labelledby="food-portions">
        <h3 id="food-portions" className={`${sectionTitle} mb-2`}>
          {t("portions")}
        </h3>
        {detail === undefined ? (
          unavailable && <p className="text-base text-ink-muted">{t("portionsUnavailable")}</p>
        ) : (
          <>
            {detail.portions.length === 0 ? (
              <p className="py-2 text-base text-ink-muted">{t("noPortions")}</p>
            ) : (
              <ul className={`${rowList} divide-y divide-rule border-y border-rule`}>
                {detail.portions.map((portion) => (
                  <PortionRow
                    key={portion.id}
                    label={portionLabel(portion)}
                    grams={t("grams", { value: formatGrams(portion.grams) })}
                    editLabel={portion.isOwn ? t("editPortion", { portion: portionLabel(portion) }) : null}
                    onEdit={(opener) => onEditPortion(portion, opener)}
                  />
                ))}
              </ul>
            )}
            <button
              type="button"
              {...{ [ADD_PORTION_ATTRIBUTE]: "" }}
              onClick={(e) => onAddPortion(e.currentTarget)}
              className={`${btnSecondary} mt-3 w-full`}
            >
              <Icon name="plus" className="size-5" />
              {t("addPortion")}
            </button>
          </>
        )}
      </section>
      {food.isOwn && (
        <div className="flex flex-col items-start gap-2 border-t border-rule pt-4">
          {detail !== undefined && (
            <button type="button" onClick={(e) => onEdit(detail, e.currentTarget)} className={`${btnSecondary} w-full`}>
              <Icon name="pencil" className="size-5" />
              {t("edit")}
            </button>
          )}
          <button type="button" onClick={(e) => onDelete(e.currentTarget)} className={btnTextDanger}>
            {t("delete")}
          </button>
        </div>
      )}
    </div>
  );
}

/**
 * A portion's row: its label and weight. The user's own portion is a button
 * that opens it for editing. Any other is a static row, which pads its
 * content by the row's edges and takes no wash.
 */
function PortionRow({
  label,
  grams,
  editLabel,
  onEdit,
}: {
  label: string;
  grams: string;
  editLabel: string | null;
  onEdit: (opener: HTMLElement) => void;
}): ReactElement {
  const content = (
    <>
      <span className="min-w-0 flex-1 text-left text-base break-words text-ink">{label}</span>
      <span className="font-mono text-base text-ink tabular-nums">{grams}</span>
    </>
  );
  if (editLabel === null)
    return <li className={`${listRow} ${rowEdges} min-h-12 items-center gap-3 py-2`}>{content}</li>;
  return (
    <li className={listRow}>
      <button
        type="button"
        aria-label={editLabel}
        data-row-main=""
        onClick={(e) => onEdit(e.currentTarget)}
        className={`${rowMain} ${rowEdges} flex min-h-12 w-full items-center gap-3 py-2`}
      >
        {content}
        <Icon name="pencil" className="size-5 shrink-0 text-ink-muted" />
      </button>
    </li>
  );
}
