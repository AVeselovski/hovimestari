"use client";

import { Checkbox } from "@/components/ui/Checkbox";
import { touchHitArea } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import { useId, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// UntrackedDay: the one place a day is marked untracked, a checkbox and its
// words under the day's log on every day, an empty one too. The person says
// with it that not everything is logged. The app never ticks it and never
// suggests it.
//
// It is a setting of the day, not one of its entries, so it takes nothing of
// their row form: no rules, no wash, the box on the column's edge under the
// "Entries" heading, and smaller words with a semibold name.
//
// Only the box flips it. Its 44px target is a label of its own around it,
// which ends where the words start, and a press on the words does nothing.
// So the words are plain text, and the box's name and description too. They
// are not hidden from a screen reader: a finger exploring the screen has to
// find something where words are drawn.
//
// The box shows the state being set while its answer is out, so it never
// shows the old one in between. The words are the same in both states and
// nothing is dimmed, so a press moves nothing. A press while the answer is
// out, or while the app asks for today, does nothing, and the box is never
// disabled, so it keeps focus from the keyboard.
// ---------------------------------------------------------------------------

export interface UntrackedDayProps {
  /** The day is marked, or is being marked. */
  untracked: boolean;
  onChange: (untracked: boolean) => void;
}

export function UntrackedDay({ untracked, onChange }: UntrackedDayProps): ReactElement {
  const t = useTranslations("day.untracked");
  const id = useId();
  return (
    <div data-untracked-day="" className="flex items-start gap-3 text-sm">
      <label className={`${touchHitArea} flex shrink-0 cursor-pointer`}>
        <Checkbox
          checked={untracked}
          onChange={onChange}
          aria-labelledby={`${id}-name`}
          aria-describedby={`${id}-hint`}
          className="flex"
        />
      </label>
      <div className="min-w-0">
        <p id={`${id}-name`} className="font-semibold text-ink">
          {t("label")}
        </p>
        <p id={`${id}-hint`} className="text-ink-muted">
          {t("hint")}
        </p>
      </div>
    </div>
  );
}
