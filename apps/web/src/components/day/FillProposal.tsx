"use client";

import { Icon } from "@/components/Icon";
import { Reserved } from "@/components/ui/Reserved";
import { StableLabel } from "@/components/ui/StableLabel";
import {
  btnText,
  listLine,
  listRow,
  rowControlProps,
  rowControlShape,
  rowControlWash,
  rowEdgeEnd,
  rowEdgeStart,
  rowEdges,
  rowList,
  sheetGroupEnd,
  sheetGroupHeading,
} from "@/components/ui/styles";
import { dayWordOf, useDayWord } from "@/hooks/useDayWord";
import { formatGrams, formatKcal } from "@/lib/foodFormat";
import { formatTarget } from "@/lib/targetFormat";
import { leftOutSize } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import { Fragment, useId, useMemo, useState, type ReactElement } from "react";
import { longestDistances, readingDistances, type ReadingDistances } from "./distanceCopy";
import { DistanceParts } from "./Distances";
import {
  countOf,
  otherDates,
  outcomeOf,
  repeatDates,
  type FillRow,
  type FillSheetDay,
  type FillSheetProposal,
} from "./fillState";
import { suggestionAmount, suggestionName, useSuggestionAmountLabels } from "./gapLine";
import { SuggestionLines } from "./SuggestionRowBody";

// ---------------------------------------------------------------------------
// FillProposal: the fill sheet's second view.
//
// - A first row with **Days**, back to the days, and **Different proposal**,
//   which submits the sheet's form in its own mode (`DIFFERENT_PROPOSAL`), so
//   the sheet's guard and busy state cover it. Under it a count line says how
//   many entries for how many days, or "Nothing proposed for these days."
// - One group per day, in date order: the day as a heading; the item rows
//   (the name, the amount line, the item's calories over its protein with
//   the macro dots, then a line with "Also proposed for Fri 4 Dec." when the
//   item is on other days too, **Swap**, and a remove button); the day's
//   result, what the planned reading becomes with the items and its
//   distances in the summary's own words; and last, when there is one, a
//   note: the proposal leaves the day under the floor or the range, or
//   nothing in the library fits within the upper bound. While the list
//   leaves something out, that note says "Nothing listed fits" instead.
//
// Every figure of a day comes from `outcomeOf`: the server's `before` for the
// day with the items on screen added, through the function the server
// answers with. So a removal or a swap shows what the server would. A day
// whose targets are gone shows its figures with no distances and no note. A
// day marked untracked on another device while the sheet is open shows its
// figures with no distances and the note "Untracked".
//
// What holds between states:
// - The count line and the result line keep the room of their longest forms,
//   and the note comes last in its day, so a removal or a swap that opens or
//   closes a day moves nothing above that day's rows.
// - A row's repeat line names one other day, the first, and counts the rest:
//   "Also proposed for tomorrow and 2 more." The day reads as its heading
//   does, in lower case, so no list of dates can wrap the line past the
//   room the row's actions give it, and a date's own commas never read as a
//   list's. The line keeps the room of every text it has shown, so a change
//   on another day that adds or takes a repeat moves no row.
// - A swap keeps the row and its place (`slot`), so it changes in place and
//   its Swap keeps focus. A removal moves only what is under the row.
// ---------------------------------------------------------------------------

/** The submit mode of Different proposal. */
export const DIFFERENT_PROPOSAL = "different";

export interface FillProposalProps {
  proposal: FillSheetProposal;
  today: string | null;
  /** A request is out: the rows take no press, and their look does not change. */
  inert: boolean;
  /** Different proposal is the request out. */
  proposing: boolean;
  /** Writes wait while the app asks for today: Different proposal takes no press. */
  held: boolean;
  onBack: () => void;
  onSwap: (slot: string, opener: HTMLElement) => void;
  onRemove: (slot: string, opener: HTMLElement) => void;
}

export function FillProposal({
  proposal,
  today,
  inert,
  proposing,
  held,
  onBack,
  onSwap,
  onRemove,
}: FillProposalProps): ReactElement {
  const t = useTranslations("day.fill");
  const dayWord = useDayWord(today);
  const count = countOf(proposal);
  const repeats = useMemo(() => repeatDates(proposal), [proposal]);
  const repeatNote = useRepeatNote(today);

  return (
    <div data-fill-proposal="" className="flex flex-col">
      <div className="flex min-h-11 items-center justify-between gap-x-4">
        <button
          type="button"
          data-fill-back=""
          aria-disabled={inert || undefined}
          onClick={() => {
            if (!inert) onBack();
          }}
          className={`${btnText} -ml-1 gap-1 pr-1`}
        >
          <Icon name="chevronLeft" className="size-5 shrink-0" strokeWidth={2} />
          {t("back")}
        </button>
        <button
          type="submit"
          data-submit-mode={DIFFERENT_PROPOSAL}
          data-fill-different=""
          aria-disabled={inert || held || undefined}
          className={`${btnText} -mr-1 pl-1`}
        >
          <StableLabel active={proposing} idle={t("different")} busy={t("proposing")} />
        </button>
      </div>
      {/* The room of the longest count: a removal never changes the line's height. */}
      <Reserved longest={[t("count", { entries: 88, days: 8 }), t("noneProposed")]} className="text-sm text-ink-muted">
        <span data-fill-count="">
          {count.entries === 0 ? t("noneProposed") : t("count", { entries: count.entries, days: count.days })}
        </span>
      </Reserved>
      {proposal.days.map((day) => (
        <FillDayGroup
          key={day.date}
          day={day}
          label={dayWord(day.date)}
          // From the choice, not a count of items: a proposal says what it was made without, never how many
          // items that took out, as the list's leftOutCount does. So "Nothing listed fits" shows whenever
          // something is left out, even when nothing in the library was taken out by it.
          listedOnly={leftOutSize(proposal.leftOut) > 0}
          inert={inert}
          repeatsOf={(row) => repeatNote(otherDates(repeats, row, day.date))}
          onSwap={onSwap}
          onRemove={onRemove}
        />
      ))}
    </div>
  );
}

/**
 * The repeat line of a row on other days too: the first of `others` as its
 * day's heading reads it, lower case ("tomorrow", "Wed 16 Dec"), then how
 * many more. Empty with no other day.
 *
 * A date without its year is kept whole with no-break spaces, so "Wed, Dec 16"
 * never breaks inside itself. A date with its year ("Sun 3 Jan 2027", only in
 * the last days of a year) may break: kept whole it takes a third line at
 * 320px, and the row grows.
 */
function useRepeatNote(today: string | null): (others: readonly string[]) => string {
  const t = useTranslations("day.fill");
  return (others) => {
    if (others.length === 0) return "";
    const first = others[0];
    // The year shows by `formatDayShort`'s own rule: another year than today's.
    const withYear = today !== null && today.slice(0, 4) !== first.slice(0, 4);
    const date = dayWordOf(
      first,
      today,
      { today: t("today"), yesterday: t("yesterday"), tomorrow: t("tomorrow") },
      (shortDate) => (withYear ? shortDate : shortDate.replaceAll(" ", "\u00a0")),
    );
    return others.length === 1 ? t("repeat", { date }) : t("repeatMore", { date, more: others.length - 1 });
  };
}

interface FillDayGroupProps {
  day: FillSheetDay;
  label: string;
  /** The list left something out when the proposal was made. */
  listedOnly: boolean;
  inert: boolean;
  repeatsOf: (row: FillRow) => string;
  onSwap: (slot: string, opener: HTMLElement) => void;
  onRemove: (slot: string, opener: HTMLElement) => void;
}

/**
 * A day's result and its note. As shown: the figures sentence, then the
 * distances, each kept whole. As heard: one sentence with the spoken forms.
 */
function useDayOutcome(
  day: FillSheetDay,
  listedOnly: boolean,
): {
  figures: string;
  distances: ReadingDistances | null;
  spoken: string;
  note: string;
} {
  const t = useTranslations("day.fill");
  const tSummary = useTranslations("day.summary");
  const tRow = useTranslations("day.row");
  const tReading = useTranslations("day.reading");
  const { after, closes } = outcomeOf(day);
  const values = {
    kcal: `${after.includesEstimate ? tRow("approx") : ""}${formatKcal(after.figures.energyKcal)}`,
    protein: formatGrams(after.figures.proteinG),
  };
  const distances = day.targets === null || day.untracked ? null : readingDistances(tSummary, after);
  const note = day.untracked
    ? tReading("untracked")
    : day.targets === null || closes
      ? ""
      : day.rows.length > 0
        ? t("notReached")
        : day.proposedNone
          ? t(listedOnly ? "nothingListedFits" : "nothingFits", { upper: formatTarget(day.targets.energyKcal.upper) })
          : "";
  const figures = t("afterFigures", values);
  return {
    figures,
    distances,
    spoken: distances === null ? figures : t("after", { ...values, positions: distances.spoken }),
    note,
  };
}

function FillDayGroup({ day, label, listedOnly, inert, repeatsOf, onSwap, onRemove }: FillDayGroupProps): ReactElement {
  const t = useTranslations("day.fill");
  const tSummary = useTranslations("day.summary");
  const tRow = useTranslations("day.row");
  const headingId = `${useId()}-heading`;
  const outcome = useDayOutcome(day, listedOnly);

  // The longest result: four-digit calories and their distance, protein to a
  // tenth. Laid out as the shown line is, each distance kept whole, so the
  // room holds whatever the line wraps to.
  const resultForms = useMemo(() => {
    const figures = t("afterFigures", { kcal: `${tRow("approx")}${formatKcal(8888)}`, protein: formatGrams(888.8) });
    return longestDistances(tSummary, 8888, 888.8).map((parts) => <ResultLine figures={figures} parts={parts} />);
  }, [t, tRow, tSummary]);

  return (
    <section data-fill-date={day.date} aria-labelledby={headingId} className="mt-5 first-of-type:mt-3">
      <h3
        id={headingId}
        tabIndex={-1}
        data-fill-heading={day.date}
        className={`${sheetGroupHeading} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus`}
      >
        {label}
      </h3>
      {day.rows.length > 0 ? (
        <ul data-fill-rows="" className={`${rowList} mt-2 border-t border-rule`}>
          {day.rows.map((row) => (
            <FillItemRow
              key={row.slot}
              row={row}
              repeat={repeatsOf(row)}
              inert={inert}
              onSwap={onSwap}
              onRemove={onRemove}
            />
          ))}
        </ul>
      ) : (
        <p data-fill-empty="" className={`${listLine} mt-2 border-t border-rule`}>
          {t("nothingLeft")}
        </p>
      )}
      <Reserved longest={resultForms} className={`mt-2 ${sheetGroupEnd} tabular-nums`}>
        <span data-fill-result="" aria-hidden="true">
          <ResultLine figures={outcome.figures} parts={outcome.distances?.parts ?? null} />
        </span>
        <span className="sr-only">{outcome.spoken}</span>
      </Reserved>
      {outcome.note && (
        <p data-fill-note="" className="mt-1 text-sm text-ink-muted">
          {outcome.note}
        </p>
      )}
    </section>
  );
}

/** A day's result as shown: the figures sentence, then each distance kept whole. */
function ResultLine({ figures, parts }: { figures: string; parts: ReadingDistances["parts"] | null }): ReactElement {
  return (
    <Fragment>
      {figures}
      {parts && (
        <Fragment>
          {" "}
          <DistanceParts parts={parts} end="." />
        </Fragment>
      )}
    </Fragment>
  );
}

interface FillItemRowProps {
  row: FillRow;
  repeat: string;
  inert: boolean;
  onSwap: (slot: string, opener: HTMLElement) => void;
  onRemove: (slot: string, opener: HTMLElement) => void;
}

function FillItemRow({ row, repeat, inert, onSwap, onRemove }: FillItemRowProps): ReactElement {
  const t = useTranslations("day.fill");
  const { item } = row;
  const name = suggestionName(item);
  const amount = suggestionAmount(item, useSuggestionAmountLabels());

  // Every repeat line this row has shown: the line keeps the room of the
  // longest, so a repeat that comes or goes on another day moves no row.
  const [repeatForms, setRepeatForms] = useState<readonly string[]>(repeat ? [repeat] : []);
  if (repeat && !repeatForms.includes(repeat)) setRepeatForms([...repeatForms, repeat]);

  return (
    <li data-fill-row={row.slot} className={`${listRow} flex-col border-b border-rule`}>
      <SuggestionLines item={item} amount={amount} kindWord className={`${rowEdges} flex items-start gap-3 pt-2.5`} />
      <div className="flex min-h-11 items-center gap-1">
        <Reserved longest={repeatForms} className={`${rowEdgeStart} min-w-0 flex-1 text-sm text-ink-muted`}>
          <span data-fill-repeat="">{repeat}</span>
        </Reserved>
        <button
          type="button"
          data-row-action="swap"
          aria-label={t("swapSpoken", { name })}
          aria-haspopup="dialog"
          aria-disabled={inert || undefined}
          onClick={(e) => {
            if (!inert) onSwap(row.slot, e.currentTarget);
          }}
          className={`${btnText} shrink-0 px-2`}
        >
          {t("swap")}
        </button>
        <button
          type="button"
          data-row-action="remove"
          aria-label={t("remove", { name })}
          aria-disabled={inert || undefined}
          onClick={(e) => {
            if (!inert) onRemove(row.slot, e.currentTarget);
          }}
          {...rowControlProps(`${rowEdgeEnd} flex text-ink aria-disabled:cursor-not-allowed`)}
        >
          <span className={`${rowControlShape} ${rowControlWash} rounded-pill`}>
            <Icon name="close" className="size-5" strokeWidth={2} />
          </span>
        </button>
      </div>
    </li>
  );
}
