"use client";

import { Icon } from "@/components/Icon";
import { busyRing, rowControlProps, rowControlShape, rowControlWash, rowEdgeStart } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// The state mark at the start of an entry row, always in one 44 px box, so a
// mark changes no row's height or place:
// - planned on today or a past day: a button, the empty circle, "Mark {name}
//   eaten".
// - eaten: a button, the filled check, "Mark {name} planned".
// - planned on a future day: a dashed circle, an indicator, since nothing
//   can be eaten on a day that has not come.
// The two buttons are one element, so a press from the keyboard keeps focus
// on the mark as it turns. While a mark is sent, a busy ring turns inside
// the same box.
//
// The mark is the row's first control: its box grows into the gutter by the
// row's edge (`rowEdgeStart`), so a press there lands on it, and the 44 px
// circle inside it is what a press, hover or focus draws on
// (`rowControlShape`, washed by `rowControlWash`), in both of the button's states. A press on the mark
// never washes the row.
// ---------------------------------------------------------------------------

/**
 * The room between the mark and the row's button, as the mark's own padding,
 * so a press between the two lands on the mark and no strip presses nothing.
 * It is 4 px because the row held the mark and the button 4 px apart
 * (`gap-1`) before the row form: the padding keeps the mark's circle and the
 * name where they sat, so nothing moved.
 */
const MARK_END = "pr-1";

export type MarkKind = "planned" | "eaten" | "future";

export interface StateMarkProps {
  kind: MarkKind;
  name: string;
  busy: boolean;
  /** Writes wait while the app asks the server for today. */
  held: boolean;
  /** Marks the entry eaten from the circle, or planned from the check. */
  onPress: () => void;
}

export function StateMark({ kind, name, busy, held, onPress }: StateMarkProps): ReactElement {
  const t = useTranslations("day.row");
  if (kind === "future") {
    return (
      <span
        role="img"
        aria-label={t("planned")}
        data-mark="future"
        className={`flex shrink-0 text-ink-muted ${rowEdgeStart} ${MARK_END}`}
      >
        <span className="flex size-11 items-center justify-center">
          <Icon name="circleDashed" className="size-7" strokeWidth={1.75} />
        </span>
      </span>
    );
  }
  const eaten = kind === "eaten";
  const unavailable = busy || held;
  return (
    <button
      type="button"
      data-mark={kind}
      data-row-action="mark"
      aria-label={eaten ? t("unmark", { name }) : t("mark", { name })}
      aria-disabled={unavailable || undefined}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!unavailable) onPress();
      }}
      {...rowControlProps(`${rowEdgeStart} ${MARK_END} flex text-ink aria-disabled:cursor-not-allowed`)}
    >
      <span data-mark-shape="" className={`${rowControlShape} ${rowControlWash} relative rounded-pill`}>
        {eaten ? (
          <Icon name="checkCircle" className="size-7" />
        ) : (
          <Icon name="circle" className="size-7" strokeWidth={1.75} />
        )}
        {busy && <span aria-hidden="true" className={`absolute inset-2 ${busyRing}`} />}
      </span>
    </button>
  );
}
