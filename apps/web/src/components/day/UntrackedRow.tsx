"use client";

import { Checkbox } from "@/components/ui/Checkbox";
import { dayUntrackedRow, listRow, rowList } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import { useId, type ReactElement } from "react";

// ---------------------------------------------------------------------------
// UntrackedRow: the one place a day is marked untracked, a checkbox row that
// closes the day's entries on every day, an empty one too. The person says
// with it that not everything is logged. The app never ticks it and never
// suggests it.
//
// It takes the form of the rows above it (`listRow`, `dayUntrackedRow`): the
// box under their marks, the words on their names' line, the whole row the
// target. Its top rule lies over the last entry's own, so the two read as
// one, and an empty day has it too.
//
// The box shows the state being set while its answer is out, so it never
// shows the old one in between. The words are the same in both states and
// the row is never dimmed, so a press moves nothing in it. A press while the
// answer is out, or while the app asks for today, does nothing, and the box
// is never disabled, so it keeps focus from the keyboard.
// ---------------------------------------------------------------------------

export interface UntrackedRowProps {
  /** The day is marked, or is being marked. */
  untracked: boolean;
  onChange: (untracked: boolean) => void;
}

export function UntrackedRow({ untracked, onChange }: UntrackedRowProps): ReactElement {
  const t = useTranslations("day.untracked");
  const id = useId();
  return (
    <div data-untracked-row="" className={`${rowList} ${listRow} -mt-px border-y border-rule`}>
      <Checkbox
        checked={untracked}
        onChange={onChange}
        aria-labelledby={`${id}-name`}
        aria-describedby={`${id}-hint`}
        rowMain
        className={dayUntrackedRow}
      >
        <span className="min-w-0 flex-1">
          <span id={`${id}-name`} className="block text-base text-ink">
            {t("label")}
          </span>
          <span id={`${id}-hint`} className="block text-sm text-ink-muted">
            {t("hint")}
          </span>
        </span>
      </Checkbox>
    </div>
  );
}
