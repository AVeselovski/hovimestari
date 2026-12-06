"use client";

import { BottomSheet } from "@/components/ui/BottomSheet";
import { useErrorCopy } from "@/hooks/useErrorCopy";
import { foodNameLangs, useFoodNameLanguage } from "@/hooks/useFoodNameLanguage";
import { usePressGuard } from "@/hooks/usePressGuard";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { getErrorCode } from "@/lib/errors";
import { summaryOf } from "@/lib/foodCache";
import { detailUnavailable, foodDetailQuery } from "@/lib/queryOptions";
import type { FoodSummary } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useRef, useState, type ReactElement } from "react";
import { ADD_PORTION_ATTRIBUTE, FoodDetailBody, FoodDetailHeader } from "./FoodDetail";
import type { PortionTarget } from "./FoodSheetStack";
import { OwnFoodSheet, type OwnFoodTarget } from "./OwnFoodSheet";
import { PortionSheet } from "./PortionSheet";
import { useFavourite } from "./useFavourite";
import type { OwnSheetHandlers } from "./useFoodFinder";
import { useOwnFoodDelete } from "./useOwnFoodDelete";

// ---------------------------------------------------------------------------
// FoodViewSheet: one food in a sheet over the Library, opened from a food
// row or a barcode answer. The log sheet's food view without its log block:
// the header holds Back, the name on one line and the star. The body holds
// the name, the other language's name, the source line, Copy as my food for
// a Fineli or Open Food Facts food, the figures per 100 g, the portions with
// Add a portion, and for an own food Edit food and Delete food
// (`FoodDetailBody`). It opens on the row's summary at once, and the detail
// fills it in. Back closes it, and focus goes back to what opened it.
//
// The body takes no press for half a second after the sheet opens, so the
// second tap of a double tap on a row presses nothing in it. Back and the
// star take a press at once.
//
// Its own sheets stack on it, in its `stacked` slot: the own-food form, to
// copy a food or edit one, the portion form and the delete confirmation.
// They are open only while the view is: every path that closes the view
// closes them in the same update, so none is left over a parent that is
// gone. The own-food form shares the finder's handlers (`ownSheetHandlers`),
// so a copy with the carried barcode ends the carry and puts the food in a
// held barcode answer, as one from the finder's own form does. A copy saved
// shows the new own food here, and the host's lists take it under the sheet.
//
// A food found gone, by its detail, a favourite mark or a stacked form's
// save, goes to the host (`handlers.onFoodGone`), which closes this sheet.
// A delete goes to the host too (`handlers.onDeleted`), and focus goes where
// `focusAfterDelete` names, read while the row is still on the page.
// ---------------------------------------------------------------------------

export interface FoodViewSheetProps {
  open: boolean;
  onClose: () => void;
  returnFocusTo: HTMLElement | null;
  /** The row's food, shown until its detail lands. */
  food: FoodSummary;
  /** The finder's handlers for an own-food sheet: the carried barcode, a save, a delete, a gone food. */
  handlers: OwnSheetHandlers;
  /** Where focus goes after the food is deleted from this view or its edit form. */
  focusAfterDelete: () => HTMLElement | null;
}

export function FoodViewSheet({
  open,
  onClose,
  returnFocusTo,
  food: opened,
  handlers,
  focusAfterDelete,
}: FoodViewSheetProps): ReactElement {
  const errors = useErrorCopy();
  const nameLanguage = useFoodNameLanguage();
  // The food on show: the row's, then the copy saved from it.
  const [summary, setSummary] = useState(opened);
  const detail = useQuery(foodDetailQuery(summary.id));
  const favourite = useFavourite(summary.id);
  const entry = usePressGuard(true);
  const backRef = useRef<HTMLButtonElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const ownSheet = useSheetTarget<OwnFoodTarget>();
  const portionSheet = useSheetTarget<PortionTarget>();
  const remove = useOwnFoodDelete<FoodSummary>({
    onDone: (deleted) => handlers.onDeleted(deleted.id),
    focusAfter: () => focusAfterDelete(),
  });

  /** The food is gone: the confirmation closes here, the forms with the view, all in the host's one update. */
  function foodGone(id: string): void {
    remove.closeIf(() => true);
    handlers.onFoodGone(id);
  }

  const gone = getErrorCode(detail.error) === "food_not_found";
  const favouriteGone = getErrorCode(favourite.error) === "food_not_found";
  useEffect(() => {
    if (open && (gone || favouriteGone)) foodGone(summary.id);
    // Runs when the food turns out to be gone, not on every render.
  }, [gone, favouriteGone]);

  const food = detail.data ?? summary;
  const shownFavourite = favourite.pending ?? food.isFavourite;

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      ariaLabel={food.name}
      header={
        <FoodDetailHeader
          name={food.name}
          lang={foodNameLangs(food, nameLanguage).name}
          favourite={shownFavourite}
          backRef={backRef}
          onBack={onClose}
          onToggleFavourite={() => favourite.toggle(food, !shownFavourite)}
        />
      }
      size="tall"
      returnFocusTo={returnFocusTo}
      panelClassName="md:max-w-lg"
      stacked={
        <>
          {ownSheet.shown && (
            <OwnFoodSheet
              key={`own-${ownSheet.shown.key}`}
              // Never open over a view that has closed.
              open={ownSheet.isOpen && open}
              returnFocusTo={ownSheet.shown.opener}
              onClose={ownSheet.close}
              {...ownSheet.shown.value}
              {...handlers}
              onFoodGone={foodGone}
              onSavedFood={(saved) => {
                handlers.onSavedFood(saved);
                // A copy: the view shows the new own food. An edit: its detail, which the save put in the cache.
                if (saved.id !== summary.id) setSummary(summaryOf(saved));
              }}
              focusAfterDelete={focusAfterDelete}
            />
          )}
          {portionSheet.shown && (
            <PortionSheet
              key={`portion-${portionSheet.shown.key}`}
              open={portionSheet.isOpen && open}
              returnFocusTo={portionSheet.shown.opener}
              onClose={portionSheet.close}
              foodId={portionSheet.shown.value.foodId}
              portion={portionSheet.shown.value.portion}
              onFoodGone={foodGone}
              focusAfterDelete={() =>
                contentRef.current?.querySelector<HTMLElement>(`[${ADD_PORTION_ATTRIBUTE}]`) ?? null
              }
            />
          )}
          {remove.dialog}
        </>
      }
    >
      <div ref={contentRef} {...entry.guardProps}>
        <FoodDetailBody
          summary={summary}
          detail={detail.data}
          unavailable={detailUnavailable(detail)}
          favouriteError={favourite.error && !favouriteGone ? errors.forError(favourite.error) : null}
          onLeave={onClose}
          onAddPortion={(opener) => portionSheet.open(opener, { foodId: food.id })}
          onEditPortion={(portion, opener) => portionSheet.open(opener, { foodId: food.id, portion })}
          onEdit={(loaded, opener) => ownSheet.open(opener, { food: loaded })}
          copy={{
            carried: handlers.carried ?? null,
            open: (start, opener) => ownSheet.open(opener, { start }),
          }}
          onDelete={(opener) => remove.open(food, opener)}
        />
      </div>
    </BottomSheet>
  );
}
