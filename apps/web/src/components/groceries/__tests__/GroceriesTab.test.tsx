import { setTestLocale } from "@/__tests__/helpers/locale";
import { expectRowList } from "@/__tests__/helpers/rowForm";
import { openSheet } from "@/__tests__/sheet";
import { zPageHeader } from "@/components/ui/styles";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { changeGroceryLine, getGroceryList, setGroceryDays, setGroceryTicks } from "@/lib/api/groceries";
import type { GroceryList } from "@hovimestari/types";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { AxiosError } from "axios";
import fs from "node:fs";
import path from "node:path";
import { fakeAuth } from "../../../__tests__/helpers/auth";
import { clockFrom } from "../../../__tests__/helpers/clock";
import { deferred } from "../../../__tests__/helpers/queryClient";
import { refusal, renderTab, row, rows, rowStates, settle, waitingLine } from "./groceriesTabHarness";
import { build, grams, keyOf, lineOf, NOW, recipe, tickMark, week, WEEK_RECIPES } from "./groceryFixtures";

// The Groceries tab against a faked server, with the real outbox, catalog and
// toasts. The list is always one `buildGroceryList` answers. A British phone,
// as the design's examples read. Copy as text, Left off and what a row
// redraws are in `GroceriesTabActions.test.tsx`.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryDays: jest.fn(),
  setGroceryTicks: jest.fn(),
  changeGroceryLine: jest.fn(),
}));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

const getList = jest.mocked(getGroceryList);
const sendTicks = jest.mocked(setGroceryTicks);

beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  getList.mockReset().mockResolvedValue(week());
  sendTicks.mockReset().mockResolvedValue(undefined);
  jest.mocked(setGroceryDays).mockReset();
  jest.mocked(changeGroceryLine).mockReset();
});
afterEach(() => {
  onlineManager.setOnline(true);
  jest.restoreAllMocks();
  localStorage.clear();
});

describe("the list by aisle", () => {
  // jsdom has no layout: that the name stays while its lines pass, opaque and with no jump, is measured in
  // Chromium. This pins what makes it so, whole class tokens compared, and that each name is still the
  // heading its aisle's region is named by.
  it("keeps each aisle's name at the top of the page over a solid background, as the region's heading", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Fruit and vegetables" });
    for (const name of ["Fruit and vegetables", "Dairy and eggs", "Pantry"]) {
      const region = screen.getByRole("region", { name });
      const heading = within(region).getByRole("heading", { level: 2, name });
      const tokens = heading.className.split(/\s+/);
      expect(tokens).toEqual(
        expect.arrayContaining(["sticky", "top-0", zPageHeader, "bg-bg", "border-b", "border-rule"]),
      );
      expect(tokens.some((t) => t.startsWith("shadow"))).toBe(false);
      // The heading's own rule is the list's top rule: the list draws none, so the two never double.
      const list = region.querySelector("ul")!;
      expect(list.className.split(/\s+/)).not.toContain("border-t");
      // A row focused by the keyboard stops below the heading, not behind it.
      expect(list.className.split(/\s+/)).toContain("[&_*]:scroll-mt-10");
    }
  });

  // At a large text size a long name would wrap and grow the stuck heading past the rows' scroll margin,
  // measured in Chromium. One line with an ellipsis keeps it the same height, and the heading's accessible
  // name stays the aisle's whole name.
  it("keeps each aisle's name on one line, its accessible name the whole name", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Fruit and vegetables" });
    for (const name of ["Fruit and vegetables", "Dairy and eggs", "Pantry"]) {
      const heading = screen.getByRole("heading", { level: 2, name });
      expect(heading.className.split(/\s+/)).toContain("truncate");
      expect(heading).toHaveTextContent(new RegExp(`^${name}$`));
      expect(heading).not.toHaveAttribute("aria-label");
    }
  });

  it("shows the days, the recipes and each aisle's lines as rows, with a store link on each", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Fruit and vegetables" });
    expect(
      screen.getByRole("button", { name: "Days to shop for: Mon 7 Dec to Sun 13 Dec. Change" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      "Fruit and vegetables",
      "Dairy and eggs",
      "Pantry",
    ]);
    expect(screen.getByRole("button", { name: "Chili con carne ×1" })).toBeInTheDocument();
    expect(rowStates().map((r) => [r.name, r.amount])).toEqual([
      ["Persilja", "1 bunch · 20 g in all"],
      ["Peruna", "600 g"],
      ["Sipuli", "150 g"],
      ["Valkosipuli", "3 cloves · 15 g in all"],
      ["Kananmuna", "4 × Medium piece · 240 g in all"],
      ["Oliiviöljy", "15 g + 1 tbsp · 28.5 g in all"],
      ["Suola", "1 tsp"],
      ["Tomaattimurska", "1 can · 400 g in all"],
    ]);
    expect(row("Oliiviöljy")).toHaveAccessibleName("Oliiviöljy, 15\u00a0g + 1\u00a0tbsp, 28.5\u00a0g in all");
    const link = screen.getByRole("link", { name: "Search S-kaupat for Sipuli (opens in a new tab)" });
    expect(link.getAttribute("href")).toMatch(/^https:\/\//);
    for (const list of document.querySelectorAll<HTMLElement>("[data-aisle] ul")) expectRowList(list);
    // A grocery line is not an entry or a library item: no kind mark.
    expect(document.querySelector("[data-kind-slot], [data-kind]")).toBeNull();
    // Every line keeps its amount line's room, an item with no amount included.
    for (const amount of document.querySelectorAll("[data-line-amount]")) expect(amount).toHaveClass("h-5", "truncate");
  });

  it("shows no store link when the person chose none", async () => {
    getList.mockResolvedValue(build({ recipes: WEEK_RECIPES, store: "none" }));
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    expect(screen.queryAllByRole("link")).toEqual([]);
  });

  it("says when no recipe is planned on the days", async () => {
    getList.mockResolvedValue(build());
    renderTab();
    expect(
      await screen.findByText("No recipes are planned on these days. Plan them on the Day tab, or add items here."),
    ).toBeInTheDocument();
    expect(rows()).toEqual([]);
    expect(screen.queryByText("Nothing to buy on these days.")).not.toBeInTheDocument();
  });

  it("says there is nothing to buy when every recipe's lines are left off, and keeps the chips and Left off", async () => {
    const all = week();
    const keys = all.aisles.flatMap((a) => a.lines.map((l) => l.key));
    getList.mockResolvedValue(week({ choices: keys.map((key) => ({ key, choice: "off" as const })) }));
    renderTab();
    expect(await screen.findByText("Nothing to buy on these days.")).toBeInTheDocument();
    expect(screen.queryByText(/No recipes are planned/)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chili con carne ×1" })).toBeInTheDocument();
    expect(
      within(document.querySelector<HTMLElement>("[data-left-off]")!).getByText("Left off (8)"),
    ).toBeInTheDocument();
    expect(rows()).toEqual([]);
  });

  it("says there is nothing to buy when every recipe is at 0 batches", async () => {
    const all = week();
    getList.mockResolvedValue(
      week({
        batches: all.recipes.map((r) => ({
          recipeId: r.recipe.id,
          batches: 0,
          seenPlanned: r.planned,
          seenFrom: all.list!.from,
          seenTo: all.list!.to,
        })),
      }),
    );
    renderTab();
    expect(await screen.findByText("Nothing to buy on these days.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Chili con carne ×0" })).toBeInTheDocument();
  });

  it("opens the recipes on the list from a chip, with a stepper for each", async () => {
    renderTab();
    fireEvent.click(await screen.findByRole("button", { name: "Lohikeitto ×1" }));
    const sheet = await waitFor(() => {
      const open = openSheet("Recipes on the list");
      if (!open) throw new Error("not open");
      return open;
    });
    expect(within(sheet).getByText("Whole batches of what is planned on these days.")).toBeInTheDocument();
    expect(within(sheet).getAllByText("4 servings planned · 1 batch makes 4 servings")).toHaveLength(2);
    expect(within(sheet).getByText("2 servings planned · 1 batch makes 2 servings")).toBeInTheDocument();
    expect(sheet.querySelectorAll("[data-batch-step]")).toHaveLength(2 * 3);
  });
});

describe("what holds between states", () => {
  it("ticking and unticking a line changes its tick and strike alone: no row moves, appears or goes", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const before = rowStates();
    const line = waitingLine();
    fireEvent.click(row("Sipuli"));
    const ticked = rowStates();
    expect(ticked.map((r) => r.key)).toEqual(before.map((r) => r.key));
    expect(ticked.map((r) => [r.name, r.amount])).toEqual(before.map((r) => [r.name, r.amount]));
    expect(ticked.filter((r, i) => r.checked !== before[i]!.checked).map((r) => r.name)).toEqual(["Sipuli"]);
    expect(row("Sipuli")).toHaveAttribute("aria-checked", "true");
    const struck = [...document.querySelectorAll<HTMLElement>("[data-grocery-line] [data-line-name]")].filter((el) =>
      el.classList.contains("line-through"),
    );
    expect(struck.map((el) => el.textContent)).toEqual(["Sipuli"]);
    expect(row("Sipuli").querySelector("[data-line-name]")).toHaveClass("line-through");
    // The line stays in its aisle.
    expect(
      within(screen.getByRole("region", { name: "Fruit and vegetables" })).getByRole("checkbox", { name: /^Sipuli/ }),
    ).toBeInTheDocument();
    // Online, the tick goes straight through: no waiting ring at any point.
    expect(ticked.find((r) => r.name === "Sipuli")!.waiting).toBe(false);
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(1));
    await settle();
    // Saved: nothing changes.
    expect(rowStates()).toEqual(ticked);
    fireEvent.click(row("Sipuli"));
    await waitFor(() => expect(sendTicks).toHaveBeenCalledTimes(2));
    await settle();
    expect(rowStates()).toEqual(before);
    // The waiting line is the same element throughout.
    expect(waitingLine()).toBe(line);
  });

  it("a lapsed line ticked again changes its amount line to the line in all, and nothing else", async () => {
    const soup = recipe("Keitto", 4, { 7: 4 }, [grams("onion", 150)]);
    const stew = recipe("Pata", 4, { 8: 4 }, [grams("onion", 150)]);
    const first = build({ recipes: [soup] });
    getList.mockResolvedValue(
      build({ recipes: [soup, stew], marks: [tickMark(first, lineOf(first, keyOf("onion")))] }),
    );
    renderTab();
    await screen.findByRole("heading", { name: "Fruit and vegetables" });
    expect(rowStates()).toEqual([
      { key: keyOf("onion"), checked: "false", name: "Sipuli", amount: "150 g more · 300 g in all", waiting: false },
    ]);
    fireEvent.click(row("Sipuli"));
    expect(rowStates()).toEqual([
      { key: keyOf("onion"), checked: "true", name: "Sipuli", amount: "300 g", waiting: false },
    ]);
  });

  it("counts the ticks that wait at the end of the Days label's line, the same status line throughout", async () => {
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    const line = waitingLine();
    expect(line).toHaveTextContent(/^$/);
    expect(line).toHaveAttribute("role", "status");
    // On the Days label's line, after the label, and no line of its own under the head's buttons.
    const daysLine = document.querySelector<HTMLElement>("[data-days-line]")!;
    expect([...daysLine.children].map((el) => el.textContent)).toEqual(["Days", ""]);
    expect(daysLine.lastElementChild).toBe(line);
    // jsdom has no layout: that the count never grows the line is measured in Chromium. This pins the size that keeps it so.
    expect(line.className.split(/\s+/)).toEqual(expect.arrayContaining(["truncate", "text-xs"]));
    const head = document.querySelector<HTMLElement>("[data-list-head]")!;
    expect(head.lastElementChild!.contains(screen.getByRole("button", { name: "Copy as text" }))).toBe(true);
    act(() => onlineManager.setOnline(false));
    fireEvent.click(row("Sipuli"));
    fireEvent.click(row("Peruna"));
    expect(waitingLine()).toBe(line);
    expect(line).toHaveTextContent("2 ticks not saved yet.");
    act(() => {
      onlineManager.setOnline(true);
      window.dispatchEvent(new Event("online"));
    });
    await waitFor(() => expect(line).toHaveTextContent(/^$/));
    expect(waitingLine()).toBe(line);
  });

  it("says to keep the app open when ticks can live only in memory", async () => {
    jest.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("The quota has been exceeded.", "QuotaExceededError");
    });
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    act(() => onlineManager.setOnline(false));
    fireEvent.click(row("Sipuli"));
    expect(waitingLine()).toHaveTextContent("1 tick not saved. Keep the app open.");
  });

  it("draws a waiting tick as a check and a strike with the ring, and a waiting untick as an open circle with it", async () => {
    const list = week();
    getList.mockResolvedValue(week({ marks: [tickMark(list, lineOf(list, keyOf("potato")))] }));
    renderTab();
    await screen.findByRole("heading", { name: "Pantry" });
    expect(row("Peruna")).toHaveAttribute("aria-checked", "true");
    act(() => onlineManager.setOnline(false));
    fireEvent.click(row("Sipuli"));
    fireEvent.click(row("Peruna"));
    const mark = (name: string) => row(name).querySelector<HTMLElement>("[data-tick-mark]")!;
    const nameOf = (name: string) => row(name).querySelector<HTMLElement>("[data-line-name]")!;
    expect(mark("Sipuli").dataset.tickMark).toBe("ticked");
    expect(mark("Sipuli").querySelector("[data-waiting-ring]")).not.toBeNull();
    expect(nameOf("Sipuli")).toHaveClass("line-through");
    expect(row("Sipuli")).toHaveAccessibleDescription("Waiting for a connection.");
    expect(mark("Peruna").dataset.tickMark).toBe("open");
    expect(mark("Peruna").querySelector("[data-waiting-ring]")).not.toBeNull();
    expect(nameOf("Peruna")).not.toHaveClass("line-through");
    expect(row("Peruna")).toHaveAttribute("aria-checked", "false");
    // A line nothing was pressed on has no ring and no description.
    expect(mark("Persilja").querySelector("[data-waiting-ring]")).toBeNull();
    expect(row("Persilja")).toHaveAccessibleDescription("");
  });
});

describe("the tick's look", () => {
  // A tick is not a selection: never the accent, and never a figure's hue (figures/__tests__/macroHues.test.ts).
  it.each(["TickMark.tsx", "GroceryLineRow.tsx"])("%s draws in ink, never the accent", (file) => {
    const text = fs.readFileSync(path.resolve(__dirname, "..", file), "utf8");
    expect(text).not.toMatch(/(?<![\w-])[a-z:-]*-accent\b/);
    expect(text).toMatch(/text-ink/);
  });
});

describe("the states before a list", () => {
  it("with no list says what one is, and starts one on the suggested days", async () => {
    getList.mockResolvedValue(build({ days: null, recipes: WEEK_RECIPES }));
    const started = week();
    jest.mocked(setGroceryDays).mockResolvedValue(started);
    renderTab();
    expect(
      await screen.findByText(
        "Choose the days you shop for. The list gathers what the recipes planned on them need, in whole batches.",
      ),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Choose days" }));
    const sheet = await waitFor(() => {
      const open = openSheet("Days to shop for");
      if (!open) throw new Error("not open");
      return open;
    });
    const suggested = build({ days: null }).suggested;
    expect(within(sheet).getByLabelText("From")).toHaveValue(suggested.from);
    expect(within(sheet).getByLabelText("To")).toHaveValue(suggested.to);
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Pantry" });
    expect(jest.mocked(setGroceryDays).mock.calls[0]![0]).toEqual({
      id: expect.stringMatching(/^[0-9a-f-]{36}$/),
      ifList: null,
      from: suggested.from,
      to: suggested.to,
    });
  });

  it("puts focus on the days button once the first list is saved", async () => {
    getList.mockResolvedValue(build({ days: null, recipes: WEEK_RECIPES }));
    jest.mocked(setGroceryDays).mockResolvedValue(week());
    renderTab();
    fireEvent.click(await screen.findByRole("button", { name: "Choose days" }));
    const sheet = await waitFor(() => {
      const open = openSheet("Days to shop for");
      if (!open) throw new Error("not open");
      return open;
    });
    fireEvent.click(within(sheet).getByRole("button", { name: "Save" }));
    await screen.findByRole("heading", { name: "Pantry" });
    await waitFor(() => expect(document.activeElement).toBe(document.querySelector("[data-days-button]")));
  });

  it("holds the head's place while the first read is on its way", async () => {
    getList.mockReturnValue(deferred<GroceryList>().promise);
    renderTab();
    const frame = document.querySelector("[data-grocery-loading]");
    expect(frame).toHaveAttribute("aria-busy", "true");
    expect(within(frame as HTMLElement).getByText("Days")).toBeInTheDocument();
  });

  // jsdom has no layout: that the frame is the head's height is measured in Chromium. This pins that the
  // Days label sits on a line drawn from the same recipe in both, so the two lines are one height.
  it("draws the Days label's line in the frame from the head's own recipe", async () => {
    const answer = deferred<GroceryList>();
    getList.mockReturnValue(answer.promise);
    renderTab();
    const frameLine = within(document.querySelector<HTMLElement>("[data-grocery-loading]")!).getByText(
      "Days",
    ).parentElement!;
    const frame = { line: frameLine.className, label: within(frameLine).getByText("Days").className };
    await act(async () => answer.resolve(week()));
    await screen.findByRole("heading", { name: "Pantry" });
    const headLine = document.querySelector<HTMLElement>("[data-days-line]")!;
    expect(frame).toEqual({ line: headLine.className, label: within(headLine).getByText("Days").className });
  });

  it("says the list did not load, and Try again reads it again", async () => {
    getList.mockRejectedValueOnce(refusal(500, "internal_error")).mockResolvedValueOnce(week());
    renderTab();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(screen.getByText("The list did not load.")).toBeInTheDocument();
    await screen.findByRole("heading", { name: "Pantry" });
  });

  it("says the list did not load against a server that does not have it yet", async () => {
    getList.mockRejectedValue(refusal(404, "not_found"));
    renderTab();
    expect(await screen.findByText("The list did not load.")).toBeInTheDocument();
  });

  it("says the list needs a connection when it opens offline", async () => {
    act(() => onlineManager.setOnline(false));
    renderTab();
    expect(await screen.findByText("The list needs a connection.")).toBeInTheDocument();
    expect(getList).not.toHaveBeenCalled();
  });

  it("says the list needs a connection when a reload offline fails, and reads it once the browser is back online", async () => {
    // A reload offline: the browser knows, the query client starts out thinking it is online, so the read fails.
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    getList.mockRejectedValueOnce(new AxiosError("Network Error", "ERR_NETWORK")).mockResolvedValueOnce(week());
    renderTab();
    expect(await screen.findByText("The list needs a connection.")).toBeInTheDocument();
    expect(screen.queryByText("The list did not load.")).not.toBeInTheDocument();
    onLine.mockReturnValue(true);
    act(() => void window.dispatchEvent(new Event("online")));
    await screen.findByRole("heading", { name: "Pantry" });
    expect(getList).toHaveBeenCalledTimes(2);
  });
});
