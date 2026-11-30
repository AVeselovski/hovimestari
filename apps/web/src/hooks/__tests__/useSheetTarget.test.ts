import { act, renderHook } from "@testing-library/react";
import { useSheetTarget } from "../useSheetTarget";

describe("useSheetTarget", () => {
  it("opens once for a double tap: the second open keeps the first open's key and opener", () => {
    const { result } = renderHook(() => useSheetTarget());
    const first = document.createElement("button");
    const second = document.createElement("button");
    act(() => result.current.open(first));
    const opened = result.current.shown;
    act(() => result.current.open(second));
    expect(result.current.shown).toBe(opened);
    expect(result.current.shown?.opener).toBe(first);
  });

  it("keeps what it showed while the sheet slides out, and gives the next open a fresh key", () => {
    const { result } = renderHook(() => useSheetTarget());
    act(() => result.current.open(null));
    const opened = result.current.shown!;
    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
    expect(result.current.shown).toBe(opened);
    act(() => result.current.open(null));
    expect(result.current.isOpen).toBe(true);
    expect(result.current.shown!.key).not.toBe(opened.key);
  });
});

describe("useSheetTarget with a value", () => {
  it("keeps the value of the open it shows, also while it slides out, and a double tap keeps the first", () => {
    const { result } = renderHook(() => useSheetTarget<{ foodId: string }>());
    act(() => result.current.open(null, { foodId: "a" }));
    act(() => result.current.open(null, { foodId: "b" }));
    expect(result.current.shown?.value).toEqual({ foodId: "a" });
    act(() => result.current.close());
    expect(result.current.isOpen).toBe(false);
    expect(result.current.shown?.value).toEqual({ foodId: "a" });
    act(() => result.current.open(null, { foodId: "b" }));
    expect(result.current.shown?.value).toEqual({ foodId: "b" });
  });
});

describe("useSheetTarget across sheets", () => {
  it("never gives two sheets the same key, so sibling sheets keyed by their open stay apart", () => {
    const { result } = renderHook(() => ({ a: useSheetTarget(), b: useSheetTarget<{ id: string }>() }));
    act(() => result.current.a.open(null));
    act(() => result.current.b.open(null, { id: "x" }));
    expect(result.current.a.shown!.key).not.toBe(result.current.b.shown!.key);
  });

  it("keeps the key of a closed sheet's last open, and no other sheet's open takes it", () => {
    const { result } = renderHook(() => ({ create: useSheetTarget(), activity: useSheetTarget<{ id: string }>() }));
    act(() => result.current.create.open(null));
    const created = result.current.create.shown!.key;
    act(() => result.current.create.close());
    act(() => result.current.activity.open(null, { id: "x" }));
    expect(result.current.create.isOpen).toBe(false);
    expect(result.current.create.shown!.key).toBe(created);
    expect(result.current.activity.shown!.key).not.toBe(created);
  });

  it("gives sheets in separate components keys no other holds", () => {
    const first = renderHook(() => useSheetTarget());
    const second = renderHook(() => useSheetTarget());
    act(() => first.result.current.open(null));
    act(() => second.result.current.open(null));
    expect(first.result.current.shown!.key).not.toBe(second.result.current.shown!.key);
  });
});
