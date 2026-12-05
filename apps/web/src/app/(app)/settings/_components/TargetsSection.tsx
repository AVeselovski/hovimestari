"use client";

import { Icon } from "@/components/Icon";
import { rangeFigure } from "@/components/figures/rangeParts";
import { NotAdviceNote } from "@/components/targets/NotAdviceNote";
import { TargetsSheet } from "@/components/targets/TargetsSheet";
import { Card } from "@/components/ui/Card";
import { btnSecondary, listRow, rowEdges, rowList, rowMain } from "@/components/ui/styles";
import { useAuth } from "@/contexts/AuthContext";
import { useSheetTarget } from "@/hooks/useSheetTarget";
import { useToday } from "@/hooks/useToday";
import { formatDay } from "@/lib/localDate";
import { targetsQuery } from "@/lib/queryOptions";
import { formatTarget } from "@/lib/targetFormat";
import type { TargetChange } from "@hovimestari/types";
import { useQuery } from "@tanstack/react-query";
import { useTranslations } from "next-intl";
import { useRef, useState, type ReactElement, type ReactNode } from "react";

/**
 * The targets in force today, the changes still to come and, behind a
 * disclosure, the earlier ones. A user whose changes all start later has no
 * Current row, only those changes. A user with no change at all reads what
 * days show then, and the button reads Set targets. Every change opens the
 * targets sheet on itself, with its own targets in the fields. The button
 * opens it on today, with the fields empty.
 *
 * The button is one element outside the state's content, rendered whenever
 * there is an answer, and only its label follows the state: a refetch that
 * changes the panel's state, such as a removal that leaves no change in
 * force or no change at all, never unmounts it, so focus put on it after a
 * removal stays there.
 */
export function TargetsSection(): ReactElement {
  const t = useTranslations("settings.targets");
  const { status } = useAuth();
  const { data } = useQuery({ ...targetsQuery(), enabled: status === "authenticated" });
  // The app's one today (TodayProvider), so Settings and the Day tab never disagree.
  const { today: appToday } = useToday();
  const today = appToday ?? data?.today ?? "";
  const sheet = useSheetTarget();
  // Which change the open sheet edits, kept while it slides out.
  const [editing, setEditing] = useState<string | undefined>(undefined);
  const changeRef = useRef<HTMLButtonElement>(null);

  function openOn(effectiveFrom: string | undefined, opener: HTMLElement): void {
    if (sheet.isOpen) return;
    setEditing(effectiveFrom);
    sheet.open(opener);
  }

  const inForce = data?.inForce ?? null;
  const changes = data?.changes ?? [];
  // The changes still to come. With none in force, every change is still to come.
  const later = changes.filter((c) => c.effectiveFrom > today && c.effectiveFrom !== inForce?.effectiveFrom);
  const earlier = inForce ? changes.filter((c) => c.effectiveFrom < inForce.effectiveFrom).reverse() : [];

  return (
    <Card labelledBy="settings-targets">
      <Card.Header id="settings-targets" title={t("title")} />
      {data ? (
        <>
          {changes.length === 0 && <p className="text-base text-ink">{t("none")}</p>}
          {(inForce || later.length > 0) && (
            <ul className={`${rowList} divide-y divide-rule`}>
              {inForce && (
                <li className={listRow}>
                  <ChangeRow
                    heading={t.rich("current", { date: formatDay(inForce.effectiveFrom), part })}
                    change={inForce}
                    onOpen={openOn}
                  />
                </li>
              )}
              {later.map((c) => (
                <li key={c.effectiveFrom} className={listRow}>
                  <ChangeRow heading={t("fromDate", { date: formatDay(c.effectiveFrom) })} change={c} onOpen={openOn} />
                </li>
              ))}
            </ul>
          )}
          {earlier.length > 0 && (
            // One list of rows: the summary is a row of it, and the list inside takes no bleed of its own.
            <details className={`group mt-2 border-t border-rule pt-2 ${rowList}`}>
              <summary
                data-row-main=""
                className={`${listRow} ${rowMain} ${rowEdges} min-h-11 cursor-pointer list-none items-center justify-between text-base font-semibold text-ink [&::-webkit-details-marker]:hidden`}
              >
                {t("earlier")}
                <Icon
                  name="chevronDown"
                  className="h-5 w-5 text-ink-muted transition-transform group-open:rotate-180"
                />
              </summary>
              <ul className="divide-y divide-rule">
                {earlier.map((c) => (
                  <li key={c.effectiveFrom} className={listRow}>
                    <ChangeRow
                      heading={t("fromDate", { date: formatDay(c.effectiveFrom) })}
                      change={c}
                      onOpen={openOn}
                    />
                  </li>
                ))}
              </ul>
            </details>
          )}
        </>
      ) : (
        <p className="text-base text-ink-muted">{t("unavailable")}</p>
      )}
      {data && (
        <button
          ref={changeRef}
          type="button"
          onClick={(e) => openOn(undefined, e.currentTarget)}
          className={`mt-5 w-full md:w-auto ${btnSecondary}`}
        >
          {changes.length === 0 ? t("set") : t("change")}
        </button>
      )}
      <NotAdviceNote className="mt-5" />

      {sheet.shown && data && (
        <TargetsSheet
          key={sheet.shown.key}
          open={sheet.isOpen}
          returnFocusTo={sheet.shown.opener}
          onClose={sheet.close}
          onSaved={() => {}}
          today={today}
          changes={data.changes}
          editing={editing}
          focusAfterRemove={() => changeRef.current}
        />
      )}
    </Card>
  );
}

/**
 * A range: its figures and unit in the monospaced face, "to" in the body
 * face (`rangeFigure`). One that does not fit beside its label drops whole
 * to the next line, still on the right edge.
 */
const figureClass = "ml-auto text-right font-body text-lg text-ink";

/**
 * A run of text never broken. The two halves of a range, "1800 to" and "2200
 * kcal": a range that does not fit even on a line of its own, such as
 * "99999.9 to 99999.9 kcal" at 320 wide, breaks between them and nowhere
 * else. And the date in "Current (from November 17, 2026)", which wraps
 * after "Current" and nowhere else.
 */
const part = (chunks: ReactNode): ReactElement => <span className="whitespace-nowrap">{chunks}</span>;

/** One change: its heading and its two ranges, as one button that opens it. */
function ChangeRow({
  heading,
  change,
  onOpen,
}: {
  heading: ReactNode;
  change: TargetChange;
  onOpen: (effectiveFrom: string, opener: HTMLElement) => void;
}): ReactElement {
  const tFields = useTranslations("targets.fields");
  const tRange = useTranslations("targets.range");
  const { energyKcal, proteinG } = change.ranges;
  return (
    <button
      type="button"
      data-row-main=""
      onClick={(e) => onOpen(change.effectiveFrom, e.currentTarget)}
      className={`${rowMain} ${rowEdges} flex w-full items-center gap-3 py-3 text-left`}
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-ink-muted">{heading}</span>
        <span className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-base text-ink">{tFields("calories")}</span>
          <span className={figureClass}>
            {tRange.rich("kcal", {
              lower: formatTarget(energyKcal.lower),
              upper: formatTarget(energyKcal.upper),
              part,
              num: rangeFigure,
            })}
          </span>
        </span>
        <span className="mt-1 flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="text-base text-ink">{tFields("protein")}</span>
          <span className={figureClass}>
            {tRange.rich("grams", {
              lower: formatTarget(proteinG.lower),
              upper: formatTarget(proteinG.upper),
              part,
              num: rangeFigure,
            })}
          </span>
        </span>
      </span>
      <Icon name="chevronRight" className="h-5 w-5 shrink-0 text-ink-muted" />
    </button>
  );
}
