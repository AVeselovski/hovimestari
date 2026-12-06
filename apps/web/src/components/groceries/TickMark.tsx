import { Icon } from "@/components/Icon";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// TickMark: a grocery line's tick, 24px. An open circle, or an ink check in a
// filled circle when ticked. A press waiting for the server draws the state
// it asked for in full, with a dashed ring 3px outside the circle (the
// circle's radius is 10px, the ring's outer edge 13px, so it reaches 1px past
// the mark's box and moves nothing). A waiting tick and a waiting untick look
// different. Ink
// only: a tick is not a selection, so it never takes the accent, and never a
// figure's hue.
// ---------------------------------------------------------------------------

export function TickMark({ ticked, waiting }: { ticked: boolean; waiting: boolean }): ReactElement {
  return (
    <span
      aria-hidden="true"
      data-tick-mark={ticked ? "ticked" : "open"}
      data-waiting={waiting || undefined}
      className={`relative flex size-6 shrink-0 items-center justify-center ${ticked ? "text-ink" : "text-ink-muted"}`}
    >
      {ticked ? (
        <Icon name="checkCircle" className="size-6" />
      ) : (
        <Icon name="circle" className="size-6" strokeWidth={1.75} />
      )}
      {waiting && (
        <span
          data-waiting-ring=""
          className="absolute -inset-px rounded-pill border-[1.5px] border-dashed border-ink-muted"
        />
      )}
    </span>
  );
}
