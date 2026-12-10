"use client";

import { KindLabel } from "@/components/items/KindMark";
import type { RowStars } from "@/components/items/useRowStars";
import { ListEmpty } from "@/components/ui/ListEmpty";
import { btnSecondary, btnWide, noticeClass, rowList, sectionTitle } from "@/components/ui/styles";
import type { PressGuard } from "@/hooks/usePressGuard";
import { barcodeOf } from "@/lib/barcode";
import { foodSearchQuery, splitFoodSearchQuery } from "@/lib/queryOptions";
import type { FoodSearchResult, FoodSummary } from "@hovimestari/types";
import { useQuery, type QueryKey, type UseQueryResult } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { FoodListSection, type FoodRowExtras } from "./FoodListSection";
import { FoodRow } from "./FoodRow";

// ---------------------------------------------------------------------------
// The food finder's body (`useFoodFinder`'s `results`): the barcode block, or
// the host's browse lists while fewer than two characters are typed, or the
// food results. Two layouts of the results, one per kind of host:
//
// - `one` (the log sheet, the ingredient picker): every food that holds
//   every word in one list, after the host's `lead`, then the foods that
//   hold all words but one under "Other matches", and the offer to add the
//   text as the user's own food.
// - `mineFirst` (the Library's Foods tab): exactly two sections. My foods,
//   the person's own foods that match, then Other matches, every other food
//   that holds every word followed by the foods that hold all words but one,
//   in the server's order, as one list. Each section says "No food matches."
//   when it is empty, and when both are, Clear search sits centred under
//   them. Nothing offers to add the text as a food: New food is at the top of
//   the tab. With the host's Favourites in force (`filter`), the search asks
//   for favourites only, and its way out reads Clear search and filters.
//
// The results keep to the browse lists until typing has settled on two
// characters or more and the first answer is in, and keep the last answer on
// screen while the next loads, so the list is never blank in between.
// ---------------------------------------------------------------------------

/** The fewest characters a search is sent for. The server drops shorter words anyway. */
export const MIN_QUERY_LENGTH = 2;

/** What a host shows above the food results, and whether the foods then take their own heading. */
export type ResultsLead = (query: string) => { node: ReactNode; foodsTitled: boolean };

/** How the finder lays out a search's answer: one list (the log sheet, the picker), or My foods first (the Library). */
export type FinderLayout = "one" | "mineFirst";

/** A filter a `mineFirst` host has in force: favourites only, and how the host lets go of it. */
export interface FinderFilter {
  favourites: true;
  clear: () => void;
}

/** What a search's answer on screen answers: the text, and the filter in force when it was asked. */
interface Answered {
  text: string;
  filter: string;
}

export interface FinderResultsProps {
  layout: FinderLayout;
  /** What the field holds, trimmed, and `settled`, the same once typing has paused. */
  query: string;
  settled: string;
  /** Holds presses after the barcode block gave way under the finger. */
  guard: PressGuard["guardProps"];
  /** The carried barcode's line, first in the body. */
  carried: ReactElement;
  notice: string | null;
  barcode: ReactElement | null;
  browse: ReactNode;
  lead: ResultsLead | undefined;
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  onAddOwn: (name: string, opener: HTMLElement) => void;
  /** Empties the field and focuses it: Clear search, when nothing matches in the `mineFirst` layout. */
  onClear: () => void;
  /** What the host adds to each food row of the `mineFirst` layout. */
  rowExtras?: FoodRowExtras;
  /** A star control on each food row of the `mineFirst` layout. The rows of an answer hold while it shows. */
  stars?: RowStars<FoodSummary>;
  /** The host's filter in force on the `mineFirst` search, or undefined for none. */
  filter?: FinderFilter;
}

/** A search runs: two characters or more typed and settled, and no barcode. */
function isSearching({ barcode, query, settled }: Pick<FinderResultsProps, "barcode" | "query" | "settled">): boolean {
  // A barcode is never searched as a name, also while the debounced text still holds one the field has left.
  return (
    barcode === null &&
    barcodeOf(settled) === null &&
    query.length >= MIN_QUERY_LENGTH &&
    settled.length >= MIN_QUERY_LENGTH
  );
}

/** What decides which search the results read. */
export type SearchInput = Pick<FinderResultsProps, "layout" | "barcode" | "query" | "settled" | "filter">;

/** The search the one-list layout reads. */
function oneSearch(settled: string) {
  return foodSearchQuery(settled);
}

/** The search the `mineFirst` layout reads. Favourites goes into the request and the key only while in force, never as false. */
function splitSearch(settled: string, filter: FinderFilter | undefined) {
  return splitFoodSearchQuery(settled, { favourites: filter?.favourites });
}

/**
 * The cache key of the search the results read for `input`, or null while
 * none runs. The results read by it, and the finder keeps the same key in
 * the cache while a view covers them (`useFoodFinder`), so the two cannot
 * name different queries.
 */
export function searchKeyOf(input: SearchInput): QueryKey | null {
  if (!isSearching(input)) return null;
  return input.layout === "mineFirst"
    ? splitSearch(input.settled, input.filter).queryKey
    : oneSearch(input.settled).queryKey;
}

export function FinderResults(props: FinderResultsProps): ReactElement {
  // A host's layout never changes, so each layout keeps its one query.
  return props.layout === "mineFirst" ? <SplitFinderResults {...props} /> : <OneFinderResults {...props} />;
}

function OneFinderResults(props: FinderResultsProps): ReactElement {
  const searching = searchKeyOf(props) !== null;
  const search = useQuery({ ...oneSearch(props.settled), enabled: searching });
  const tResults = useTranslations("log.results");
  return (
    <ResultsFrame
      {...props}
      searching={searching}
      search={search}
      render={(shown) => {
        const answered = shown?.text ?? null;
        const led = props.lead ? props.lead(props.query) : null;
        return (
          <>
            {led?.node}
            {/* Under what leads, the foods have a heading of their own, so the two read as two. */}
            <Results
              answered={answered}
              search={search}
              onOpen={props.onOpen}
              onAddOwn={props.onAddOwn}
              foodsName={tResults("foods")}
              titled={led?.foodsTitled ?? false}
            />
          </>
        );
      }}
    />
  );
}

function SplitFinderResults(props: FinderResultsProps): ReactElement {
  const searching = searchKeyOf(props) !== null;
  const favourites = props.filter?.favourites;
  const search = useQuery({ ...splitSearch(props.settled, props.filter), enabled: searching });
  return (
    <ResultsFrame
      {...props}
      filterKey={favourites ? "favourites" : ""}
      searching={searching}
      search={search}
      render={(answered) => (
        <SplitResults
          answered={answered}
          search={search}
          onOpen={props.onOpen}
          onClear={props.onClear}
          rowExtras={props.rowExtras}
          stars={props.stars}
          filter={props.filter}
        />
      )}
    />
  );
}

/**
 * What both layouts share: the carried line, the notice, and in their place
 * the barcode block, the browse lists or the results, which `render` draws
 * for the text they answer.
 */
function ResultsFrame<D>({
  query,
  settled,
  guard,
  carried,
  notice,
  barcode,
  browse,
  searching,
  search,
  render,
  filterKey = "",
}: FinderResultsProps & {
  searching: boolean;
  search: UseQueryResult<D>;
  render: (answered: Answered | null) => ReactNode;
  /** The host's filter in force, as text: part of what an answer answers. */
  filterKey?: string;
}): ReactElement {
  // What the lists on screen answer, kept here, where the query lives, since
  // the results below unmount whenever the field empties. It is the settled
  // text and the filter once their own answer is in, stays while the next
  // answer loads, and is null while no search runs. An answer held from
  // before the field emptied is no answer to the text typed after, so that
  // text is a first load again and the host's lists stay until its answer lands.
  const [held, setHeld] = useState<Answered | null>(null);
  const current = search.data !== undefined && !search.isPlaceholderData;
  const answered = !searching
    ? null
    : !current
      ? held
      : held !== null && held.text === settled && held.filter === filterKey
        ? held
        : { text: settled, filter: filterKey };
  if (answered !== held) setHeld(answered);
  // Without an answer the results still show what stops one: no connection, or a failure.
  const showsResults = searching && (answered !== null || search.fetchStatus !== "fetching");
  const rootRef = useRef<HTMLDivElement>(null);
  // Who owns a sheet body's scroll: the host on a view change, this frame on
  // a change of the text. The host is `useSheetNavigation` in the log sheet
  // and the picker's own effect in `IngredientPicker`. So in a sheet, its
  // body goes to its top here when the text changes or the results take the
  // lists' place, so the best matches are the first thing in view, and never
  // on a mount: Back from a view mounts this again, and a mount that also
  // scrolled would undo the host's put-back whenever it ran after it, as
  // React's development StrictMode runs a new component's layout effect a
  // second time.
  // On a page (the Library) nothing scrolls: the field is in view while typing.
  const scrolledFor = useRef({ query, showsResults });
  useLayoutEffect(() => {
    const last = scrolledFor.current;
    if (last.query === query && last.showsResults === showsResults) return;
    scrolledFor.current = { query, showsResults };
    const body = rootRef.current?.closest<HTMLElement>("[data-sheet-body]");
    if (body) body.scrollTop = 0;
  }, [query, showsResults]);
  return (
    <div ref={rootRef} {...guard}>
      {carried}
      {notice && (
        <p role="status" className={`${noticeClass} mb-4`}>
          {notice}
        </p>
      )}
      {barcode !== null ? barcode : !showsResults ? browse : render(answered)}
    </div>
  );
}

/** What a search's answer shows on screen, shared by both layouts. `answered`: the frame holds an answer to show. */
function answerState<D>(
  answered: boolean,
  search: UseQueryResult<D>,
): { lists: D | undefined; offline: boolean; failed: boolean; busy: true | undefined; said: D | undefined } {
  // The last answer stays while the next loads, marked busy. Data held for no answered text is not shown.
  const shown = answered ? search.data : undefined;
  const offline = search.fetchStatus === "paused" && (search.isPlaceholderData || search.data === undefined);
  const failed = search.isError && shown === undefined;
  // The lists, when nothing stands in their place. Each state is decided from them alone.
  const lists = offline || failed ? undefined : shown;
  // Said once the answer is the typed text's own, not while the last one is held.
  return {
    lists,
    offline,
    failed,
    busy: search.isPlaceholderData || undefined,
    said: search.isPlaceholderData ? undefined : lists,
  };
}

/** "Search did not work." and Try again, in place of the lists. */
function SearchFailed({ onRetry }: { onRetry: () => void }): ReactElement {
  const t = useTranslations("foods.sheet");
  return (
    <div className="flex flex-col items-start gap-3 py-3">
      <p className="text-base text-ink">{t("failed")}</p>
      <button type="button" onClick={onRetry} className={btnSecondary}>
        {t("tryAgain")}
      </button>
    </div>
  );
}

function Results({
  answered,
  search,
  onOpen,
  onAddOwn,
  foodsName,
  titled,
}: Pick<FinderResultsProps, "onOpen" | "onAddOwn"> & {
  /** The text the lists on screen answer, or null while none does. Every line and button here names this text. */
  answered: string | null;
  search: UseQueryResult<FoodSearchResult>;
  /** The name of the foods that hold every word: "Foods". */
  foodsName: string;
  /** Something shows above the foods, so they take that name as a heading. */
  titled: boolean;
}): ReactElement {
  const t = useTranslations("foods.sheet");
  const { lists, offline, failed, busy, said } = answerState(answered !== null, search);
  const text = answered ?? "";

  // The foods that hold every word, or the line that says none does. With
  // the `near` list under it or without, it is the same element at the same
  // place, so nothing above the new heading moves.
  let main: ReactElement | null = null;
  let nearBlock: ReactElement | null = null;
  if (offline) {
    main = <p className="py-3 text-base text-ink">{t("offline")}</p>;
  } else if (failed) {
    main = <SearchFailed onRetry={() => void search.refetch()} />;
  } else if (lists && lists.foods.length === 0 && lists.near.length === 0) {
    main = (
      <div className="flex flex-col items-start gap-4 py-3" aria-busy={busy}>
        <p className="text-base wrap-anywhere text-ink">{t("noResults", { query: text })}</p>
        <AddQueryButton query={text} onAddOwn={onAddOwn} />
      </div>
    );
  } else if (lists) {
    main =
      lists.foods.length > 0 ? (
        <ul data-list="results" aria-label={titled ? undefined : foodsName} aria-busy={busy} className={rowList}>
          {lists.foods.map((food) => (
            <FoodRow key={food.id} food={food} onOpen={onOpen} />
          ))}
        </ul>
      ) : (
        <p className="py-3 text-base wrap-anywhere text-ink">{t("noneWithAll", { query: text })}</p>
      );
    if (lists.near.length > 0) {
      nearBlock = (
        <>
          {/* The foods that hold all words but one, a list of its own, so Back finds a row of it. */}
          <section aria-label={t("nearTitle")} data-list="results-near" className="mt-6">
            <h3 className={`${sectionTitle} mb-1`}>{t("nearTitle")}</h3>
            <ul aria-busy={busy} className={rowList}>
              {lists.near.map((food) => (
                <FoodRow key={food.id} food={food} onOpen={onOpen} />
              ))}
            </ul>
          </section>
          <div className="mt-4">
            <AddQueryButton query={text} onAddOwn={onAddOwn} />
          </div>
        </>
      );
    }
  }

  return (
    <>
      <p aria-live="polite" className="sr-only">
        {said
          ? [
              t("resultCount", { count: said.foods.length }),
              said.near.length > 0 ? t("nearCount", { count: said.near.length }) : "",
            ]
              .filter(Boolean)
              .join(" ")
          : ""}
      </p>
      {titled && main !== null ? (
        <section aria-label={foodsName} data-list="food-results">
          <h3 className={`${sectionTitle} mb-1`}>{foodsName}</h3>
          {main}
        </section>
      ) : (
        main
      )}
      {nearBlock}
    </>
  );
}

/** Opens the own-food sheet with the typed text as the name. A long text wraps rather than running out of the button. */
function AddQueryButton({ query, onAddOwn }: { query: string } & Pick<FinderResultsProps, "onAddOwn">): ReactElement {
  const t = useTranslations("foods.sheet");
  return (
    <button type="button" onClick={(e) => onAddOwn(query, e.currentTarget)} className={btnWide}>
      {t("addQuery", { query })}
    </button>
  );
}

/**
 * The Library's results: My foods, then Other matches, each a section with
 * its heading, its rows or "No food matches.", and Clear search centred
 * under both when neither has a row. No connection or a failure, with no
 * answer held, stands in place of both.
 */
function SplitResults({
  answered,
  search,
  onOpen,
  onClear,
  rowExtras,
  stars,
  filter,
}: Pick<FinderResultsProps, "onOpen" | "onClear" | "rowExtras" | "stars" | "filter"> & {
  answered: Answered | null;
  search: UseQueryResult<Required<FoodSearchResult>>;
}): ReactElement {
  const t = useTranslations("foods.sheet");
  const tCount = useTranslations("recipes.foods");
  const { lists, offline, failed, busy, said } = answerState(answered !== null, search);
  const other = lists ? [...lists.foods, ...lists.near] : [];
  return (
    <>
      <p aria-live="polite" className="sr-only">
        {said
          ? `${tCount("ownCount", { count: said.own.length })} ${tCount("otherCount", { count: said.foods.length + said.near.length })}`
          : ""}
      </p>
      {offline ? (
        <p className="py-3 text-base text-ink">{t("offline")}</p>
      ) : failed ? (
        <SearchFailed onRetry={() => void search.refetch()} />
      ) : (
        lists && (
          <SplitSections
            own={lists.own}
            other={other}
            busy={busy}
            onOpen={onOpen}
            rowExtras={rowExtras}
            stars={stars}
            // The rows hold while one answer shows: a new text or a new filter starts from its own order.
            hold={stars === undefined ? undefined : JSON.stringify([answered?.text ?? "", answered?.filter ?? ""])}
            empty={
              lists.own.length === 0 && other.length === 0 ? (
                <ListEmpty
                  filtered={filter !== undefined}
                  onClear={() => {
                    filter?.clear();
                    onClear();
                  }}
                />
              ) : null
            }
          />
        )
      )}
    </>
  );
}

function SplitSections({
  own,
  other,
  busy,
  onOpen,
  rowExtras,
  stars,
  hold,
  empty,
}: {
  own: readonly FoodSummary[];
  other: readonly FoodSummary[];
  busy: true | undefined;
  onOpen: (food: FoodSummary, opener: HTMLElement) => void;
  rowExtras: FoodRowExtras | undefined;
  stars: RowStars<FoodSummary> | undefined;
  /** The search the rows answer, which rows with stars hold while it shows. */
  hold: string | undefined;
  /** The way out, when neither section has a row. */
  empty: ReactElement | null;
}): ReactElement {
  const tLists = useTranslations("lists");
  const tFoods = useTranslations("recipes.foods");
  const tNoMatch = useTranslations("recipes.noMatch");
  return (
    <>
      <div className="space-y-6">
        <FoodListSection
          title={<KindLabel kind="ownFood">{tLists("myFoods")}</KindLabel>}
          list="results-own"
          foods={own}
          empty={tNoMatch("foods")}
          busy={busy}
          onOpen={onOpen}
          rowExtras={rowExtras}
          stars={stars}
          hold={hold}
        />
        <FoodListSection
          title={tFoods("otherTitle")}
          list="results"
          foods={other}
          empty={tNoMatch("foods")}
          busy={busy}
          onOpen={onOpen}
          rowExtras={rowExtras}
          stars={stars}
          hold={hold}
        />
      </div>
      {empty}
    </>
  );
}
