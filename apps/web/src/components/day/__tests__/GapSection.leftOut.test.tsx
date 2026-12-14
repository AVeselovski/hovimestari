import { fakeAuth, TEST_USER } from "@/__tests__/helpers/auth";
import { clockFrom } from "@/__tests__/helpers/clock";
import { deferred } from "@/__tests__/helpers/queryClient";
import { openSheet } from "@/__tests__/sheet";
import { cornerBadge, iconButtonOff, iconButtonOn, rowActionButton, rowActionIcon } from "@/components/ui/styles";
import { useAuth } from "@/contexts/AuthContext";
import { getDay } from "@/lib/api/days";
import { addEntry } from "@/lib/api/entries";
import { getSuggestions } from "@/lib/api/gap";
import { setListLeftOut } from "@/lib/api/settings";
import { queryKeys } from "@/lib/queryKeys";
import type { ListLeftOut, Me, SuggestionList } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import fs from "node:fs";
import path from "node:path";
import { rowNames, section, world } from "./gapHarness";
import { DayHarness, FakeDays, refused, renderDay, serve } from "./harness";
import { foodEntry, TODAY } from "./support";

// What "From your library" leaves out, on the Day tab against `FakeDays`,
// whose list and PUT /users/me/list-left-out answer as the server does:
// Filter and the line from the first frame, the heading row in every state,
// the sheet's save rebuilding the list, the empty lines, and an answer built
// under a choice made on another device.

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/gap", () => ({ getSuggestions: jest.fn() }));
jest.mock("@/lib/api/settings", () => ({ updateSettings: jest.fn(), setListLeftOut: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn(), getRecipe: jest.fn(() => new Promise(() => {})) }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn(),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  deleteSavedMeal: jest.fn(),
}));
jest.mock("@/lib/api/entries", () => ({
  addEntry: jest.fn(),
  setEntriesStatus: jest.fn(),
  patchEntry: jest.fn(),
  removeEntry: jest.fn(),
  restoreEntry: jest.fn(),
}));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/foods", () => ({
  getFood: jest.fn(() => new Promise(() => {})),
  searchFoods: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
}));
let mockSearch = new URLSearchParams();
jest.mock("next/navigation", () => ({
  useRouter: () => ({
    replace: (url: string) => (mockSearch = new URLSearchParams(url.split("?")[1] ?? "")),
    push: jest.fn(),
  }),
  useSearchParams: () => mockSearch,
  usePathname: () => "/",
}));

/** The session's user, with `listLeftOut` as the session last heard it. */
function signedIn(listLeftOut: ListLeftOut = { kinds: [], sources: [] }): void {
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated", { user: { ...TEST_USER, listLeftOut } }));
}

beforeEach(() => {
  clockFrom(`${TODAY}T09:00:00`);
  mockSearch = new URLSearchParams();
  signedIn();
  for (const fn of [getDay, addEntry, getSuggestions, setListLeftOut]) jest.mocked(fn).mockReset();
});

afterEach(() => jest.restoreAllMocks());

const head = (): HTMLElement => section().querySelector<HTMLElement>("[data-gap-head]")!;
const filter = (): HTMLElement => head().querySelector<HTMLElement>("[data-list-filter]")!;
const line = (): string | null => section().querySelector("[data-left-out-line]")?.textContent ?? null;
/** The heading row as a list of what it holds, in order. */
const headShape = (): string[] =>
  [...head().querySelectorAll("h2, button")].map((el) =>
    el.tagName === "H2" ? `h2:${el.textContent}` : el.hasAttribute("data-list-filter") ? "filter" : "fill-days",
  );

async function openFilterSheet(): Promise<HTMLElement> {
  fireEvent.click(filter());
  await waitFor(() => expect(openSheet("What to list")).not.toBeNull());
  return openSheet("What to list")!;
}

describe("Filter and the line", () => {
  it("show the choice on the first frame the section has, before the list answers", async () => {
    const leftOut: ListLeftOut = { kinds: ["recipe"], sources: ["Calori"] };
    signedIn(leftOut);
    const { server } = world();
    server.leftOut = leftOut;
    jest.mocked(getSuggestions).mockReturnValue(new Promise(() => {}));
    // What the section holds the moment it is put in the page.
    const first: { line: string | null; filter: string | null; count: string | null }[] = [];
    const observer = new MutationObserver(() => {
      const s = document.querySelector("[data-gap-section]");
      if (s && first.length === 0) {
        first.push({
          line: s.querySelector("[data-left-out-line]")?.textContent ?? null,
          filter: s.querySelector("[data-list-filter]")?.getAttribute("aria-label") ?? null,
          count: s.querySelector("[data-list-filter-count]")?.textContent ?? null,
        });
      }
    });
    observer.observe(document.body, { childList: true, subtree: true });
    renderDay();
    await screen.findByRole("region", { name: "From your library" });
    observer.disconnect();

    expect(first).toEqual([{ line: "Left out: Recipes and Calori.", filter: "Filter, 2 on", count: "2" }]);
    expect(section().querySelector("[data-gap-loading]")).not.toBeNull();
    // The line sits under the heading row, before the Planned line.
    const order = [...section().children].map((el) =>
      el.hasAttribute("data-gap-head")
        ? "head"
        : el.hasAttribute("data-left-out-line")
          ? "line"
          : el.hasAttribute("data-gap-planned")
            ? "planned"
            : "body",
    );
    expect(order).toEqual(["head", "line", "planned", "body"]);
  });

  it("is plain, with no count and no line, while nothing is left out", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    expect(filter()).toHaveAccessibleName("Filter");
    expect(filter().querySelector("[data-list-filter-count]")).toBeNull();
    expect(line()).toBeNull();
  });

  it("keeps the heading row, its Filter and Fill days, in every state: loading, listed, failed, everything left out", async () => {
    const { server } = world();
    const firstRead = deferred<SuggestionList>();
    jest.mocked(getSuggestions).mockReturnValueOnce(firstRead.promise);
    const view = renderDay();
    await screen.findByRole("region", { name: "From your library" });
    const shape = headShape();
    expect(shape).toEqual(["h2:From your library", "filter", "fill-days"]);
    const filterNode = filter();
    const headNode = head();
    const seen: string[] = [];
    const check = (state: string): void => {
      seen.push(state);
      expect(head()).toBe(headNode);
      expect(filter()).toBe(filterNode);
      expect(headShape()).toEqual(shape);
    };

    expect(section().querySelector("[data-gap-loading]")).not.toBeNull();
    check("loading");
    await act(async () => firstRead.resolve(server.suggestions(TODAY, false)));
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    check("listed");

    jest.mocked(getSuggestions).mockRejectedValueOnce(refused(500, "internal_error"));
    await act(() => view.client.resetQueries({ queryKey: queryKeys.suggestions() }));
    await within(section()).findByText("The list did not load.");
    check("failed");

    serve(server);
    jest.mocked(setListLeftOut).mockImplementation(async (body) => {
      server.leftOut = { kinds: [...body.kinds], sources: [...body.sources] };
      return { ...TEST_USER, listLeftOut: server.leftOut };
    });
    const sheet = await openFilterSheet();
    for (const name of ["Recipes", "Saved meals", "Favourite foods"]) {
      fireEvent.click(within(sheet).getByRole("checkbox", { name }));
    }
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await within(section()).findByText("Nothing to list. Everything in your library is left out.");
    check("everything left out");
    expect(seen).toHaveLength(4);
  });

  it("keeps the heading row on a day at or past the floor and the lower bound", async () => {
    serve(new FakeDays([foodEntry("Big day", 2000, { basis: { energyKcal: 100, proteinG: 8, carbsG: 5, fatG: 3 } })]));
    signedIn({ kinds: ["recipe"], sources: [] });
    renderDay();
    await within(await screen.findByRole("region", { name: "From your library" })).findByText(
      "Planned is at or past the protein floor and the lower calorie bound.",
    );
    expect(headShape()).toEqual(["h2:From your library", "filter", "fill-days"]);
    expect(line()).toBe("Left out: Recipes.");
  });
});

describe("Saving the choice", () => {
  it("leaves Calori out: the list is read again under the new choice, and no row read under the old one shows beside the new line", async () => {
    const { server } = world();
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]));

    // The read under the new choice waits, so the frame between the save and its answer can be read.
    const next = deferred<SuggestionList>();
    jest.mocked(getSuggestions).mockReturnValueOnce(next.promise);
    const sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Calori" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));

    await waitFor(() => expect(line()).toBe("Left out: Calori."));
    expect(setListLeftOut).toHaveBeenCalledWith({ kinds: [], sources: ["Calori"] });
    expect(server.leftOut).toEqual({ kinds: [], sources: ["Calori"] });
    expect(rowNames()).toEqual([]);
    expect(section().querySelector("[data-gap-loading]")).not.toBeNull();
    expect(filter()).toHaveAccessibleName("Filter, 1 on");

    await act(async () => next.resolve(server.suggestions(TODAY, false)));
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Egg salad"]));
    expect(view.client.getQueryData<Me>(queryKeys.me())?.listLeftOut).toEqual({ kinds: [], sources: ["Calori"] });
  });

  it("List all brings every item back", async () => {
    const leftOut: ListLeftOut = { kinds: ["recipe"], sources: ["Calori"] };
    signedIn(leftOut);
    const { server } = world();
    server.leftOut = leftOut;
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Egg salad"]));
    const sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "List all" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]));
    expect(line()).toBeNull();
    expect(filter()).toHaveAccessibleName("Filter");
  });

  it("a save that fails keeps the sheet open, says why, and changes nothing on the Day tab", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    jest.mocked(setListLeftOut).mockRejectedValue(refused(400, "invalid_request"));
    const sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Recipes" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(within(sheet).getByRole("alert")).not.toBeEmptyDOMElement());
    expect(openSheet("What to list")).not.toBeNull();
    expect(line()).toBeNull();
  });
});

describe("What the line names", () => {
  it("names no source and counts none while Saved meals is left out, and names it again once Saved meals is back", async () => {
    const { server } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    let sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Calori" }));
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Recipes" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(line()).toBe("Left out: Recipes and Calori."));
    expect(filter()).toHaveAccessibleName("Filter, 2 on");
    await waitFor(() => expect(openSheet("What to list")).toBeNull());

    // Saved meals out: Calori stays in the stored choice and in the sheet's ticks, and the line drops it.
    sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Saved meals" }));
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Favourite foods" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(line()).toBe("Left out: Recipes, Saved meals and Favourite foods."));
    expect(server.leftOut).toEqual({ kinds: ["recipe", "saved_meal", "food"], sources: ["Calori"] });
    expect(filter()).toHaveAccessibleName("Filter, 3 on");
    expect(filter().querySelector("[data-list-filter-count]")).toHaveTextContent("3");
    await waitFor(() => expect(openSheet("What to list")).toBeNull());

    // Saved meals back: Calori is named and counted again.
    sheet = await openFilterSheet();
    expect(within(sheet).getByRole("checkbox", { name: "Calori" })).not.toBeChecked();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Saved meals" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(line()).toBe("Left out: Recipes, Favourite foods and Calori."));
    expect(filter()).toHaveAccessibleName("Filter, 3 on");
  });
});

describe("The empty lines", () => {
  it("says everything is left out when the choice took every item out", async () => {
    const leftOut: ListLeftOut = { kinds: ["recipe", "saved_meal"], sources: [] };
    signedIn(leftOut);
    const { server } = world();
    server.leftOut = leftOut;
    renderDay();
    await within(await screen.findByRole("region", { name: "From your library" })).findByText(
      "Nothing to list. Everything in your library is left out.",
    );
  });

  it("says everything listed goes past the bound when only that is left after the choice", async () => {
    const leftOut: ListLeftOut = { kinds: ["recipe"], sources: ["Calori"] };
    signedIn(leftOut);
    const { server, pizza } = world();
    server.leftOut = leftOut;
    for (const m of [...server.meals.values()]) if (m.id !== pizza.id && m.source === null) server.meals.delete(m.id);
    renderDay();
    await within(await screen.findByRole("region", { name: "From your library" })).findByText(
      "Everything listed would take the plan past 2200 kcal.",
    );
  });
});

describe("An answer built under a choice made elsewhere", () => {
  it("moves the line and Filter to the answer's choice while the session's user stays as it was, and keeps the rows", async () => {
    const { server } = world();
    // Another device left Calori out. This one's session still says nothing is left out.
    server.leftOut = { kinds: [], sources: ["Calori"] };
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Egg salad"]));
    expect(line()).toBe("Left out: Calori.");
    expect(filter()).toHaveAccessibleName("Filter, 1 on");
    expect(view.client.getQueryData<Me>(queryKeys.me())?.listLeftOut).toEqual({ kinds: [], sources: ["Calori"] });
    const todayReads = (): number => jest.mocked(getSuggestions).mock.calls.filter(([d]) => d === TODAY).length;
    const reads = todayReads();

    // And then put Calori back and left recipes out.
    server.leftOut = { kinds: ["recipe"], sources: [] };
    await act(() => view.client.invalidateQueries({ queryKey: queryKeys.suggestions() }));
    await waitFor(() => expect(line()).toBe("Left out: Recipes."));
    // The plan is the same, so the rows hold their order and the newly listed item comes after them.
    expect(rowNames()).toEqual(["Egg salad", "Salmon bowl"]);
    expect(filter()).toHaveAccessibleName("Filter, 1 on");
    // The answer is kept under its own choice: nothing is read again to show it.
    expect(todayReads()).toBe(reads + 1);
    expect(jest.mocked(useAuth).mock.results.at(-1)?.value.user.listLeftOut).toEqual({ kinds: [], sources: [] });

    // The sheet opens on the choice in force.
    const sheet = await openFilterSheet();
    expect(within(sheet).getByRole("checkbox", { name: "Recipes" })).not.toBeChecked();
    expect(within(sheet).getByRole("checkbox", { name: "Calori" })).toBeChecked();
  });

  it("never paints the rows built under the other choice beside the line of this one", async () => {
    const { server } = world();
    server.leftOut = { kinds: [], sources: ["Calori"] };
    // Each state the section is in after a change to the page, before anything else runs.
    const seen: { rows: string[]; line: string | null }[] = [];
    const observer = new MutationObserver(() => {
      if (document.querySelector("[data-gap-section]") === null) return;
      seen.push({ rows: rowNames(), line: line() });
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Egg salad"]));
    expect(line()).toBe("Left out: Calori.");
    observer.disconnect();
    const listed = seen.filter((s) => s.rows.length > 0);
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.filter((s) => s.line !== "Left out: Calori.")).toEqual([]);
  });

  it("putting back the choice this device had before adopting another device's keeps the user's choice", async () => {
    const { server } = world();
    server.leftOut = { kinds: [], sources: ["Calori"] };
    renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Egg salad"]));
    expect(line()).toBe("Left out: Calori.");
    const sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "List all" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(server.leftOut).toEqual({ kinds: [], sources: [] }));
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]));
    expect(line()).toBeNull();
    expect(filter()).toHaveAccessibleName("Filter");
  });

  it("a save drops a neighbour day's list that was read under the old key but says another choice", async () => {
    const { server } = world();
    const tomorrow = "2026-11-17";
    // Tomorrow's list, read ahead of time under "nothing left out", is answered after another device left Calori out.
    const held = deferred<void>();
    const serveList = jest.mocked(getSuggestions).getMockImplementation()!;
    let first = true;
    jest.mocked(getSuggestions).mockImplementation((date, includeOver) => {
      if (date !== tomorrow || !first) return serveList(date, includeOver);
      first = false;
      return held.promise.then(() => serveList(date, includeOver));
    });
    const view = renderDay();
    await waitFor(() => expect(rowNames()).toEqual(["Chicken curry", "Salmon bowl", "Egg salad"]));
    await waitFor(() => expect(jest.mocked(getSuggestions).mock.calls.some(([d]) => d === tomorrow)).toBe(true));
    server.leftOut = { kinds: [], sources: ["Calori"] };
    await act(async () => held.resolve());

    // On this device: leave Calori out, then put it back.
    let sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Calori" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(line()).toBe("Left out: Calori."));
    await waitFor(() => expect(openSheet("What to list")).toBeNull());
    sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "List all" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(line()).toBeNull());
    expect(server.leftOut).toEqual({ kinds: [], sources: [] });

    fireEvent.click(screen.getByRole("button", { name: "Next day" }));
    view.rerender(<DayHarness />);
    await screen.findByText("Nothing planned yet.");
    await waitFor(() => expect(rowNames()).toContain("Salmon bowl"));
    expect(line()).toBeNull();
    expect(filter()).toHaveAccessibleName("Filter");
  });
});

describe("Filter and Fill in the heading", () => {
  const tokens = (el: Element | string): string[] =>
    (typeof el === "string" ? el : el.getAttribute("class")!).split(/\s+/).filter(Boolean).sort();
  const colours = new Set([...tokens(iconButtonOn), ...tokens(iconButtonOff)]);
  /** What sets a button's size and place: its classes without the colour of either state. */
  const shape = (el: Element): string[] => tokens(el).filter((c) => !colours.has(c));
  const fill = (): HTMLElement => head().querySelector<HTMLElement>("[data-fill-days]")!;

  it("are one pair of the same recipe: an icon and a word, Filter and Fill, Fill named for its sheet", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    expect(filter()).toHaveTextContent(/^Filter$/);
    expect(fill()).toHaveTextContent(/^Fill$/);
    expect(fill()).toHaveAccessibleName("Fill days");
    expect(fill()).toHaveAttribute("aria-haspopup", "dialog");
    expect(shape(filter())).toEqual(tokens(rowActionButton));
    expect(shape(fill())).toEqual(tokens(rowActionButton));
    expect(tokens(fill())).toEqual(expect.arrayContaining(tokens(iconButtonOff)));
    for (const button of [filter(), fill()]) {
      const icons = button.querySelectorAll("svg");
      expect(icons).toHaveLength(1);
      expect(tokens(icons[0])).toEqual(tokens(rowActionIcon));
    }
  });

  it("puts focus back on Filter when its sheet closes, by Cancel and by Save", async () => {
    world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    const button = filter();

    let sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(openSheet("What to list")).toBeNull());
    expect(button).toHaveFocus();

    sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Recipes" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(openSheet("What to list")).toBeNull());
    await waitFor(() => expect(filter()).toHaveAccessibleName("Filter, 1 on"));
    expect(filter()).toBe(button);
    expect(button).toHaveFocus();
  });

  it("keeps Filter one box as a choice comes, with its count on the corner, out of its flow", async () => {
    const { server } = world();
    renderDay();
    await waitFor(() => expect(rowNames()).toHaveLength(3));
    // `shape` leaves out the colour recipes' tokens, so each must be a colour and nothing else: after any
    // variants, a colour utility in one of the theme's colours from globals.css.
    const css = fs.readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");
    const names = [...new Set([...css.matchAll(/--color-([a-z0-9-]+)\s*:/g)].map((m) => m[1]))];
    const colour = new RegExp(
      `^(?:[^:]+:)*(?:bg|text|border|ring|outline|fill|stroke)-(?:${names.join("|")})(?:/\\d+)?$`,
    );
    expect(names).toEqual(expect.arrayContaining(["ink", "accent", "surface"]));
    expect([...colours].filter((c) => !colour.test(c))).toEqual([]);
    const button = filter();
    const plain = shape(button);
    expect(tokens(button)).toEqual(expect.arrayContaining(tokens(iconButtonOff)));

    const sheet = await openFilterSheet();
    fireEvent.click(within(sheet).getByRole("checkbox", { name: "Recipes" }));
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await waitFor(() => expect(filter()).toHaveAccessibleName("Filter, 1 on"));
    expect(server.leftOut.kinds).toEqual(["recipe"]);

    // The same button, the same shape: only its colours change, and the count hangs over its corner.
    expect(filter()).toBe(button);
    expect(shape(button)).toEqual(plain);
    expect(tokens(button)).toEqual(expect.arrayContaining(tokens(iconButtonOn)));
    const badge = button.querySelector("[data-list-filter-count]")!;
    expect(badge).toHaveTextContent("1");
    expect(badge).toHaveAttribute("aria-hidden", "true");
    expect(tokens(badge)).toEqual(tokens(cornerBadge));
    expect(tokens(badge)).toEqual(expect.arrayContaining(["absolute", "pointer-events-none"]));
    // Its word stays the visible text: the count is said through the name only.
    expect(button.textContent).toBe("Filter1");
  });
});
