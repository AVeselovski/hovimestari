"use client";

import type { BatchSteps } from "@/components/groceries/useBatchSteps";
import { Icon } from "@/components/Icon";
import { BottomSheet, SheetDescription } from "@/components/ui/BottomSheet";
import { errorTextClass, listRow, rowEdges, rowList, stepperButton, stepperRow } from "@/components/ui/styles";
import { MAX_GROCERY_BATCHES, type GroceryList, type GroceryRecipe } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { useId, useState, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// RecipesSheet: the recipes on the list, each with the servings planned on
// the list's days and the whole batches that buy for them, and a stepper
// for the batches from 0 to 100. Each press sends at once (useBatchSteps,
// which the view holds, so a send outlives the sheet).
//
// What holds still: the stepper never moves, whatever count it shows. A
// recipe's figures line keeps the room of its longest form, the one at 100
// batches, so a count changing rewraps nothing. The line "You set…" keeps
// its room for the sheet's life once a recipe has shown it, so the count
// that ends it moves nothing under it. A send that fails says why in its
// recipe's figures line, beside the stepper just pressed, in the room that
// line holds, so the failure arriving and leaving moves nothing.
// ---------------------------------------------------------------------------

/** One recipe: its name, the stepper, its figures and the count set before the plan changed. */
function RecipeRow({
  recipe,
  count,
  failure,
  onStep,
}: {
  recipe: GroceryRecipe;
  count: number;
  /** Why the last send of this recipe's count failed, shown in place of its figures. */
  failure: string | null;
  onStep: (next: number) => void;
}): ReactElement {
  const t = useTranslations("groceries.recipes");
  const nameId = useId();
  // Shown once, its room stays: the count that ends it moves nothing under it.
  const [setBeforeRoom] = useState(recipe.setBefore !== null);
  const name = recipe.recipe.name;
  // The servings bought are the batches times the recipe's servings, as the server's `buildGroceryList` counts them.
  const line = (batches: number) => t("line", { planned: recipe.planned, batches, buys: batches * recipe.servings });
  const atLeast = count <= 0;
  const atMost = count >= MAX_GROCERY_BATCHES;
  return (
    <li data-grocery-recipe={recipe.recipe.id} className={`${listRow} ${rowEdges} border-b border-rule`}>
      <div className="min-w-0 flex-1 py-3">
        <div className={stepperRow}>
          <p
            id={nameId}
            className="flex min-h-12 min-w-0 flex-1 items-center text-base font-semibold break-words text-ink"
          >
            {name}
          </p>
          <div role="group" aria-labelledby={nameId} className="ml-auto flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              data-batch-step="fewer"
              aria-label={t("fewer", { name })}
              aria-disabled={atLeast || undefined}
              onClick={() => !atLeast && onStep(count - 1)}
              className={stepperButton}
            >
              <Icon name="minus" className="size-5" />
            </button>
            <span
              data-batch-count=""
              aria-live="polite"
              className="w-10 text-center font-mono text-lg text-ink tabular-nums"
            >
              {count}
            </span>
            <button
              type="button"
              data-batch-step="more"
              aria-label={t("more", { name })}
              aria-disabled={atMost || undefined}
              onClick={() => !atMost && onStep(count + 1)}
              className={stepperButton}
            >
              <Icon name="plus" className="size-5" />
            </button>
          </div>
        </div>
        {/* The line at 100 batches holds the room, unseen, so a count of any size wraps the same. A failure's
            line fits that room in every row at 320, 375, 390 and 1280 pixels wide, measured, the longest refusal
            included ("That recipe is no longer planned on these days."): two lines at 320, as the room holds
            there, and one from 375. */}
        <p className="mt-1 grid text-sm text-ink-muted">
          <span
            data-batch-line=""
            aria-hidden={failure !== null || undefined}
            className={`[grid-area:1/1] ${failure !== null ? "invisible" : ""}`}
          >
            {line(count)}
          </span>
          <span role="alert" data-batch-failure="" className={`[grid-area:1/1] ${errorTextClass}`}>
            {failure ?? ""}
          </span>
          <span aria-hidden="true" className="invisible [grid-area:1/1]">
            {line(MAX_GROCERY_BATCHES)}
          </span>
        </p>
        {setBeforeRoom && (
          <p data-set-before="" className="min-h-5 text-sm text-ink-muted">
            {recipe.setBefore !== null ? t("setBefore", { count: recipe.setBefore }) : ""}
          </p>
        )}
      </div>
    </li>
  );
}

export function RecipesSheet({
  open,
  onClose,
  returnFocusTo,
  list,
  steps,
}: {
  open: boolean;
  onClose: () => void;
  returnFocusTo: HTMLElement | null;
  /** The list as it is now: a count's answer changes it under the open sheet. */
  list: GroceryList;
  steps: BatchSteps;
}): ReactElement {
  const t = useTranslations("groceries");
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      title={t("recipes.title")}
      returnFocusTo={returnFocusTo}
      panelClassName="md:max-w-md"
    >
      <SheetDescription className="text-base text-ink-muted">{t("recipes.note")}</SheetDescription>
      <ul className={`${rowList} mt-4 border-t border-rule`}>
        {list.recipes.map((r) => (
          <RecipeRow
            key={r.recipe.id}
            recipe={r}
            count={steps.countOf(r)}
            failure={steps.failureOf(r)}
            onStep={(n) => steps.step(r, n)}
          />
        ))}
      </ul>
      <p className="mt-4 text-sm text-ink-muted">{t("recipes.footnote")}</p>
    </BottomSheet>
  );
}
