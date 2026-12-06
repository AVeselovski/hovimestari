"use client";

import { Icon } from "@/components/Icon";
import { busyRing, rowControlProps, rowControlShape, rowEdgeEnd } from "@/components/ui/styles";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// LogAgainButton: the "+" at the end of a recent or favourite row, which logs
// the item again with its last amount in one press. A 44 px button of its
// own, beside the row's button, never inside it. While its add runs a busy
// ring turns inside the same box, and while any add runs, or the app asks
// for today, every "+" ignores a press (`aria-disabled`, never `disabled`,
// so focus stays on it).
//
// It is the last control in its row: its box grows into the gutter by the
// row's edge (`rowEdgeEnd`), so a press there lands on it, and the 44 px
// circle inside it (`rowControlShape`) is what a press, hover or focus draws
// on. A press on it
// never washes the row.
// ---------------------------------------------------------------------------

export interface LogAgainButtonProps {
  /** "Log Rahka again, 200 g", or "Plan Rahka, 200 g" on a future day. */
  label: string;
  /** This button's add is on its way. */
  busy: boolean;
  /** A press does nothing: another add runs, or writes wait. */
  unavailable: boolean;
  onPress: () => void;
}

/**
 * The "+" circle: the row's control shape (`rowControlShape`), with its own
 * fill. The field's edge on the raised surface, the plain surface while
 * pressed or hovered.
 */
const againShape = `${rowControlShape} relative rounded-pill border border-field-rule bg-surface-raised control-press:bg-surface control-hover:bg-surface`;

export function LogAgainButton({ label, busy, unavailable, onPress }: LogAgainButtonProps): ReactElement {
  const off = busy || unavailable;
  return (
    <button
      type="button"
      data-log-again=""
      aria-label={label}
      aria-disabled={off || undefined}
      aria-busy={busy || undefined}
      onClick={() => {
        if (!off) onPress();
      }}
      // pl-2: the row held the body and "+" 8 px apart (`gap-2`) before the row form. As "+"'s own padding
      // it keeps the circle where it sat, so nothing moved, and a press between the two lands on "+".
      {...rowControlProps(
        `${rowEdgeEnd} flex pl-2 text-ink aria-disabled:cursor-not-allowed ${busy ? "" : "aria-disabled:opacity-60"}`,
      )}
    >
      <span data-again-shape="" className={againShape}>
        <Icon name="plus" className="size-5" strokeWidth={2} />
        {busy && <span aria-hidden="true" className={`absolute -inset-px ${busyRing}`} />}
      </span>
    </button>
  );
}
