import { useLayoutEffect, useRef, type FocusEvent, type RefObject } from "react";

/** What a list's rows hand `useRowFocusKeeper`: where focus goes in them. */
export interface RowFocusKeeper {
  onFocus: (e: FocusEvent<HTMLElement>) => void;
  onBlur: (e: FocusEvent<HTMLElement>) => void;
}

/**
 * Keeps focus in a list whose rows a new answer can take away. A focused
 * control in a row (`<li>` holding an element with `rowAttribute`) that leaves
 * the page hands focus to the row now at its place, or to the last row, or to
 * the container's `<h2>` when no row is left. Focus that moved somewhere else
 * first is not taken back. `rows` is what the list renders: the check runs
 * after each change of it.
 */
export function useRowFocusKeeper(
  containerRef: RefObject<HTMLElement | null>,
  rowAttribute: string,
  rows: unknown,
): RowFocusKeeper {
  const focused = useRef<{ element: HTMLElement; index: number } | null>(null);
  const rowsOf = (): HTMLElement[] => [
    ...(containerRef.current?.querySelectorAll<HTMLElement>(`[${rowAttribute}]`) ?? []),
  ];
  useLayoutEffect(() => {
    const was = focused.current;
    if (was === null || was.element.isConnected) return;
    focused.current = null;
    if (document.activeElement !== document.body) return;
    const now = rowsOf();
    (now[Math.min(was.index, now.length - 1)] ?? containerRef.current?.querySelector<HTMLElement>("h2"))?.focus();
    // `rows` is the signal that the rows may have changed. The rest is read from the page.
  }, [rows]);
  return {
    onFocus: (e) => {
      const row = (e.target as HTMLElement).closest("li")?.querySelector<HTMLElement>(`[${rowAttribute}]`) ?? null;
      focused.current = row ? { element: e.target as HTMLElement, index: rowsOf().indexOf(row) } : null;
    },
    onBlur: (e) => {
      if (focused.current?.element === e.target && (e.target as HTMLElement).isConnected) focused.current = null;
    },
  };
}
