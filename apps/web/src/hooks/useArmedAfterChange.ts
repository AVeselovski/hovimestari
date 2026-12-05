import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ARM_DELAY_MS, useHeldPresses, type PressCaptureProps } from "./usePressGuard";

export interface ArmedAfterChange {
  /** True while presses count. */
  armed: boolean;
  /** A press that changes what the rows show was made: no press counts until the rows for the next key are at rest. */
  disarm: () => void;
  /** The change ended without changing the key (it failed, sent nothing or changed nothing): presses count at once. */
  release: () => void;
  /** Props for the container whose presses wait: a click that does not count is stopped before it reaches a control. */
  guardProps: PressCaptureProps & { "data-press-guard": "waiting" | "armed" };
}

/**
 * Keeps a list that reorders after a press from taking a press aimed at what
 * was there a moment before. The Day tab's "From your library" uses it: a
 * press on "+" adds an entry, the entries grow by one row above the list,
 * and the list that follows is in a new order.
 *
 * - It disarms on `disarm()`, and whenever `key` changes. The caller's key is
 *   what the rows show: the planned reading and the order of the rows, and
 *   for the Day tab a count of its answered adds, so every add ends. It
 *   changes when a row moves or goes, and not when an answer only changes a
 *   row's figures or adds rows after the last one. So a read that moves
 *   nothing, such as the one when the page is shown again, takes no press
 *   away at the moment a person is most likely to tap. (N1 keyed it on the
 *   time of the list's answer, which disarmed on every read.)
 * - It stays disarmed while `waiting`: the rows on screen are not yet the
 *   ones for the current key, and the answer that brings them is on its way.
 *   The caller must stop waiting when that read ends, even when it fails.
 * - It arms `ARM_DELAY_MS` after the rows for the current key have rendered,
 *   timed from the commit that shows them, and once it is not waiting. When
 *   the wait ends after the delay has run, it arms in that render: the rows
 *   for the key were already at rest.
 * - It starts armed when `atRest` on its first render: the rows it opens with
 *   are already the ones for the key, read before it mounted, so nothing
 *   moved under a finger. A first render without them, and every later change
 *   of key, waits for the delay.
 * - It arms at once on `release()`, for a change that ends without a new key:
 *   a failure, an add that sent nothing, or a replay.
 * - It works at every width, unlike a sheet's entry guard: rows that reorder
 *   under a mouse matter on a desktop too, and the delay is short.
 *
 * The press rule is `useHeldPresses`'s: a press that started while disarmed
 * does not count either, even if it ends armed. Nothing here changes how the
 * rows look.
 */
export function useArmedAfterChange(key: string, waiting = false, atRest = false): ArmedAfterChange {
  // The key whose rows have been at rest for the delay. Null until the first one has, unless they were at mount.
  const [restedKey, setRestedKey] = useState<string | null>(atRest ? key : null);
  const [pressed, setPressed] = useState(false);
  // State set during render, so the render that shows a new key's rows is the one that stops the presses.
  const [seenKey, setSeenKey] = useState(key);
  if (key !== seenKey) {
    setSeenKey(key);
    setPressed(false);
  }
  const keyRef = useRef(key);
  useLayoutEffect(() => {
    keyRef.current = key;
  }, [key]);

  useEffect(() => {
    const timer = setTimeout(() => setRestedKey(key), ARM_DELAY_MS);
    return () => clearTimeout(timer);
  }, [key]);

  const armed = !waiting && !pressed && restedKey === key;
  const presses = useHeldPresses(!armed);
  const disarm = useCallback(() => setPressed(true), []);
  const release = useCallback(() => {
    setPressed(false);
    setRestedKey(keyRef.current);
  }, []);

  return {
    armed,
    disarm,
    release,
    guardProps: { ...presses.guardProps, "data-press-guard": armed ? "armed" : "waiting" },
  };
}
