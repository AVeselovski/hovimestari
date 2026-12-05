import { clockFrom } from "@/__tests__/helpers/clock";
import { dayEntriesActions } from "@/components/ui/styles";
import type { EntryActions } from "@/hooks/useEntryActions";
import type { Entry } from "@hovimestari/types";
import { fireEvent, render, screen } from "@testing-library/react";
import { EntryList, type DayWhen } from "../EntryList";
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
    const meta = (name: string) => screen.getByText(name).nextElementSibling?.textContent;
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
    const line = (name: string) => screen.getByText(name).nextElementSibling as HTMLElement;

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
    expect(screen.getByRole("button", { name: /Shakshuka 1 serving · batch with changes/ })).toBeInTheDocument();
  });
});
