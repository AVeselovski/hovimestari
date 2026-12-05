"use client";

import { Icon } from "@/components/Icon";
import { busyRing, focusRing } from "@/components/ui/styles";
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
// ---------------------------------------------------------------------------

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
        className="flex size-11 items-center justify-center text-ink-muted"
      >
        <Icon name="circleDashed" className="size-7" strokeWidth={1.75} />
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
      className={`relative flex size-11 shrink-0 items-center justify-center rounded-pill text-ink hover:bg-surface-raised active:bg-surface-raised aria-disabled:cursor-not-allowed ${focusRing}`}
    >
      {eaten ? (
        <Icon name="checkCircle" className="size-7" />
      ) : (
        <Icon name="circle" className="size-7" strokeWidth={1.75} />
      )}
      {busy && <span aria-hidden="true" className={`absolute inset-2 ${busyRing}`} />}
    </button>
  );
}
