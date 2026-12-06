import { clockFrom } from "@/__tests__/helpers/clock";
import { expectKindSlots } from "@/__tests__/helpers/kindSlots";
import type { Entry } from "@hovimestari/types";
import { render, screen, within } from "@testing-library/react";
import { EntryList } from "../EntryList";
import {
  TODAY,
  dayOf,
  estimateEntry,
  fakeEntryActions,
  foodEntry,
  mealEntry,
  portionEntry,
  recipeEntry,
} from "./support";

// ---------------------------------------------------------------------------
// What kind a Day row is: the kind mark at the start of its amount line.
// jsdom lays nothing out, so this pins the structure that puts every marked
// line at one x (one slot of one class per marked row) and what each kind
// shows and says. The x itself is measured in a real browser.
// ---------------------------------------------------------------------------

const BASIS = { energyKcal: 412.6, proteinG: 31.24, carbsG: 30.1, fatG: 14.2 };
const COOK = { id: "00000000-0000-4000-9000-00000000c00c", date: TODAY, servings: 3 };

function fiveKinds(): Entry[] {
  return dayOf([
    recipeEntry("Shakshuka", 1, BASIS),
    mealEntry("Burrito bowl", 1, BASIS),
    foodEntry("Oma rahka", 250, { food: { id: "own-1", source: "user", retired: false, deleted: false } }),
    portionEntry("Ruisleipä", 2, 55, { id: "p1", name: "Medium piece" }),
    foodEntry("Skyr", 150, { food: { id: "off-1", source: "open_food_facts", retired: false, deleted: false } }),
    estimateEntry("Lunch out", BASIS),
  ]).entries;
}

function renderList(entries: Entry[]) {
  return render(
    <EntryList entries={entries} when="today" actions={fakeEntryActions()} onOpen={jest.fn()} onCopy={jest.fn()} />,
  );
}

const rowOf = (name: string) => screen.getByText(name).closest("li")!;
const slotOf = (name: string) => rowOf(name).querySelector<HTMLElement>("[data-kind-slot]")!;
const lineOf = (name: string) => rowOf(name).querySelector<HTMLElement>("[data-kind-line]")!;

describe("EntryList, what kind a row is", () => {
  beforeEach(() => clockFrom(`${TODAY}T12:00:00Z`));
  afterEach(() => jest.restoreAllMocks());

  it("starts every marked amount line with one slot of one class, and a catalogue food's with none", () => {
    renderList(fiveKinds());
    const list = document.querySelector<HTMLElement>("ul")!;
    expect(expectKindSlots(list)).toEqual(["recipe", "meal", "ownFood", "food", "food", "estimate"]);
  });

  it("draws a glyph for a recipe, a saved meal and an own food, and says the kind after the name", () => {
    renderList(fiveKinds());
    for (const [name, word] of [
      ["Shakshuka", "Recipe"],
      ["Burrito bowl", "Saved meal"],
      ["Oma rahka", "Your food"],
    ]) {
      expect(slotOf(name!).querySelector("svg")).not.toBeNull();
      // The kind between commas, so "Shakshuka" is heard as the name and "Recipe" as what it is. The space
      // before the first comma is the name's own block, which a browser's name joins with a space as well.
      const main = within(rowOf(name!)).getByRole("button", { name: new RegExp(`^${name} , ${word}, `) });
      expect(main).toBeInTheDocument();
    }
  });

  it("draws no slot and says no kind for a catalogue food, so its line starts where its name does", () => {
    renderList(fiveKinds());
    for (const name of ["Ruisleipä", "Skyr"]) {
      expect(rowOf(name).querySelector("[data-kind-slot]")).toBeNull();
      expect(lineOf(name).children).toHaveLength(1);
      expect(rowOf(name).querySelector("[data-kind-word]")).toBeNull();
    }
    // The longest amount line is the line's only child.
    expect(lineOf("Ruisleipä").firstElementChild).toHaveTextContent("2 × Medium piece · 110 g");
  });

  it("puts ≈ in an estimate's slot and before both figures, and says no kind, since its line says Estimate", () => {
    renderList(fiveKinds());
    const slot = slotOf("Lunch out");
    expect(slot.textContent).toBe("≈");
    expect(slot.firstElementChild!.className.split(" ")).toContain("font-mono");
    expect(slot.nextElementSibling).toHaveTextContent("Estimate");
    const row = rowOf("Lunch out");
    expect(row.querySelector("[data-kind-word]")).toBeNull();
    // Once in the slot, once before each figure.
    expect(row.textContent!.match(/≈/g)).toHaveLength(3);
    const main = row.querySelector<HTMLElement>("[data-row-main]")!;
    expect(main).not.toHaveAccessibleName(/Recipe|Saved meal|Your food/);
    // The slot's ≈ is not heard: the name runs from the name straight to the amount line.
    expect(main).toHaveAccessibleName(/^Lunch out Estimate estimated/);
  });

  it("keeps a changed batch's mark whole and free to wrap behind the slot", () => {
    renderList(dayOf([recipeEntry("Shakshuka", 1, BASIS, { cook: { ...COOK, differs: true } })]).entries);
    const text = slotOf("Shakshuka").nextElementSibling as HTMLElement;
    expect(text).toBe(rowOf("Shakshuka").querySelector("[data-kind-line] > :last-child"));
    expect(text.textContent).toBe("1 serving · batch with changes");
    // The slot is its own flex item: the text beside it may wrap, and nothing up to the row forbids it.
    for (let el: HTMLElement | null = text; el && el.tagName !== "LI"; el = el.parentElement) {
      expect(el.className.split(/\s+/)).not.toContain("truncate");
      expect(el.className.split(/\s+/)).not.toContain("whitespace-nowrap");
    }
    expect(text.querySelector("[data-batch-mark]")!.className.split(" ")).toContain("whitespace-nowrap");
  });

  it("keeps the same slot through a mark: eaten and planned rows are one structure", () => {
    const planned = fiveKinds().map((e) => ({ ...e, status: "planned" as const }));
    const view = renderList(planned);
    // Each row's slot, or that it has none, read per row.
    const slots = (): string[] =>
      [...document.querySelectorAll("[data-kind-line]")].map(
        (l) => l.querySelector("[data-kind-slot]")?.outerHTML ?? "none",
      );
    const before = slots();
    expect(before.filter((s) => s === "none")).toHaveLength(2);
    view.rerender(
      <EntryList
        entries={planned.map((e) => ({ ...e, status: "eaten" as const }))}
        when="today"
        actions={fakeEntryActions()}
        onOpen={jest.fn()}
        onCopy={jest.fn()}
      />,
    );
    expect(slots()).toEqual(before);
  });
});
