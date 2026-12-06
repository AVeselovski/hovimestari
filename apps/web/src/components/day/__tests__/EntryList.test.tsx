import { clockFrom } from "@/__tests__/helpers/clock";
import { expectRowList } from "@/__tests__/helpers/rowForm";
import { LogAgainButton } from "@/components/log/LogAgainButton";
import { dayEntriesActions, listRow, rowControlShape, rowControlWash, rowList } from "@/components/ui/styles";
import type { EntryActions } from "@/hooks/useEntryActions";
import type { Entry } from "@hovimestari/types";
import { fireEvent, render, screen } from "@testing-library/react";
import { EntryList, type DayWhen } from "../EntryList";
import { EntryRow } from "../EntryRow";
import { TODAY, dayOf, fakeEntryActions, foodEntry, recipeEntry } from "./support";

// ---------------------------------------------------------------------------
// The "Entries" row's actions: Mark all eaten and Copy. Copy must not move
// when Mark all eaten leaves, so it is the last control of one group that
// sits at the row's end. jsdom lays nothing out, so this pins the structure
// that keeps its place: the same node, last in the same group, at the end of
// a `justify-between` row. The x itself is measured in a real browser.
// ---------------------------------------------------------------------------

const head = () => document.querySelector<HTMLElement>("[data-entries-head]")!;
const copy = () => screen.getByRole("button", { name: "Copy" });
const tokens = (el: Element) => el.className.split(/\s+/);

function list(entries: Entry[], overrides: { when?: DayWhen | null; actions?: EntryActions; onCopy?: jest.Mock } = {}) {
  return (
    <EntryList
      entries={entries}
      when={overrides.when === undefined ? "today" : overrides.when}
      actions={overrides.actions ?? fakeEntryActions()}
      onOpen={jest.fn()}
      onCopy={overrides.onCopy ?? jest.fn()}
    />
  );
}

describe("EntryList, Copy", () => {
  it("stays the same node, last in the group at the row's end, before and after Mark all eaten leaves", () => {
    const planned = [foodEntry("Oats", 80, { status: "planned" }), foodEntry("Quark", 250, { status: "planned" })];
    const { rerender } = render(list(planned));
    const before = copy();
    const group = before.parentElement!;
    expect(screen.getByRole("button", { name: "Mark all eaten" }).parentElement).toBe(group);
    expect(group.lastElementChild).toBe(before);
    expect(head().lastElementChild).toBe(group);
    expect(tokens(head())).toContain("justify-between");

    // Marked: Mark all eaten leaves the row.
    rerender(list(planned.map((e) => ({ ...e, status: "eaten" as const }))));
    expect(screen.queryByRole("button", { name: "Mark all eaten" })).toBeNull();
    expect(copy()).toBe(before);
    expect(copy().parentElement).toBe(group);
    expect(group.lastElementChild).toBe(before);
    expect(head().lastElementChild).toBe(group);
  });

  it("keeps a 44px press target that grows leftward, so its words stay at the row's end", () => {
    render(list([foodEntry("Oats", 80, { status: "planned" })]));
    expect(tokens(copy())).toEqual(expect.arrayContaining(["min-h-11", "min-w-11", "justify-end"]));
    // The group is the shared recipe, not classes of its own.
    expect(copy().parentElement!.className).toBe(dayEntriesActions);
  });

  it("shows on a future day with planned entries, where Mark all eaten does not", () => {
    render(list([foodEntry("Oats", 80, { status: "planned" })], { when: "future" }));
    expect(copy()).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Mark all eaten" })).toBeNull();
  });

  it("does not show on an empty day or while the day loads", () => {
    const { rerender } = render(list([]));
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
    rerender(
      <EntryList entries={null} when="today" actions={fakeEntryActions()} onOpen={jest.fn()} onCopy={jest.fn()} />,
    );
    expect(screen.queryByRole("button", { name: "Copy" })).toBeNull();
  });

  it("opens the sheet with itself as the opener, and waits while the app asks for today", () => {
    const onCopy = jest.fn();
    const { rerender } = render(list([foodEntry("Oats", 80)], { onCopy }));
    fireEvent.click(copy());
    expect(onCopy).toHaveBeenCalledWith(copy());

    onCopy.mockClear();
    rerender(list([foodEntry("Oats", 80)], { onCopy, actions: fakeEntryActions({ holding: true }) }));
    expect(copy()).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(copy());
    expect(onCopy).not.toHaveBeenCalled();
  });
});

describe("EntryList, an empty day", () => {
  beforeEach(() => clockFrom(`${TODAY}T12:00:00Z`));
  afterEach(() => jest.restoreAllMocks());

  it("says Nothing logged. before today, Nothing logged yet. today and Nothing planned yet. ahead", () => {
    const { rerender } = render(list([], { when: "past" }));
    expect(screen.getByText("Nothing logged.")).toBeInTheDocument();
    expect(screen.queryByText("Nothing logged yet.")).toBeNull();
    rerender(list([]));
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
    rerender(list([], { when: "future" }));
    expect(screen.getByText("Nothing planned yet.")).toBeInTheDocument();
  });

  it("keeps the empty line's room and says nothing while today is not known", () => {
    render(list([], { when: null }));
    const line = document.querySelector("[data-entries-empty]");
    expect(line).not.toBeNull();
    expect(line).toHaveTextContent(/^$/);
  });

  it("centres its one line under the heading, logged or planned", () => {
    const { rerender } = render(list([]));
    expect(tokens(screen.getByText("Nothing logged yet."))).toContain("text-center");
    rerender(list([], { when: "future" }));
    expect(tokens(screen.getByText("Nothing planned yet."))).toContain("text-center");
  });
});

describe("EntryList, a recipe entry's row", () => {
  beforeEach(() => clockFrom(`${TODAY}T12:00:00Z`));
  afterEach(() => jest.restoreAllMocks());

  it("reads its servings as its amount, one serving and a part of one", () => {
    const serving = { energyKcal: 365.1, proteinG: 21.78, carbsG: 9.87, fatG: 25.69 };
    const { entries } = dayOf([recipeEntry("Shakshuka", 1, serving), recipeEntry("Lentil soup", 1.5, serving)]);
    render(list(entries));
    expect(screen.getByText("1 serving")).toBeInTheDocument();
    expect(screen.getByText("1.5 servings")).toBeInTheDocument();
  });

  it("says batch with changes on a serving of a batch only while the server says the batch differs from its recipe", () => {
    const batch = { energyKcal: 240.53, proteinG: 17.187, carbsG: 8.087, fatG: 15.073 };
    const cook = { id: "00000000-0000-4000-9000-00000000c00c", date: TODAY, servings: 3 };
    const { entries } = dayOf([
      recipeEntry("Shakshuka", 2, batch, { cook: { ...cook, differs: true } }),
      recipeEntry("Lentil soup", 1.5, batch, { cook: { ...cook, differs: false } }),
      recipeEntry("Pea soup", 1, batch),
    ]);
    render(list(entries));
    // The amount line's own text, after the kind slot.
    const meta = (name: string) =>
      screen.getByText(name).closest("li")!.querySelector("[data-kind-line] > :last-child")?.textContent;
    // Said once, in the amount line, and the figures are the batch's.
    expect(meta("Shakshuka")).toBe("2 servings · batch with changes");
    expect(document.querySelectorAll("li")[0].textContent?.match(/batch with changes/g)).toHaveLength(1);
    expect(document.body.textContent).toContain("481");
    // A batch made as written, or one whose recipe was edited since to match it, reads as a plain serving does.
    expect(meta("Lentil soup")).toBe("1.5 servings");
    expect(document.querySelectorAll("li")[1].textContent).not.toMatch(/changes/);
    expect(meta("Pea soup")).toBe("1 serving");
  });

  // jsdom lays nothing out, so this pins the classes that decide the wrap.
  // A changed batch's line may wrap, and "· batch with changes" is one unit
  // that never breaks inside itself, so on a narrow phone it drops whole to a
  // second line under the amount. Every other line keeps one line and its
  // ellipsis. The browser run at 320 to 390 px measures the real line.
  it("lets a changed batch's mark drop whole to a second line, and keeps every other amount line on one", () => {
    const batch = { energyKcal: 240.53, proteinG: 17.187, carbsG: 8.087, fatG: 15.073 };
    const cook = { id: "00000000-0000-4000-9000-00000000c00c", date: TODAY, servings: 3 };
    const { entries } = dayOf([
      recipeEntry("Shakshuka", 1, batch, { cook: { ...cook, differs: true } }),
      recipeEntry("Lentil soup", 1.5, batch, { cook: { ...cook, differs: false } }),
      foodEntry("Oats", 80),
    ]);
    render(list(entries));
    // The amount's own text, after the kind slot.
    const line = (name: string) =>
      screen.getByText(name).closest("li")!.querySelector<HTMLElement>("[data-kind-line] > :last-child")!;

    const changed = line("Shakshuka");
    expect(changed.textContent).toBe("1 serving · batch with changes");
    // Nothing on the line or above it forbids the wrap.
    for (let el: HTMLElement | null = changed; el && el.tagName !== "LI"; el = el.parentElement) {
      expect(tokens(el)).not.toContain("truncate");
      expect(tokens(el)).not.toContain("whitespace-nowrap");
    }
    // The mark is one unbreakable unit holding its separator, so no dot is left at a line's end.
    const mark = changed.querySelector<HTMLElement>("[data-batch-mark]")!;
    expect(mark.textContent).toBe("· batch with changes");
    expect(tokens(mark)).toContain("whitespace-nowrap");
    expect(changed.firstChild?.textContent).toBe("1 serving ");

    for (const name of ["Lentil soup", "Oats"]) {
      expect(tokens(line(name))).toContain("truncate");
      expect(line(name).querySelector("[data-batch-mark]")).toBeNull();
    }
    // The row's button still reads the whole line as one text.
    expect(
      screen.getByRole("button", { name: /Shakshuka , Recipe, 1 serving · batch with changes/ }),
    ).toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// The row form. jsdom paints nothing, so this pins the structure the wash
// rests on: one main control per row, whose layer spans the row, a list
// that bleeds to its container's edges, and a second control that washes
// only its own 44 px shape. The wash itself is measured in a real browser.
// ---------------------------------------------------------------------------

describe("EntryList, the row form", () => {
  beforeEach(() => clockFrom(`${TODAY}T12:00:00Z`));
  afterEach(() => jest.restoreAllMocks());
  const row = (entry: ReturnType<typeof foodEntry>, props: { busy?: boolean; future?: boolean } = {}) => (
    <ul>
      <EntryRow
        entry={entry}
        future={props.future ?? false}
        busy={props.busy ?? false}
        held={false}
        onMark={jest.fn().mockResolvedValue(true)}
        onUnmark={jest.fn().mockResolvedValue(true)}
        onOpen={jest.fn()}
      />
    </ul>
  );

  it("bleeds the list to its container's edges, with one main control in every row", () => {
    render(
      list([
        foodEntry("Oats", 80, { status: "planned" }),
        foodEntry("Quark", 250),
        recipeEntry("Chicken curry", 1, { energyKcal: 365, proteinG: 22, carbsG: 10, fatG: 26 }, { status: "planned" }),
      ]),
    );
    const items = [...document.querySelectorAll<HTMLElement>("li[data-entry-id]")];
    expect(items).toHaveLength(3);
    expect(tokens(items[0]!.parentElement!)).toEqual(expect.arrayContaining(rowList.split(" ")));
    expectRowList(items[0]!.parentElement!);
    for (const li of items) {
      expect(tokens(li)).toEqual(expect.arrayContaining(listRow.split(" ")));
      const mains = li.querySelectorAll("[data-row-main]");
      expect(mains).toHaveLength(1);
      // The main control is the one that opens the entry, and nothing in it is a second control.
      expect(mains[0]).toHaveAttribute("data-row-action", "open");
      expect(mains[0]!.querySelector("button, a, input, [data-row-control]")).toBeNull();
    }
  });

  it("washes only the mark's 44 px shape on the circle and on the check, and its target reaches the row's start", () => {
    for (const [entry, name] of [
      [foodEntry("Oats", 80, { status: "planned" }), /Mark Oats eaten/],
      [foodEntry("Quark", 250), /Mark Quark planned/],
    ] as const) {
      const { unmount } = render(row(entry));
      const mark = screen.getByRole("button", { name });
      expect(mark).toHaveAttribute("data-row-control");
      expect(mark).not.toHaveAttribute("data-row-main");
      expect(tokens(mark)).toContain("pl-(--row-bleed-l)");
      // The mark's own box has no wash: the shape inside it has, so the gutter it grows into stays clear.
      expect(tokens(mark).filter((t) => /bg-|before:/.test(t))).toEqual([]);
      const shape = mark.querySelector<HTMLElement>("[data-mark-shape]")!;
      expect(tokens(shape)).toEqual(
        expect.arrayContaining([...rowControlShape.split(" "), ...rowControlWash.split(" ")]),
      );
      expect(tokens(shape)).toContain("size-11");
      expect(tokens(shape)).toContain("rounded-pill");
      // Every icon sits in the shape, so the icon, the busy ring and the wash share its box.
      const icons = [...mark.querySelectorAll("svg")];
      expect(icons).toHaveLength(1);
      expect(shape.contains(icons[0]!)).toBe(true);
      unmount();
    }
  });

  it("keeps the row clear while its mark is sent: the mark shows its own ring, and the row's layer has nothing to wash on", () => {
    const entry = foodEntry("Oats", 80, { status: "planned" });
    const { rerender } = render(row(entry));
    const main = () => document.querySelector<HTMLElement>("[data-row-main]")!;
    const mark = () => screen.getByRole("button", { name: /Mark Oats eaten/ });
    const rest = main();
    const restClass = rest.className;
    rerender(row(entry, { busy: true }));
    // The row's layer washes on the main control's busy state only. A send from the mark sets none of it.
    expect(main()).not.toHaveAttribute("aria-busy");
    expect(main().className).toBe(restClass);
    // The send shows on the mark: busy, with its ring inside its 44 px shape.
    expect(mark()).toHaveAttribute("aria-busy", "true");
    const shape = mark().querySelector<HTMLElement>("[data-mark-shape]")!;
    const ring = shape.querySelector<HTMLElement>("[aria-hidden='true'].absolute");
    expect(ring).not.toBeNull();
    rerender(row(entry));
    // The same node throughout, so nothing in the row is rebuilt or moves.
    expect(main()).toBe(rest);
    expect(mark()).not.toHaveAttribute("aria-busy");
    expect(shape.querySelector("[aria-hidden='true'].absolute")).toBeNull();
  });

  it("keeps a future day's mark out of the row's targets, with the same start as the button", () => {
    render(row(foodEntry("Oats", 80, { status: "planned" }), { future: true }));
    const li = document.querySelector<HTMLElement>("li[data-entry-id]")!;
    const indicator = li.firstElementChild as HTMLElement;
    expect(indicator).toHaveAttribute("data-mark", "future");
    expect(indicator.tagName).toBe("SPAN");
    expect(indicator).not.toHaveAttribute("data-row-control");
    expect(li.querySelectorAll("[data-row-control]")).toHaveLength(0);
    expect(tokens(indicator)).toContain("pl-(--row-bleed-l)");
    expect(tokens(indicator.firstElementChild!)).toContain("size-11");
    expect(li.querySelectorAll("[data-row-main]")).toHaveLength(1);
  });
});

describe("LogAgainButton, in a row", () => {
  it("is a second control that washes its own 44 px circle and reaches the row's end", () => {
    render(<LogAgainButton label="Log Oats again" busy={false} unavailable={false} onPress={jest.fn()} />);
    const plus = screen.getByRole("button", { name: "Log Oats again" });
    expect(plus).toHaveAttribute("data-row-control");
    expect(plus).not.toHaveAttribute("data-row-main");
    expect(tokens(plus)).toContain("pr-(--row-bleed-r)");
    expect(tokens(plus).filter((t) => /bg-|before:/.test(t))).toEqual([]);
    const shape = plus.querySelector<HTMLElement>("[data-again-shape]")!;
    // The mark's shape, with its own fill in place of the row's wash.
    expect(tokens(shape)).toEqual(
      expect.arrayContaining([...rowControlShape.split(" "), "control-press:bg-surface", "control-hover:bg-surface"]),
    );
    expect(tokens(shape).filter((t) => t.includes("--row-wash"))).toEqual([]);
  });
});
