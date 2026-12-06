import { TEST_USER } from "@/__tests__/helpers/auth";
import { expectKindSlots } from "@/__tests__/helpers/kindSlots";
import { setTestLocale } from "@/__tests__/helpers/locale";
import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { expectRowList } from "@/__tests__/helpers/rowForm";
import { ICONS } from "@/components/Icon";
import { LogAgainButton } from "@/components/log/LogAgainButton";
import { rowEdgeStart, rowEdges, rowList } from "@/components/ui/styles";
import { queryKeys } from "@/lib/queryKeys";
import type { FoodNameLanguage, FoodSummary } from "@hovimestari/types";
import { render, screen } from "@testing-library/react";
import { FoodRow } from "../FoodRow";
import { fineliFood, offFood, ownFood } from "./support";

function renderRow(food: FoodSummary, language: FoodNameLanguage | null = "fi") {
  const client = registerTestQueryClient(createTestQueryClient());
  if (language) client.setQueryData(queryKeys.me(), { ...TEST_USER, foodNameLanguage: language });
  const view = render(
    <ul>
      <FoodRow food={food} onOpen={jest.fn()} />
    </ul>,
    { wrapper: queryWrapper(client) },
  );
  const marks = () => view.container.querySelector<HTMLElement>("[data-food-row-marks]")!;
  return { ...view, marks };
}

describe("FoodRow", () => {
  it("names the language of each name, so a long one hyphenates by its own rules", () => {
    const food = fineliFood("Rahka, maustamaton", { otherName: "Quark, plain" });
    renderRow(food, "fi");
    expect(screen.getByText("Rahka, maustamaton")).toHaveAttribute("lang", "fi");
    expect(screen.getByText("Quark, plain")).toHaveAttribute("lang", "en");
    expect(screen.getByText("Rahka, maustamaton").className.split(" ")).toContain("hyphens-auto");
  });

  it("reads a Fineli name with no English one as Finnish for an English reader", () => {
    renderRow(fineliFood("Mämmi", { otherName: null }), "en");
    expect(screen.getByText("Mämmi")).toHaveAttribute("lang", "fi");
  });

  it("sets no language before the account is known", () => {
    renderRow(fineliFood("Mämmi"), null);
    expect(screen.getByText("Mämmi")).not.toHaveAttribute("lang");
  });

  it.each([
    ["a Fineli food", fineliFood("Rahka")],
    ["an own food", ownFood("Oma rahka")],
  ])("keeps the star's column for %s whether starred or not, so starring never narrows the name", (_n, food) => {
    const plain = renderRow({ ...food, isFavourite: false });
    const column = plain.marks().className;
    const slot = plain.marks().firstElementChild!.className.split(" ");
    expect(slot).toEqual(expect.arrayContaining(["size-5", "invisible"]));
    plain.unmount();
    const starred = renderRow({ ...food, isFavourite: true });
    // The same column and slot in both states: only the star inside the slot shows.
    expect(starred.marks().className).toBe(column);
    expect(starred.marks().firstElementChild!.className.split(" ")).toEqual(slot.filter((c) => c !== "invisible"));
    expect(screen.getByText("Favourite")).toBeInTheDocument();
  });

  it("shows the protein with one decimal always, joined to its unit", () => {
    renderRow(fineliFood("Rahka", { per100g: { energyKcal: 59.31, proteinG: 12, carbsG: 3.6, fatG: 0.2 } }));
    expect(screen.getByText(/kcal/).textContent).toBe("59 kcal · 12.0 g protein per 100 g");
  });

  it('keeps "per 100 g" as one unit that never splits, so a wrapping line moves it down whole', () => {
    renderRow(fineliFood("Rahka", { per100g: { energyKcal: 165, proteinG: 31, carbsG: 3.6, fatG: 0.2 } }));
    const basis = screen.getByText(/kcal/).querySelector("[data-basis-nowrap]")!;
    expect(basis.textContent!.replace(/\u00a0/g, " ")).toBe("per 100 g");
    expect(basis.className.split(/\s+/)).toContain("whitespace-nowrap");
  });

  it("writes the figures in the device's language, with a decimal comma on a Finnish device", () => {
    setTestLocale("fi-FI");
    renderRow(fineliFood("Rahka", { per100g: { energyKcal: 59.31, proteinG: 12, carbsG: 3.6, fatG: 0.2 } }));
    expect(screen.getByText(/kcal/).textContent).toBe("59 kcal · 12,0 g protein per 100 g");
  });

  it("shows a meta line in place of the figures, and puts a trailing control beside the row's button, not inside it", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const food = fineliFood("Rahka");
    render(
      <ul>
        <FoodRow food={food} onOpen={jest.fn()} meta="Last 250 g" trailing={<button type="button">Log again</button>} />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    const row = screen.getByRole("button", { name: /^Rahka/ });
    expect(row).toHaveTextContent("Last 250 g");
    expect(row).not.toHaveTextContent("per 100");
    const trailing = screen.getByRole("button", { name: "Log again" });
    expect(row.contains(trailing)).toBe(false);
    expect(trailing.parentElement).toBe(row.parentElement);
  });

  it("is a row of the row form: one main control, both edges alone and its start before a trailing control", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    render(
      <ul data-testid="list" className={rowList}>
        <FoodRow food={fineliFood("Rahka")} onOpen={jest.fn()} />
        <FoodRow
          food={fineliFood("Kaura")}
          onOpen={jest.fn()}
          trailing={<LogAgainButton label="Log Kaura again" busy={false} unavailable={false} onPress={jest.fn()} />}
        />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    expectRowList(screen.getByTestId("list"));
    const [alone, beside] = [...document.querySelectorAll<HTMLElement>("[data-row-main]")];
    const classes = (el: HTMLElement) => el.className.split(/\s+/);
    expect(classes(alone!)).toEqual(expect.arrayContaining(rowEdges.split(" ")));
    expect(classes(beside!)).toContain(rowEdgeStart);
    expect(classes(beside!)).not.toContain("pr-(--row-bleed-r)");
    // The room between the body and "+" is the "+"'s own padding, so no strip between them presses nothing.
    expect(classes(beside!.parentElement!).filter((c) => /^gap-/.test(c))).toEqual([]);
  });

  it("draws no empty meta line for a meta of null, and shows the figures in its place", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const view = render(
      <ul>
        <FoodRow food={fineliFood("Rahka")} onOpen={jest.fn()} meta={null} />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    const lines = [...view.container.querySelectorAll("[data-kind-line]")];
    expect(lines).toHaveLength(1);
    expect(lines[0]).toHaveTextContent(/kcal .* protein per 100 g/);
  });

  it("marks an own food with the person and says Your food, and never says Yours", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const view = render(
      <ul data-testid="list">
        <FoodRow food={ownFood("Rye bread", { isFavourite: true })} onOpen={jest.fn()} />
        <FoodRow food={ownFood("Oat bake")} onOpen={jest.fn()} meta="Last 250 g" />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    expect(expectKindSlots(screen.getByTestId("list"))).toEqual(["ownFood", "ownFood"]);
    for (const slot of view.container.querySelectorAll("[data-kind-slot]")) {
      expect(slot.querySelector("svg")).not.toBeNull();
    }
    expect(screen.getByRole("button", { name: /^Rye bread , Your food, / })).toBeInTheDocument();
    expect(view.container).not.toHaveTextContent("Yours");
    // The star stays.
    expect(screen.getByText("Favourite")).toBeInTheDocument();
  });

  it.each([
    ["an own food", ownFood("Oma rahka"), "ownFood", ICONS.kindOwnFood, "Your food"],
    ["a Fineli food", fineliFood("Rahka"), "fineliFood", ICONS.kindFineliFood, "Fineli food"],
    [
      "an Open Food Facts product",
      offFood("Skyr", "6410405000123"),
      "offFood",
      ICONS.kindOffFood,
      "Open Food Facts product",
    ],
  ] as const)(
    "marks %s by its source, with its own glyph and its word after the name",
    (_n, food, kind, path, word) => {
      const view = renderRow(food);
      const slot = view.container.querySelector<HTMLElement>("[data-kind-slot]")!;
      expect(slot).toHaveAttribute("data-kind-slot", kind);
      expect(slot).toHaveAttribute("aria-hidden", "true");
      expect(slot.querySelector("svg path")!.getAttribute("d")).toBe(path);
      expect(screen.getByRole("button")).toHaveAccessibleName(new RegExp(`^${food.name} , ${word}, `));
    },
  );

  it("marks each source in one list apart, every slot of one class, so every line starts at one x", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const view = render(
      <ul data-testid="list">
        <FoodRow food={ownFood("Oma rahka")} onOpen={jest.fn()} />
        <FoodRow food={offFood("Skyr", "6410405000123")} onOpen={jest.fn()} meta="Last 2 × Medium piece · 110 g" />
        <FoodRow food={fineliFood("Rahka")} onOpen={jest.fn()} />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    expect(expectKindSlots(screen.getByTestId("list"))).toEqual(["ownFood", "offFood", "fineliFood"]);
    // Three glyphs, no two alike.
    const paths = [...view.container.querySelectorAll("[data-kind-slot] svg path")].map((p) => p.getAttribute("d"));
    expect(new Set(paths).size).toBe(3);
    // A shape in muted ink, never a hue: the slot's colour is the ink token alone.
    for (const slot of view.container.querySelectorAll("[data-kind-slot]")) {
      expect(slot.className.split(/\s+/).filter((c) => c.startsWith("text-"))).toEqual(["text-ink-muted"]);
    }
  });

  it("draws a food from a source this build does not know with its name and figures and no mark", () => {
    // A server one deploy ahead can send a source this build has no case for.
    const food = fineliFood("Kefiiri", { source: "later" as FoodSummary["source"] });
    const view = renderRow(food);
    expect(screen.getByText("Kefiiri")).toBeInTheDocument();
    expect(view.container).toHaveTextContent(/kcal .* protein per 100 g/);
    expect(view.container.querySelector("[data-kind-slot]")).toBeNull();
    expect(view.container.querySelector("[data-kind-word]")).toBeNull();
  });

  it("keeps the same mark in the same place while the row's detail loads and after it lands", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const food = fineliFood("Rahka");
    const row = (busy: boolean, isFavourite: boolean) => (
      <ul>
        <FoodRow food={{ ...food, isFavourite }} onOpen={jest.fn()} busy={busy} />
      </ul>
    );
    const view = render(row(false, false), { wrapper: queryWrapper(client) });
    const slot = view.container.querySelector("[data-kind-slot]")!;
    const line = slot.parentElement!;
    const before = { slot: slot.outerHTML, line: line.className };
    for (const [busy, fav] of [
      [true, false],
      [false, true],
      [false, false],
    ] as const) {
      view.rerender(row(busy, fav));
      // The very same element, drawn the same, in a line drawn the same: nothing in the line moves.
      expect(view.container.querySelector("[data-kind-slot]")).toBe(slot);
      expect(slot.outerHTML).toBe(before.slot);
      expect(line.className).toBe(before.line);
    }
  });

  it("shows a busy row on screen with a ring in the star's slot, the slot the same, the star still named", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const food = ownFood("Rye bread", { isFavourite: true });
    const view = render(
      <ul>
        <FoodRow food={food} onOpen={jest.fn()} />
        <FoodRow food={{ ...food, id: "other" }} onOpen={jest.fn()} busy />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    const [idle, busy] = view.container.querySelectorAll<HTMLElement>("[data-food-row-marks]");
    expect(idle.querySelector("[data-row-busy]")).toBeNull();
    const ring = busy.querySelector<HTMLElement>("[data-row-busy]")!;
    expect(ring.getAttribute("aria-hidden")).toBe("true");
    expect(ring.className.split(" ")).toEqual(expect.arrayContaining(["animate-spin", "absolute", "inset-0"]));
    // The ring sits inside the star's slot, which keeps its classes, so nothing in the row moves.
    expect(ring.parentElement!.className).toBe(idle.firstElementChild!.className);
    expect(busy).toHaveTextContent("Favourite");
    const [, busyButton] = screen.getAllByRole("button");
    // The busy row washes whole: the main control is busy, and its wash answers to that.
    expect(busyButton).toHaveAttribute("aria-busy", "true");
    expect(busyButton.className.split(" ")).toContain("aria-busy:before:bg-(--row-wash)");
  });

  it("says what a press does only when the list passes it", () => {
    const client = registerTestQueryClient(createTestQueryClient());
    const food = ownFood("Rye bread");
    render(
      <ul>
        <FoodRow food={food} onOpen={jest.fn()} />
        <FoodRow food={{ ...food, id: "other" }} onOpen={jest.fn()} description="Opens it to edit." />
      </ul>,
      { wrapper: queryWrapper(client) },
    );
    const [plain, described] = screen.getAllByRole("button");
    expect(plain).not.toHaveAttribute("aria-description");
    expect(described).toHaveAttribute("aria-description", "Opens it to edit.");
  });
});
