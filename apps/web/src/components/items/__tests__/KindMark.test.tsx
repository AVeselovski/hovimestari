import { ICONS } from "@/components/Icon";
import type { ItemKind } from "@/lib/itemKind";
import { render, renderHook } from "@testing-library/react";
import { KindLabel, KindLine, KindMark, KindWord, hasGlyph, useKindWord } from "../KindMark";

// ---------------------------------------------------------------------------
// Which glyph each kind draws, and which kinds a row says aloud. The slot and
// the legend draw the same glyph, read from one table: a recipe the pot, a
// saved meal the fork and knife, an own food the person, a Fineli food the
// database, an Open Food Facts product the barcode, an estimate "≈", and the
// unmarked catalogue food of the Day tab nothing: no slot at all. Each glyph is checked by its
// drawn path, so a swap between two kinds fails here.
// ---------------------------------------------------------------------------

const DRAWN: [ItemKind, string][] = [
  ["recipe", ICONS.kindRecipe],
  ["meal", ICONS.kindMeal],
  ["ownFood", ICONS.kindOwnFood],
  ["fineliFood", ICONS.kindFineliFood],
  ["offFood", ICONS.kindOffFood],
];

const pathOf = (el: Element): string | null | undefined => el.querySelector("svg path")?.getAttribute("d");

describe("KindMark", () => {
  it.each(DRAWN)("draws the %s glyph by its own path, in the slot and in the legend", (kind, path) => {
    const { container } = render(
      <>
        <KindMark kind={kind} />
        <KindLabel kind={kind}>Word</KindLabel>
      </>,
    );
    expect(pathOf(container.querySelector(`[data-kind-slot="${kind}"]`)!)).toBe(path);
    expect(pathOf(container.querySelector(`[data-kind-label="${kind}"]`)!)).toBe(path);
    // No other kind's glyph.
    for (const [, other] of DRAWN.filter(([k]) => k !== kind)) expect(path).not.toBe(other);
    expect(hasGlyph(kind)).toBe(true);
  });

  it.each(DRAWN)("draws the %s glyph in muted ink, never in a hue or the accent", (kind) => {
    const { container } = render(<KindMark kind={kind} />);
    const slot = container.querySelector(`[data-kind-slot="${kind}"]`)!;
    expect(slot.className.split(/\s+/).filter((c) => c.startsWith("text-"))).toEqual(["text-ink-muted"]);
    expect(slot.querySelector("svg")!.getAttribute("stroke")).toBe("currentColor");
  });

  it("draws ≈ in the mono face for an estimate, and no icon", () => {
    const { container } = render(<KindMark kind="estimate" />);
    const slot = container.querySelector('[data-kind-slot="estimate"]')!;
    expect(slot.querySelector("svg")).toBeNull();
    expect(slot.textContent).toBe("≈");
    expect(slot.firstElementChild!.className.split(/\s+/)).toContain("font-mono");
    expect(hasGlyph("estimate")).toBe(true);
  });

  it("draws no slot and no gap for a catalogue food, and its legend a word alone", () => {
    const { container } = render(
      <>
        <KindMark kind="food" />
        <KindLine kind="food">250 g</KindLine>
        <KindLabel kind="food">Food</KindLabel>
      </>,
    );
    expect(container.querySelector("[data-kind-slot]")).toBeNull();
    // The line holds its text alone, so no gap is drawn before it.
    const line = container.querySelector('[data-kind-line="food"]')!;
    expect(line.children).toHaveLength(1);
    expect(line.firstElementChild).toHaveTextContent("250 g");
    expect(container.querySelector('[data-kind-label="food"] [aria-hidden]')).toBeNull();
    expect(hasGlyph("food")).toBe(false);
  });
});

describe("KindLabel with an icon of its own", () => {
  it("draws the icon it is given, the apple for Foods, and no kind's glyph", () => {
    const { container } = render(<KindLabel icon="foods">Foods</KindLabel>);
    const label = container.querySelector<HTMLElement>('[data-kind-label="foods"]')!;
    expect(label).toHaveTextContent(/^Foods$/);
    expect(pathOf(label)).toBe(ICONS.foods);
    for (const [, path] of DRAWN) expect(ICONS.foods).not.toBe(path);
    expect(label.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });
});

describe("The kind, spoken", () => {
  it.each([
    ["recipe", "Recipe"],
    ["meal", "Saved meal"],
    ["ownFood", "Your food"],
    ["fineliFood", "Fineli food"],
    ["offFood", "Open Food Facts product"],
  ] as const)("says a %s between commas after the name, and gives its word to a sentence", (kind, word) => {
    const { container } = render(<KindWord kind={kind} />);
    expect(container.textContent).toBe(`, ${word},`);
    expect(renderHook(() => useKindWord(kind)).result.current).toBe(word);
  });

  it.each(["food", "estimate"] as const)("says nothing for a %s", (kind) => {
    const { container } = render(<KindWord kind={kind} />);
    expect(container.textContent).toBe("");
    expect(renderHook(() => useKindWord(kind)).result.current).toBe("");
  });
});
