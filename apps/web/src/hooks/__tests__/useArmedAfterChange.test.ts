import { act, renderHook } from "@testing-library/react";
import { useArmedAfterChange } from "../useArmedAfterChange";
import { ARM_DELAY_MS } from "../usePressGuard";

// The guard of a list that reorders after a press: it takes no press from the
// press, from a new key or while the answer for the key is on its way, until
// the rows for the key have been at rest for the delay. Rows already at rest
// when it mounts, read before it, take presses at once.
describe("useArmedAfterChange", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  const render = (key: string, waiting = false, atRest = false) =>
    renderHook(({ k, w }: { k: string; w: boolean }) => useArmedAfterChange(k, w, atRest), {
      initialProps: { k: key, w: waiting },
    });

  it("starts armed when its first rows are already at rest, and waits the delay for the next key", () => {
    const { result, rerender } = render("a", false, true);
    expect(result.current.armed).toBe(true);
    rerender({ k: "b", w: false });
    expect(result.current.armed).toBe(false);
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    expect(result.current.armed).toBe(true);
  });

  it("arms the delay after the first rows render, and not before, when they were not at rest", () => {
    const { result } = render("a");
    expect(result.current.guardProps["data-press-guard"]).toBe("waiting");
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS - 1));
    expect(result.current.armed).toBe(false);
    act(() => jest.advanceTimersByTime(1));
    expect(result.current.armed).toBe(true);
    expect(result.current.guardProps["data-press-guard"]).toBe("armed");
  });

  it("disarms on a press and stays so until the key changes and the delay passes again", () => {
    const { result, rerender } = render("a");
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    act(() => result.current.disarm());
    expect(result.current.armed).toBe(false);
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS * 4));
    expect(result.current.armed).toBe(false);
    rerender({ k: "b", w: false });
    expect(result.current.armed).toBe(false);
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    expect(result.current.armed).toBe(true);
  });

  it("disarms when the key changes, with no press", () => {
    const { result, rerender } = render("a");
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    rerender({ k: "b", w: false });
    expect(result.current.armed).toBe(false);
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    expect(result.current.armed).toBe(true);
  });

  it("arms at once on release, for a change that ends with the same key", () => {
    const { result } = render("a");
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    act(() => result.current.disarm());
    act(() => result.current.release());
    expect(result.current.armed).toBe(true);
  });

  it("stays disarmed while waiting, past the delay, and arms once the wait ends", () => {
    const { result, rerender } = render("a");
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    rerender({ k: "b", w: true });
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS * 4));
    expect(result.current.armed).toBe(false);
    rerender({ k: "b", w: false });
    expect(result.current.armed).toBe(true);
  });

  it("stops a click while disarmed, and lets one through once armed", () => {
    const click = () => ({ preventDefault: jest.fn(), stopPropagation: jest.fn(), detail: 1 });
    const { result } = render("a");
    const early = click();
    result.current.guardProps.onPointerDownCapture();
    result.current.guardProps.onClickCapture(early);
    expect(early.stopPropagation).toHaveBeenCalled();
    act(() => jest.advanceTimersByTime(ARM_DELAY_MS));
    const late = click();
    result.current.guardProps.onPointerDownCapture();
    result.current.guardProps.onClickCapture(late);
    expect(late.stopPropagation).not.toHaveBeenCalled();
  });
});
