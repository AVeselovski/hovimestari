import { act, renderHook } from "@testing-library/react";
import { useHeldMembership } from "../useHeldMembership";

// ---------------------------------------------------------------------------
// The hold behind a row's star: while the key holds, rows keep their order,
// a row whose star was pressed stays drawn from its record when the list
// drops it, any other row that leaves goes, a new row joins at the end, and
// a new key or `forget` lets go.
// ---------------------------------------------------------------------------

interface Item {
  id: string;
  name: string;
  favourite: boolean;
}
const idOf = (item: Item): string => item.id;
const item = (id: string, favourite = true): Item => ({ id, name: id.toUpperCase(), favourite });
const favouritesOf = (items: Item[]): Item[] => items.filter((i) => i.favourite);

function setup(initial: Item[] | undefined, key = "favourites") {
  return renderHook(({ items, k }: { items: Item[] | undefined; k: string }) => useHeldMembership(items, idOf, k), {
    initialProps: { items: initial, k: key },
  });
}

const shown = (rows: readonly Item[] | undefined): string[] | undefined =>
  rows?.map((r) => `${r.id}${r.favourite ? "*" : ""}`);

describe("useHeldMembership", () => {
  it("is undefined until the items are, then shows them", () => {
    const hook = setup(undefined);
    expect(hook.result.current.rows).toBeUndefined();
    hook.rerender({ items: [item("a"), item("b")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b*"]);
  });

  it("keeps a row whose star was pressed, in its place and drawn as the press left it, when the list drops it", () => {
    const all = [item("a"), item("b"), item("c")];
    const hook = setup(favouritesOf(all));
    act(() => hook.result.current.pressed({ ...all[1]!, favourite: false }));
    // The cache takes the mark off and the filtered list drops the row: the read that follows answers the same.
    const after = [all[0]!, { ...all[1]!, favourite: false }, all[2]!];
    hook.rerender({ items: favouritesOf(after), k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b", "c*"]);
    hook.rerender({ items: favouritesOf(after).slice(), k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b", "c*"]);
  });

  it("draws a pressed row from the items while they hold it, so a write put back shows its star again", () => {
    const hook = setup([item("a"), item("b")]);
    act(() => hook.result.current.pressed({ ...item("b"), favourite: false }));
    hook.rerender({ items: [item("a")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b"]);
    // The write failed: the cache marks it again, and the list holds it.
    hook.rerender({ items: [item("a"), item("b")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b*"]);
  });

  it("lets go of a row that leaves without a press of its star", () => {
    const hook = setup([item("a"), item("b"), item("c")]);
    hook.rerender({ items: [item("a"), item("c")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "c*"]);
  });

  it("puts a row new to the items at the end, so nothing above it moves", () => {
    const hook = setup([item("b"), item("c")]);
    hook.rerender({ items: [item("a"), item("b"), item("c")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["b*", "c*", "a*"]);
  });

  it("keeps the shown order when the items come in another", () => {
    const hook = setup([item("a"), item("b"), item("c")]);
    hook.rerender({ items: [item("c"), item("a"), item("b", false)], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b", "c*"]);
  });

  it("shows the items as they are when the key changes, and lets the records go", () => {
    const hook = setup([item("a"), item("b")]);
    act(() => hook.result.current.pressed({ ...item("b"), favourite: false }));
    hook.rerender({ items: [item("a")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b"]);
    hook.rerender({ items: [item("a")], k: "favourites, eggs" });
    expect(shown(hook.result.current.rows)).toEqual(["a*"]);
    // Back to the first key: the record went with the change, so the row stays gone.
    hook.rerender({ items: [item("a")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*"]);
  });

  it("holds no record from before a key change, so a row shown under the new key leaves when the list drops it", () => {
    const hook = setup([item("a"), item("b")]);
    act(() => hook.result.current.pressed({ ...item("b"), favourite: false }));
    hook.rerender({ items: [item("a"), item("b")], k: "all" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b*"]);
    hook.rerender({ items: [item("a")], k: "all" });
    expect(shown(hook.result.current.rows)).toEqual(["a*"]);
  });

  it("lets a held row go once its record is forgotten", () => {
    const hook = setup([item("a"), item("b")]);
    act(() => hook.result.current.pressed({ ...item("b"), favourite: false }));
    hook.rerender({ items: [item("a")], k: "favourites" });
    expect(shown(hook.result.current.rows)).toEqual(["a*", "b"]);
    act(() => hook.result.current.forget("b"));
    expect(shown(hook.result.current.rows)).toEqual(["a*"]);
  });

  it("starts over on a fresh mount, as when the tab is left and opened again", () => {
    const first = setup([item("a"), item("b")]);
    act(() => first.result.current.pressed({ ...item("b"), favourite: false }));
    first.unmount();
    const again = setup([item("a")]);
    expect(shown(again.result.current.rows)).toEqual(["a*"]);
  });
});
