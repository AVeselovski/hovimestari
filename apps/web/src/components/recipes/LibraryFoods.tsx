"use client";

import { FoodListSection } from "@/components/foods/FoodListSection";
import type { FoodFinder } from "@/components/foods/useFoodFinder";
import { KindLabel } from "@/components/items/KindMark";
import type { RowStars } from "@/components/items/useRowStars";
import { HeldLists, ListsGuard, useListsReady, type WatchedList } from "@/components/log/heldList";
import { fieldHintClass } from "@/components/ui/styles";
import { ownFoodsQuery, scannedFoodsQuery } from "@/lib/queryOptions";
import type { FoodList, FoodSummary } from "@hovimestari/types";
import { useQuery, type UseQueryResult } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import type { ReactElement, ReactNode } from "react";

// ---------------------------------------------------------------------------
// LibraryFoods: the body of the Library's Foods segment. The food finder's
// results (`useFoodFinder`, laid out `mineFirst`): with fewer than two
// characters typed, the rest lists, My foods by name and then Recently
// scanned, the five products looked up by barcode most recently, newest
// first. A search shows My foods and Other matches in their place
// (FinderResults.tsx), and a barcode typed or scanned shows the barcode
// block. Every food row opens the food view (`FoodViewSheet`).
//
// The two rest lists wait for each other (`HeldLists` over these two
// queries): neither paints a row until both have answered or cannot be
// read, so a late list never pushes the other under the finger, and a press
// waits until rows shown after a wait are at rest (`ListsGuard`). While they
// wait each keeps one line's room under its heading. A list that cannot be
// read says so in that line.
//
// Every row carries its star (`stars`), which marks or clears the favourite
// without opening the food. A search's rows hold their order and their set
// while its answer shows (FinderResults.tsx). The rest lists follow their
// data, which a star never reorders: My foods by name, Recently scanned by
// the time of the scan.
// ---------------------------------------------------------------------------

/** The list names the rows carry, so focus can find a row again. */
export const OWN_FOODS_LIST = "recipes-foods";
export const SCANNED_FOODS_LIST = "recipes-scanned";

/** The two rest lists, which wait for each other. */
const REST_LISTS: readonly WatchedList[] = [ownFoodsQuery(), scannedFoodsQuery()];

export interface LibraryFoodsProps {
  finder: FoodFinder;
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  /** The star on every row. */
  stars: RowStars<FoodSummary>;
}

export function LibraryFoods({ finder, onOpen, stars }: LibraryFoodsProps): ReactElement {
  return (
    <HeldLists follow lists={REST_LISTS}>
      {finder.results({ notice: null, browse: <RestLists onOpen={onOpen} stars={stars} />, stars })}
    </HeldLists>
  );
}

function RestLists({ onOpen, stars }: Pick<LibraryFoodsProps, "onOpen" | "stars">): ReactElement {
  const t = useTranslations("recipes");
  const tFoods = useTranslations("recipes.foods");
  const tLists = useTranslations("lists");
  const tSheet = useTranslations("foods.sheet");
  const own = useQuery(ownFoodsQuery());
  const scanned = useQuery(scannedFoodsQuery());
  return (
    <ListsGuard className="space-y-6">
      <RestList
        title={<KindLabel kind="ownFood">{tLists("myFoods")}</KindLabel>}
        list={OWN_FOODS_LIST}
        read={own}
        empty={tSheet("ownFoodsEmpty")}
        unavailable={t("foodsUnavailable")}
        onOpen={onOpen}
        stars={stars}
      />
      <RestList
        title={<KindLabel kind="offFood">{tFoods("scannedTitle")}</KindLabel>}
        list={SCANNED_FOODS_LIST}
        read={scanned}
        empty={tFoods("scannedEmpty")}
        unavailable={tFoods("scannedUnavailable")}
        onOpen={onOpen}
        stars={stars}
      />
    </ListsGuard>
  );
}

function RestList({
  title,
  list,
  read,
  empty,
  unavailable,
  onOpen,
  stars,
}: {
  title: ReactNode;
  list: string;
  read: UseQueryResult<FoodList>;
  empty: string;
  /** Said when the list cannot be read and none is held. */
  unavailable: string;
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  stars: RowStars<FoodSummary>;
}): ReactElement {
  // No rows until both lists have their first answer (HeldLists).
  const ready = useListsReady();
  const cannot = ready && read.data === undefined && (read.isError || read.fetchStatus === "paused");
  return (
    <FoodListSection
      title={title}
      list={list}
      foods={ready ? read.data?.foods : undefined}
      empty={empty}
      pending={cannot && <p className={fieldHintClass}>{unavailable}</p>}
      onOpen={onOpen}
      stars={stars}
    />
  );
}
