"use client";

import type { RowStars } from "@/components/items/useRowStars";
import { useCameraApi } from "@/hooks/useCameraApi";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { useIsMobile } from "@/hooks/useIsMobile";
import { useKeptQueries } from "@/hooks/useKeptQueries";
import { usePressGuard } from "@/hooks/usePressGuard";
import { useSheetTarget, type SheetTarget } from "@/hooks/useSheetTarget";
import { barcodeOf, sameBarcode } from "@/lib/barcode";
import type { FoodDetail, FoodSummary, LastAmount } from "@hovimestari/types";
import { useId, useState, type ReactElement, type ReactNode, type RefObject } from "react";
import { CarriedLine } from "./CarriedLine";
import { FinderResults, searchKeyOf, type FinderFilter, type FinderLayout, type ResultsLead } from "./FinderResults";
import type { FoodRowExtras } from "./FoodListSection";
import type { OwnFoodStart } from "./ownFoodForm";
import { OwnFoodSheet, type OwnFoodTarget } from "./OwnFoodSheet";
import { useScanner } from "./scanner/useScanner";
import { ScannerSheet } from "./ScannerSheet";
import { clearField, SearchField } from "./SearchField";
import { useBarcodeMode } from "./useBarcodeMode";

// ---------------------------------------------------------------------------
// useFoodFinder: the food search, for a sheet that finds foods. Its parts sit
// in three slots of the sheet that hosts it, so it is a hook that returns
// them rather than a component:
//
// - `field`: the search field with its camera button, for the sheet's fixed
//   header.
// - `results(slots)`: the sheet's body on its search view. With fewer than
//   two characters typed, the host's own `browse` lists. A barcode typed or
//   scanned (8 to 14 digits), the barcode block (`useBarcodeMode`), whose
//   Search by name empties the field as its clear cross does and whose Scan
//   again opens the scanner as its camera button does. What shows in the
//   block's place after Search by name takes no press for `ARM_DELAY_MS`, so
//   the second tap of a double tap opens no row that rendered under it. Else the
//   food results, laid out by the host's `layout` (FinderResults.tsx): one
//   list after the host's `lead` (the log sheet, the picker), or the person's
//   own foods first under My foods and the rest under Other matches (the
//   Library).
// - `stacked`: the scanner sheet and the own-food sheet, for the sheet's
//   `stacked` slot, so each is a nested sheet and the host recedes behind it.
//
// After a scan that found nothing, Search by name carries the barcode the
// block's label button would keep (`carried`). While carried, a line at the
// top of the results says so with Forget the barcode (`CarriedLine`), every
// new own food the finder's form opens starts with it, an edit offers it by
// a button, and Copy as my food names it (`copy`). Four things end the
// carry: an own food saved with it, a barcode in the field, Forget, and the
// host's `endCarry` (the picker's Add). A log closes the host, and
// the host is keyed per open, so the carry goes with it. `reset`, which a
// delete runs, and the clear cross leave it.
//
// It renders nothing about logging. A food tapped, or found by barcode, goes
// to the host's `onPick`, which decides what a picked food opens. The log
// sheet (`FoodSheet`), the recipe editor's ingredient picker and the
// Library's Foods tab each call it once and put its three slots in their own.
// A host that stacks an own-food sheet of its own, on a food view, spreads
// `ownSheetHandlers` on it, so a copy or an edit there does to the finder
// what one from the finder's own sheet does.
//
// When the results replace the lists, and when the text changes, a sheet's
// body goes to its top, so the best matches are the first thing in view.
// ---------------------------------------------------------------------------

/** How long typing must pause before a search is sent. */
export const SEARCH_DEBOUNCE_MS = 150;

export { MIN_QUERY_LENGTH, type FinderFilter, type FinderLayout, type ResultsLead } from "./FinderResults";

export interface FoodFinderOptions {
  /** The host sheet is open. */
  open: boolean;
  /** The host can show a picked food now: on its search view, with none of its own sheets stacked. */
  canPick: boolean;
  /** The host's: its navigation focuses the field on Back. */
  inputRef: RefObject<HTMLInputElement | null>;
  /** The host's body, which the scanner returns focus within. */
  contentRef: RefObject<HTMLDivElement | null>;
  /** The host's status line. */
  say: (note: string) => void;
  /** A food row tapped, or a food found by barcode. `row` is what Back focuses. */
  onPick: (food: FoodSummary, row: HTMLElement | string | null, last: LastAmount | null | undefined) => void;
  /** An own food saved from the finder's own-food sheet. `row` is its held barcode row, or null. */
  onSavedOwnFood: (food: FoodDetail, row: string | null) => void;
  /** The own food open in the own-food sheet was deleted from it, and that sheet has closed itself. */
  onOwnFoodDeleted: (id: string) => void;
  /** The food a stacked sheet works on turned out to be gone. */
  onFoodGone: (id: string) => void;
  /** The field's text changed, typed or read by the scanner. */
  onType?: () => void;
  /** The field's label and placeholder, when the host searches something other than foods and meals. */
  label?: string;
  /** How a search's answer is laid out: one list (default), or the person's own foods first (the Library). */
  layout?: FinderLayout;
  /** Whether the field takes focus as it mounts. Default: from `md` up, never on a phone. */
  autoFocus?: boolean;
}

/** Copy as my food: the barcode it takes, and what opens the form on a start built from a food. */
export interface CopyToOwn {
  carried: string | null;
  open: (start: OwnFoodStart, opener: HTMLElement) => void;
}

/**
 * What every own-food sheet a host mounts for this finder shares: the finder's
 * own, and the one a host's food view stacks to copy or edit a food. The
 * barcode carried from a miss, and what a save, a delete and a gone food do
 * to the finder. A host adds only what is its own mount's.
 */
export interface OwnSheetHandlers {
  carried: string | undefined;
  /** Ends the carry when the food was saved with its barcode, and puts the food in a held barcode answer. Returns that answer's row, or null. */
  onSavedFood: (food: FoodDetail) => string | null;
  onDeleted: (id: string) => void;
  onFoodGone: (id: string) => void;
}

export interface FoodFinder {
  /** The search field with its camera button, for the host's fixed header. */
  field: ReactElement;
  /**
   * The body: the barcode block, or the food results, or `browse` while fewer than two characters are typed.
   * `rowExtras`: what the host adds to each food row of the `mineFirst` layout. `stars`: a star control on each.
   * `filter`: the `mineFirst` host's filter in force, which its search asks for.
   */
  results: (slots: {
    browse: ReactNode;
    lead?: ResultsLead;
    notice: string | null;
    rowExtras?: FoodRowExtras;
    stars?: RowStars<FoodSummary>;
    filter?: FinderFilter;
  }) => ReactElement;
  /** The scanner sheet and the own-food sheet, for the host's `stacked` slot. */
  stacked: ReactElement;
  /** What the field holds, trimmed. */
  query: string;
  /** One of the finder's sheets is open, so the host's lists hold still. */
  stackedOpen: boolean;
  /** The own-food sheet, which the host's food view also opens to edit or copy a food. */
  ownSheet: SheetTarget<OwnFoodTarget>;
  /** Empties the field. A held barcode answer shows only while the field names its code, so it no longer shows. The carried barcode stays. */
  reset: () => void;
  /** A food was chosen without the carried barcode: the carry ends. */
  endCarry: () => void;
  /** For the one Copy as my food button (`CopyToOwnButton`), in every host: the barcode carried from a miss, or null, and what opens the form. */
  copy: CopyToOwn;
  /** Drops a found barcode answer for a food that is gone. */
  forget: (foodId: string) => void;
  /** For an own-food sheet a host stacks on its own food view, so it does what the finder's own does. */
  ownSheetHandlers: OwnSheetHandlers;
}

export function useFoodFinder({
  open,
  canPick,
  inputRef,
  contentRef,
  say,
  onPick,
  onSavedOwnFood,
  onOwnFoodDeleted,
  onFoodGone,
  onType,
  label,
  layout = "one",
  autoFocus,
}: FoodFinderOptions): FoodFinder {
  const isMobile = useIsMobile();
  const searchId = `${useId()}-search`;
  const [text, setText] = useState("");
  const query = text.trim();
  const settled = useDebouncedValue(query, SEARCH_DEBOUNCE_MS);
  const ownSheet = useSheetTarget<OwnFoodTarget>();
  // The barcode from a miss, carried to the food the person saves as their own.
  const [carried, setCarried] = useState<string | null>(null);

  /** The search field's text changed, typed or read by the scanner. */
  function typeText(next: string): void {
    setText(next);
    // A new barcode has a block of its own, whose buttons carry it again on a miss.
    if (barcodeOf(next.trim()) !== null) setCarried(null);
    onType?.();
    barcode.textChanged(next);
  }

  const scanner = useScanner({
    setText: typeText,
    lookUp: (code, format) => barcode.lookUp(code, format),
    say,
    inputRef,
    contentRef,
  });
  const stackedOpen = scanner.sheet.isOpen || ownSheet.isOpen;
  // The camera button and Scan again show by this one gate.
  const scan = useCameraApi() ? scanner.open : undefined;
  // Search by name or Forget the barcode was pressed where the lists now show: they wait out a double tap.
  const gaveWay = usePressGuard();

  const barcode = useBarcodeMode({
    query,
    canOpenFood: open && canPick && !stackedOpen,
    showFood: onPick,
    onFromLabel: (start, opener) => ownSheet.open(opener, { start }),
    // A phone's keyboard covers the answer. From md up there is none to put away.
    blurField: () => {
      if (isMobile) inputRef.current?.blur();
    },
    onSearchByName: (keep) => {
      gaveWay.hold();
      setCarried(keep);
      clearField(typeText, inputRef);
    },
    onScan: scan,
  });
  // A sheet's last answer, the log sheet's or the ingredient picker's, stays in the cache while a view covers it, so
  // Back draws it in its first render. The key is the one the results read (`searchKeyOf`).
  const keepsAnswer = open && layout === "one";
  const answerKey = keepsAnswer ? searchKeyOf({ layout, barcode: barcode.block, query, settled }) : null;
  useKeptQueries(answerKey === null ? [] : [answerKey]);

  const field = (
    <SearchField
      id={searchId}
      inputRef={inputRef}
      value={text}
      onChange={typeText}
      onEnter={barcode.onEnter}
      onScan={scan}
      autoFocus={autoFocus ?? !isMobile}
      label={label}
    />
  );

  const ownSheetHandlers: OwnSheetHandlers = {
    carried: carried ?? undefined,
    onSavedFood: (saved) => {
      // Used: the barcode is on the food now.
      if (carried !== null && sameBarcode(saved.barcode, carried)) setCarried(null);
      // Saved with the held code: the block holds it as found, and Back focuses its row.
      return barcode.savedOwnFood(saved);
    },
    onDeleted: onOwnFoodDeleted,
    onFoodGone,
  };

  const stacked = (
    <>
      {scanner.sheet.shown && (
        <ScannerSheet
          key={`scanner-${scanner.sheet.shown.key}`}
          open={scanner.sheet.isOpen}
          returnFocusTo={scanner.sheet.shown.opener}
          restoreFocusOnClose={scanner.restoreFocusOnClose}
          onClose={scanner.sheet.close}
          onRead={scanner.onRead}
          onTypeNumber={scanner.onTypeNumber}
        />
      )}
      {ownSheet.shown && (
        <OwnFoodSheet
          key={`own-${ownSheet.shown.key}`}
          open={ownSheet.isOpen}
          returnFocusTo={ownSheet.shown.opener}
          onClose={ownSheet.close}
          {...ownSheet.shown.value}
          {...ownSheetHandlers}
          onSavedFood={(saved: FoodDetail) => onSavedOwnFood(saved, ownSheetHandlers.onSavedFood(saved))}
        />
      )}
    </>
  );

  return {
    field,
    results: ({ browse, lead, notice, rowExtras, stars, filter }) => (
      <FinderResults
        layout={layout}
        query={query}
        settled={settled}
        guard={gaveWay.guardProps}
        carried={
          <CarriedLine
            code={carried}
            onForget={() => {
              gaveWay.hold();
              setCarried(null);
              inputRef.current?.focus({ preventScroll: true });
            }}
          />
        }
        notice={notice}
        barcode={barcode.block}
        browse={browse}
        lead={lead}
        onOpen={(food, opener) => onPick(food, opener, undefined)}
        onAddOwn={(name, opener) => ownSheet.open(opener, { start: { name } })}
        onClear={() => clearField(typeText, inputRef)}
        rowExtras={rowExtras}
        stars={stars}
        filter={filter}
      />
    ),
    stacked,
    query,
    stackedOpen,
    ownSheet,
    reset: () => setText(""),
    forget: barcode.forget,
    endCarry: () => setCarried(null),
    copy: { carried, open: (start, opener) => ownSheet.open(opener, { start }) },
    ownSheetHandlers,
  };
}
