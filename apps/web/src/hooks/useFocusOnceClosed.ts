import { restoreFocus } from "@/lib/lastInputModality";
import { useCallback, useEffect, useRef, type RefObject } from "react";

/**
 * Focus for a sheet whose opener leaves the page with what the sheet did,
 * such as Choose days once the first list is saved. `arm(target)` names the
 * control that takes focus instead. Once the sheet is closed and the control
 * is on the page, focus lands on it, once.
 */
export function useFocusOnceClosed(isOpen: boolean): (target: RefObject<HTMLElement | null>) => void {
  const armed = useRef<RefObject<HTMLElement | null> | null>(null);
  useEffect(() => {
    const target = armed.current?.current;
    if (isOpen || !target) return;
    armed.current = null;
    restoreFocus(target);
  });
  return useCallback((target: RefObject<HTMLElement | null>) => {
    armed.current = target;
  }, []);
}
