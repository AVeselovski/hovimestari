import { useCallback, useLayoutEffect, useState } from "react";

// ---------------------------------------------------------------------------
// useScrollHold: keeps a scrolled container still when its content shrinks.
//
// Scrolled to the end of a form, a field that goes away makes the content
// shorter, so the browser pulls the scroll position back by the same amount
// and everything still on screen slides down. This hook keeps that space as
// a blank reserve at the very end instead, so nothing on screen moves. The
// reserve shrinks again as the reader scrolls back up, by exactly what
// leaves the view, so taking it back moves nothing either, and content that
// grows takes its place first.
//
// A sheet's body uses it for a form's fields (BottomSheet), and the Day tab
// for its page, from a press on Untracked day.
//
// The container's own height must be fixed, never set by what is in it: the
// reserve is measured against it, and a container that grew with its reserve
// would answer a different height each time. `<main>` has the screen's, and a
// sheet that holds its scroll is `size="tall"`.
//
// The container holds two blocks this hook finds by attribute, anywhere
// inside it: the content (`data-scroll-hold-content`) and, right after it, an
// empty block (`data-scroll-hold-reserve`) whose height is the reserve. They
// may be one column of two, as on the Day tab from `lg`, where the reserve
// also keeps the room the summary beside it stays in.
//
// A resize observer on the content does the work: it runs after layout and
// before paint, so the restored position is the only one painted. A scroll
// event that lands first, from the browser's own pull-back, is recognised by
// the content having shrunk since it was last measured, and handled the same
// way.
// ---------------------------------------------------------------------------

/** A callback ref for the scrolling container. */
export type ScrollHoldRef = (el: HTMLElement | null) => void;

export function useScrollHold(enabled: boolean): ScrollHoldRef {
  const [container, setContainer] = useState<HTMLElement | null>(null);
  const ref = useCallback((el: HTMLElement | null) => setContainer(el), []);

  useLayoutEffect(() => {
    if (!enabled || !container) return;
    const content = container.querySelector<HTMLElement>("[data-scroll-hold-content]");
    const spacer = container.querySelector<HTMLElement>("[data-scroll-hold-reserve]");
    if (!content || !spacer) return;
    const body = container;
    const reserveEl = spacer;
    const contentEl = content;

    let reserve = 0;
    let lastTop = body.scrollTop;
    let lastHeight = contentEl.offsetHeight;

    function setReserve(px: number) {
      const next = Math.max(0, Math.round(px));
      if (next === reserve) return;
      reserve = next;
      reserveEl.style.height = next > 0 ? `${next}px` : "";
    }

    // How far the view reaches past the content's own end.
    const overhang = (top: number) => top + body.clientHeight - (body.scrollHeight - reserve);

    function onContentResize() {
      const height = contentEl.offsetHeight;
      const shrank = height < lastHeight;
      lastHeight = height;
      if (shrank) {
        // Keep the bottom of what was in view reachable, then go back there.
        // `scrollHeight` never reads less than the view's own height, or than a taller column beside the content, so
        // short content reads too tall. With a view's worth of reserve in place it reads true. Nothing paints in between.
        setReserve(body.clientHeight);
        setReserve(overhang(lastTop));
        if (body.scrollTop !== lastTop) body.scrollTop = lastTop;
      } else {
        // Grown content covers the reserve first.
        setReserve(Math.min(reserve, overhang(body.scrollTop)));
      }
      lastTop = body.scrollTop;
    }

    function onScroll() {
      if (contentEl.offsetHeight < lastHeight) {
        onContentResize();
        return;
      }
      if (reserve > 0) setReserve(Math.min(reserve, overhang(body.scrollTop)));
      lastTop = body.scrollTop;
    }

    const observer = new ResizeObserver(onContentResize);
    observer.observe(contentEl);
    body.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      observer.disconnect();
      body.removeEventListener("scroll", onScroll);
      reserveEl.style.height = "";
    };
  }, [enabled, container]);

  return ref;
}
