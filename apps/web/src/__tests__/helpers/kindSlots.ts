import { hasGlyph, kindLine, kindSlot } from "@/components/items/KindMark";
import type { ItemKind } from "@/lib/itemKind";

// ---------------------------------------------------------------------------
// The kind mark's structure in a list. Every row stands for an item, so
// every row's main control holds exactly one kind line, which names the
// row's kind. A row whose kind has a glyph holds exactly one slot, first in
// that line, hidden from assistive tech, and every marked row of the list
// draws it from one class. That is what puts every marked row's text at one
// x. A row whose kind has no glyph, a catalogue food, holds no slot element
// at all, so its line starts where its row's text does. jsdom lays nothing
// out: the x itself is measured in a real browser.
// ---------------------------------------------------------------------------

const tokens = (el: Element): string[] => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

/** Each top-level row's kind, in order, after checking each row's slot, or its lack of one, by the rule above. */
export function expectKindSlots(list: HTMLElement): string[] {
  const rows = [...list.querySelectorAll<HTMLElement>("li")].filter((li) => li.parentElement?.closest("li") === null);
  expect(rows.length).toBeGreaterThan(0);
  const classes = new Set<string>();
  const kinds: string[] = [];
  for (const row of rows) {
    const lines = row.querySelectorAll<HTMLElement>("[data-kind-line]");
    expect(lines).toHaveLength(1);
    const line = lines[0]!;
    // Inside the row's main control.
    expect(row.querySelector("[data-row-main]")?.contains(line)).toBe(true);
    expect(tokens(line)).toEqual(expect.arrayContaining(kindLine.split(" ")));
    const kind = line.getAttribute("data-kind-line") as ItemKind;
    const slots = row.querySelectorAll<HTMLElement>("[data-kind-slot]");
    if (hasGlyph(kind)) {
      expect(slots).toHaveLength(1);
      const slot = slots[0]!;
      // First in its line, of the row's kind, hidden from assistive tech.
      expect(line.firstElementChild).toBe(slot);
      expect(slot).toHaveAttribute("data-kind-slot", kind);
      expect(slot).toHaveAttribute("aria-hidden", "true");
      expect(tokens(slot).sort()).toEqual(kindSlot.split(" ").sort());
      classes.add(slot.className);
    } else {
      // No slot at all: the line holds its text alone.
      expect(slots).toHaveLength(0);
      expect(line.children).toHaveLength(1);
    }
    kinds.push(kind);
  }
  expect(classes.size).toBeLessThanOrEqual(1);
  return kinds;
}

/**
 * An element's text as the screen shows it around the kind: without the kind
 * word that is only heard (`KindWord`). For helpers that read a row's words.
 */
export function shownText(el: Element | null | undefined): string {
  if (!el) return "";
  const copy = el.cloneNode(true) as Element;
  for (const word of copy.querySelectorAll("[data-kind-word]")) word.remove();
  return copy.textContent ?? "";
}
