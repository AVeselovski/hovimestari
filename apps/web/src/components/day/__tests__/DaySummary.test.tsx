import { clockFrom } from "@/__tests__/helpers/clock";
import { render, screen } from "@testing-library/react";
import { DaySummary } from "../DaySummary";
import { dayOf, estimateEntry, foodEntry, RANGES, TODAY } from "./support";

const part = (macro: string, name: string) =>
  document.querySelector<HTMLElement>(`[data-gauge="${macro}"] [data-gauge-part="${name}"]`);
/** Where the band and both ticks sit, as the styles place them. */
const fixedParts = () =>
  (["energy", "protein"] as const).map((m) => ({
    band: [part(m, "band")!.style.left, part(m, "band")!.style.width],
    ticks: [part(m, "tick-lower")!.style.left, part(m, "tick-upper")!.style.left],
  }));
const squash = (text: string | null) => (text ?? "").replace(/\s+/g, " ").trim();
/** What an element shows: no invisible form that keeps a line's room, and no visually hidden text. */
function shownText(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll("[data-reserved] > [aria-hidden], .sr-only")) hidden.remove();
  return squash(copy.textContent);
}
/** What a screen reader reads from an element: nothing marked aria-hidden. */
function spokenText(el: Element): string {
  const copy = el.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return squash(copy.textContent);
}
const readings = (macro: string) => [
  ...document.querySelectorAll<HTMLElement>(`[data-summary-macro="${macro}"] [data-reading]`),
];
const cells = (macro: string) => readings(macro).map(shownText);
const spokenCells = (macro: string) => readings(macro).map(spokenText);
/** Every reserved line's forms: what keeps its room, whatever it holds. */
const reservedForms = () =>
  [...document.querySelectorAll("[data-reserved]")].map((r) =>
    [...r.querySelectorAll(':scope > [aria-hidden="true"]')].map((f) => f.textContent),
  );

describe("DaySummary", () => {
  it("keeps the band and the ticks where they are as a planned entry past 125 % is added, marked eaten and removed", () => {
    const breakfast = foodEntry("Quark", 400);
    const { rerender } = render(<DaySummary date={TODAY} day={dayOf([breakfast])} past={false} />);
    const before = fixedParts();
    const reservedBefore = reservedForms();

    const feast = foodEntry("Feast", 5000, {
      status: "planned",
      basis: { energyKcal: 80, proteinG: 4, carbsG: 9, fatG: 3 },
    });
    rerender(<DaySummary date={TODAY} day={dayOf([breakfast, feast])} past={false} />);
    expect(part("energy", "cap")).toHaveAttribute("data-cap", "plan");
    expect(fixedParts()).toEqual(before);

    rerender(<DaySummary date={TODAY} day={dayOf([breakfast, { ...feast, status: "eaten" }])} past={false} />);
    expect(part("energy", "cap")).toHaveAttribute("data-cap", "eaten");
    // A 1 px edge of the page colour on its inner side sets it apart from the fill of its own hue.
    expect(part("energy", "cap")!.className.split(" ")).toEqual(expect.arrayContaining(["border-l", "border-bg"]));
    expect(fixedParts()).toEqual(before);

    rerender(<DaySummary date={TODAY} day={dayOf([breakfast])} past={false} />);
    expect(part("energy", "cap")).toBeNull();
    expect(fixedParts()).toEqual(before);
    // The summary's lines keep the same room in every state.
    expect(reservedForms()).toEqual(reservedBefore);
  });

  it("keeps the same reserved room for every line as an estimate is added, undone and removed", () => {
    const quark = foodEntry("Quark", 250);
    const dinner = estimateEntry("Restaurant dinner", { energyKcal: 900, proteinG: 40, carbsG: 80, fatG: 35 });
    const { rerender } = render(<DaySummary date={TODAY} day={dayOf([quark])} past />);
    const forms = reservedForms();
    // Six lines keep their room: four distances, the estimate note and the unmarked note.
    expect(forms).toHaveLength(6);
    expect(forms.every((f) => f.length > 0)).toBe(true);
    // Each distance keeps the room of its macro's three shown forms at the longest distance, of the form
    // exactly on the upper bound, and of the words a past reading with nothing recorded shows, in both columns.
    const energy = [
      "8888.8\u00a0kcal below the range",
      "8888.8\u00a0kcal to the upper bound",
      "8888.8\u00a0kcal above the range",
      "At the upper bound",
      "No entries",
      "Nothing marked eaten",
    ];
    const protein = [
      "8888.8\u00a0g below the floor",
      "8888.8\u00a0g to the upper bound",
      "8888.8\u00a0g above the range",
      "At the upper bound",
      "No entries",
      "Nothing marked eaten",
    ];
    expect(forms.slice(0, 4)).toEqual([energy, energy, protein, protein]);
    expect(forms[4]).toEqual(["These totals include an estimate.", "Planned entries include an estimate."]);
    const note = () => document.querySelector('[data-note="estimate"]')!.textContent;
    expect(note()).toBe("");

    rerender(<DaySummary date={TODAY} day={dayOf([quark, dinner])} past />);
    expect(note()).toBe("These totals include an estimate.");
    expect(reservedForms()).toEqual(forms);

    rerender(<DaySummary date={TODAY} day={dayOf([quark, { ...dinner, status: "planned" }])} past />);
    expect(note()).toBe("Planned entries include an estimate.");
    expect(reservedForms()).toEqual(forms);

    rerender(<DaySummary date={TODAY} day={dayOf([quark])} past />);
    expect(note()).toBe("");
    expect(reservedForms()).toEqual(forms);
  });

  it("draws both columns with equal figures when nothing is planned", () => {
    render(<DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 250)])} past={false} />);
    const [eaten, withPlan] = cells("energy");
    expect(eaten).toBe("148 kcal1752 kcal below the range");
    expect(withPlan).toBe(eaten);
    expect(spokenCells("energy")).toEqual([
      "Eaten148 kcal1752 kcal below the range",
      "Planned148 kcal1752 kcal below the range",
    ]);
    expect(cells("protein")[0]).toBe(cells("protein")[1]);
    expect(part("energy", "plan")).toBeNull();
  });

  it("shows zeros in a future day's Eaten column, and the plan beside them", () => {
    const tomorrow = "2026-11-17";
    const planned = foodEntry("Quark", 250, { status: "planned" });
    render(<DaySummary date={tomorrow} day={dayOf([planned], tomorrow)} past={false} />);
    expect(cells("energy")).toEqual(["0 kcal1900 kcal below the range", "148 kcal1752 kcal below the range"]);
    expect(cells("carbs")).toEqual(["0 g", "9 g"]);
    expect(spokenCells("carbs")).toEqual(["Eaten 0 g", "Planned 9 g"]);
    expect(part("energy", "eaten")).toBeNull();
    expect(part("energy", "plan")).toHaveClass("rounded-l-pill");
  });

  it("states each distance by its position, with its decimal when it has one", () => {
    const at = (kcal: number, protein: number) =>
      foodEntry("Mixed", 100, { basis: { energyKcal: kcal, proteinG: protein, carbsG: 0, fatG: 0 } });
    // A range bound with a decimal gives a distance with one: 959.5 kcal from 1899.5 kcal.
    const halfway = dayOf([at(940, 20)], TODAY, TODAY, { ...RANGES, energyKcal: { lower: 1899.5, upper: 2200 } });
    const { rerender } = render(<DaySummary date={TODAY} day={halfway} past={false} />);
    const distances = () => [...document.querySelectorAll("[data-distance]")].map((d) => d.textContent);
    expect(distances()).toEqual([
      "959.5\u00a0kcal below the range",
      "959.5\u00a0kcal below the range",
      "120\u00a0g below the floor",
      "120\u00a0g below the floor",
    ]);
    // 120.0 reads as 120.
    expect(halfway.eaten.protein).toEqual({ position: "below", distance: 120 });
    rerender(<DaySummary date={TODAY} day={dayOf([at(2000, 150)])} past={false} />);
    // Within the range the line shows the distance alone, and says "In the range" aloud.
    expect(distances()).toEqual([
      "200\u00a0kcal to the upper bound",
      "200\u00a0kcal to the upper bound",
      "30\u00a0g to the upper bound",
      "30\u00a0g to the upper bound",
    ]);
    expect(spokenCells("energy")).toEqual([
      "Eaten2000 kcalIn the range, 200 kcal to the upper bound",
      "Planned2000 kcalIn the range, 200 kcal to the upper bound",
    ]);
    expect(spokenCells("protein")[0]).toBe("Eaten150 gIn the range, 30 g to the upper bound");
    rerender(<DaySummary date={TODAY} day={dayOf([at(2300, 200.4)])} past={false} />);
    expect(distances()).toEqual([
      "100\u00a0kcal above the range",
      "100\u00a0kcal above the range",
      "20.4\u00a0g above the range",
      "20.4\u00a0g above the range",
    ]);
  });

  it("says At the upper bound for a figure exactly on its upper bound, a tenth under it a distance, in the same room", () => {
    const at = (kcal: number, protein: number) =>
      foodEntry("Mixed", 100, { basis: { energyKcal: kcal, proteinG: protein, carbsG: 0, fatG: 0 } });
    const distances = () => [...document.querySelectorAll("[data-distance]")].map((d) => d.textContent);
    const { rerender } = render(<DaySummary date={TODAY} day={dayOf([at(2199, 179.9)])} past={false} />);
    expect(distances()).toEqual([
      "1\u00a0kcal to the upper bound",
      "1\u00a0kcal to the upper bound",
      "0.1\u00a0g to the upper bound",
      "0.1\u00a0g to the upper bound",
    ]);
    const forms = reservedForms();

    rerender(<DaySummary date={TODAY} day={dayOf([at(2200, 180)])} past={false} />);
    expect(distances()).toEqual(Array.from({ length: 4 }, () => "At the upper bound"));
    // Each column's label names the macro, so the line needs no name of its own, and says the same aloud.
    expect(spokenCells("energy")).toEqual(["Eaten2200 kcalAt the upper bound", "Planned2200 kcalAt the upper bound"]);
    expect(spokenCells("protein")).toEqual(["Eaten180 gAt the upper bound", "Planned180 gAt the upper bound"]);
    // The lines keep the room they kept a tenth under the bound.
    expect(reservedForms()).toEqual(forms);
  });

  it("reads each macro's label, range, then each reading's figure and distance, and hides the gauge", () => {
    const dinner = estimateEntry("Restaurant dinner", { energyKcal: 900, proteinG: 40, carbsG: 80, fatG: 35 });
    render(<DaySummary date={TODAY} day={dayOf([dinner])} past={false} />);
    const calories = screen.getByRole("region", { name: "Calories" });
    expect(spokenText(calories)).toBe(
      "Calories1900 to 2200 kcalEatenestimated 900 kcal1000 kcal below the rangePlannedestimated 900 kcal1000 kcal below the range",
    );
    expect(shownText(calories)).toBe(
      "Calories1900 to 2200 kcal≈900 kcal1000 kcal below the range≈900 kcal1000 kcal below the range",
    );
    expect(document.querySelector('[data-gauge="energy"]')).toHaveAttribute("aria-hidden", "true");
  });

  it('sets each range\'s figures and unit in the monospaced face, and "to" in the body face, as Settings does', () => {
    render(<DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 250)])} past={false} />);
    for (const [macro, mono] of [
      ["energy", ["1900", "2200\u00a0kcal"]],
      ["protein", ["140", "180\u00a0g"]],
    ] as const) {
      const label = document.querySelector(`[data-summary-macro="${macro}"] p`)!;
      expect(label.className.split(/\s+/)).not.toContain("font-mono");
      expect([...label.querySelectorAll(".font-mono")].map((m) => m.textContent)).toEqual(mono);
      const to = [...label.childNodes].find((n) => n.nodeType === Node.TEXT_NODE && n.textContent?.trim() === "to");
      expect(to).toBeDefined();
    }
  });

  it("says how many planned entries on a past day were not marked eaten, in a line whose room is kept", () => {
    const yesterday = "2026-11-15";
    const planned = [foodEntry("A", 100, { status: "planned" }), foodEntry("B", 100, { status: "planned" })];
    render(<DaySummary date={yesterday} day={dayOf(planned, yesterday)} past />);
    expect(document.querySelector('[data-note="unmarked"]')).toHaveTextContent(
      "2 planned entries were not marked eaten.",
    );
  });

  it("colours only the fills, the plan segment and the end-cap: no accent, and no hue on the band, the ticks or any text", () => {
    const planned = foodEntry("Feast", 5000, { status: "planned" });
    render(<DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 400), planned])} past={false} />);
    for (const el of document.querySelectorAll("[data-gauge] *, [data-gauge]")) {
      const classes = el.getAttribute("class")?.split(/\s+/) ?? [];
      expect(classes.filter((c) => /accent/.test(c))).toEqual([]);
    }
    for (const name of ["track", "band", "tick-lower", "tick-upper"]) {
      const classes = part("energy", name)!.className.split(/\s+/);
      expect([name, classes.filter((c) => /energy|protein/.test(c))]).toEqual([name, []]);
    }
    for (const el of document.querySelectorAll("[data-distance], [data-reading]")) {
      expect(el.className).not.toMatch(/energy|protein|accent/);
    }
  });

  it("shows the frame while loading: empty tracks with no band and no ticks, and the range unknown", () => {
    render(<DaySummary date={TODAY} day={null} past={false} />);
    expect(document.querySelectorAll('[data-gauge="frame"]')).toHaveLength(2);
    expect(document.querySelector('[data-gauge-part="band"]')).toBeNull();
    expect(screen.queryByText(/to 2200 kcal/)).toBeNull();
    expect(RANGES.energyKcal.upper).toBe(2200);
    expect(cells("energy")).toEqual(["", ""]);
    expect(spokenCells("energy")).toEqual(["Eaten", "Planned"]);
  });

  it("shows carbohydrates and fat as a two-row table in the two columns, with both readings in every row", () => {
    const planned = foodEntry("Rice", 300, { status: "planned" });
    const { rerender } = render(
      <DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 250), planned])} past={false} />,
    );
    const table = document.querySelector("[data-day-summary] dl:has([data-summary-macro='carbs'])")!;
    const rows = [...table.children];
    expect(rows.map((row) => row.getAttribute("data-summary-macro"))).toEqual(["carbs", "fat"]);
    for (const row of rows) {
      // One label and two figures in one row: the label is never a line of its own over the figures.
      expect(row.querySelectorAll("dt")).toHaveLength(1);
      expect([...row.querySelectorAll("dd")].map((dd) => dd.getAttribute("data-reading"))).toEqual([
        "eaten",
        "withPlan",
      ]);
      expect(row.querySelector("dt")!.className.split(/\s+/)).not.toContain("col-span-2");
    }
    // The label shows short and reads in full.
    expect(shownText(rows[0]!.querySelector("dt")!)).toBe("Carbs");
    expect(spokenText(rows[0]!.querySelector("dt")!)).toBe("Carbohydrates");
    expect(spokenText(rows[0]!)).toBe("CarbohydratesEaten 9 gPlanned 19.8 g");
    expect(cells("carbs")).toEqual(["9 g", "19.8 g"]);
    expect(cells("fat")).toEqual(["0.5 g", "1.1 g"]);

    // Nothing planned: still both readings, equal, never one figure for the two.
    rerender(<DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 250)])} past={false} />);
    for (const macro of ["carbs", "fat"]) {
      const [eaten, withPlan] = cells(macro);
      expect(readings(macro)).toHaveLength(2);
      expect(eaten).not.toBe("");
      expect(withPlan).toBe(eaten);
    }
  });

  it("is busy while it loads, and not once the day or a notice is there", () => {
    const { rerender } = render(<DaySummary date={TODAY} day={null} past={false} />);
    const summary = document.querySelector("[data-day-summary]")!;
    expect(summary).toHaveAttribute("aria-busy", "true");
    rerender(<DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 250)])} past={false} />);
    expect(summary).not.toHaveAttribute("aria-busy");
    rerender(<DaySummary date={TODAY} day={null} past={false} notice={<p>Offline</p>} />);
    expect(summary).not.toHaveAttribute("aria-busy");
  });

  it("starts each small figure in its column: after the label's lead under Eaten, at the column's start under Planned", () => {
    render(<DaySummary date={TODAY} day={dayOf([foodEntry("Quark", 250)])} past={false} />);
    const [eaten, withPlan] = readings("carbs");
    expect(eaten.className.split(" ")).toEqual(expect.arrayContaining(["col-start-1", "ml-16", "justify-self-start"]));
    expect(withPlan.className.split(" ")).toEqual(expect.arrayContaining(["col-start-2", "justify-self-start"]));
    expect(withPlan.className.split(" ")).not.toContain("justify-self-end");
  });

  it("shows no column heads, and still names each reading for a screen reader", () => {
    const quark = foodEntry("Quark", 250);
    const later = foodEntry("Rahka", 200, { status: "planned" });
    const { container } = render(<DaySummary date={TODAY} day={dayOf([quark, later])} past={false} />);
    const summary = container.querySelector<HTMLElement>("[data-day-summary]")!;
    // Every "Eaten" and "Planned" on the summary is screen reader text: nothing visible says them.
    const visible = [...summary.querySelectorAll<HTMLElement>("*")].filter(
      (el) => el.children.length === 0 && /^(Eaten|Planned)$/.test(el.textContent!.trim()),
    );
    expect(visible.length).toBeGreaterThan(0);
    for (const el of visible) expect(el.closest(".sr-only")).not.toBeNull();
    // The calories block is the summary's first block: no row above it.
    const content = summary.firstElementChild!;
    expect(content.firstElementChild).toBe(summary.querySelector('[data-summary-macro="energy"]'));
    // Both readings are still there, side by side, and named.
    const energy = summary.querySelector('[data-summary-macro="energy"]')!;
    expect([...energy.querySelectorAll("[data-reading]")].map((r) => r.getAttribute("data-reading"))).toEqual([
      "eaten",
      "withPlan",
    ]);
    expect([...energy.querySelectorAll("dt")].map((dt) => dt.textContent)).toEqual(["Eaten", "Planned"]);
  });

  describe("a past day with nothing recorded", () => {
    // The fixtures' today is Monday 16 November 2026. The clock reads that day, so nothing here moves with the real date.
    const yesterday = "2026-11-15";
    beforeEach(() => clockFrom(`${TODAY}T10:00:00Z`));
    afterEach(() => jest.restoreAllMocks());

    const words = () => [...document.querySelectorAll("[data-distance-none]")].map((w) => w.textContent);

    it('says "No entries" in all four distance slots of an empty past day, muted, and reads it after the figure', () => {
      render(<DaySummary date={yesterday} day={dayOf([], yesterday)} past />);
      expect(document.querySelectorAll("[data-distance]")).toHaveLength(4);
      expect([...document.querySelectorAll("[data-distance]")].map((d) => d.textContent)).toEqual(["", "", "", ""]);
      expect(words()).toEqual(["No entries", "No entries", "No entries", "No entries"]);
      for (const w of document.querySelectorAll("[data-distance-none]")) {
        expect(w.className.split(/\s+/)).toContain("text-ink-muted");
        expect(w).not.toHaveAttribute("aria-hidden");
      }
      expect(cells("energy")).toEqual(["0 kcalNo entries", "0 kcalNo entries"]);
      expect(spokenCells("energy")).toEqual(["Eaten0 kcalNo entries", "Planned0 kcalNo entries"]);
      expect(spokenCells("protein")).toEqual(["Eaten0 gNo entries", "Planned0 gNo entries"]);
      // Never the gap a plan is made from: nothing was recorded.
      const summary = shownText(document.querySelector("[data-day-summary]")!);
      expect(summary).not.toMatch(/below the (range|floor)/);
      // The gauge keeps its band and ticks, with no fill.
      expect(part("energy", "band")).not.toBeNull();
      expect(part("energy", "tick-lower")).not.toBeNull();
      expect(part("energy", "eaten")).toBeNull();
      expect(part("energy", "plan")).toBeNull();
    });

    it('says "Nothing marked eaten" under Eaten only on a past day holding only planned entries', () => {
      const planned = [foodEntry("A", 100, { status: "planned" }), foodEntry("B", 100, { status: "planned" })];
      render(<DaySummary date={yesterday} day={dayOf(planned, yesterday)} past />);
      expect(words()).toEqual(["Nothing marked eaten", "Nothing marked eaten"]);
      expect(cells("energy")).toEqual(["0 kcalNothing marked eaten", "118 kcal1782 kcal below the range"]);
      expect(spokenCells("protein")).toEqual(["Eaten0 gNothing marked eaten", "Planned24.8 g115.2 g below the floor"]);
      expect(document.querySelector('[data-note="unmarked"]')).toHaveTextContent(
        "2 planned entries were not marked eaten.",
      );
    });

    it("keeps its distances on an empty today, and has no words", () => {
      render(<DaySummary date={TODAY} day={dayOf([])} past={false} />);
      expect(words()).toEqual([]);
      expect(cells("energy")).toEqual(["0 kcal1900 kcal below the range", "0 kcal1900 kcal below the range"]);
    });

    it("keeps every line's room the same on a day with distances, an empty past day, a planned-only past day, an empty today and the frame", () => {
      const planned = foodEntry("A", 100, { status: "planned" });
      const { rerender } = render(
        <DaySummary date={yesterday} day={dayOf([foodEntry("Quark", 250)], yesterday)} past />,
      );
      const forms = reservedForms();
      // Each distance slot keeps room for the words as for its distances, so neither can make it taller.
      for (const slot of forms.slice(0, 4))
        expect(slot).toEqual(expect.arrayContaining(["No entries", "Nothing marked eaten"]));
      const wordsInSlot = () =>
        [...document.querySelectorAll("[data-distance-none]")].every((w) => w.closest("[data-reserved]") !== null);
      rerender(<DaySummary date={yesterday} day={dayOf([], yesterday)} past />);
      expect(reservedForms()).toEqual(forms);
      expect(wordsInSlot()).toBe(true);
      rerender(<DaySummary date={yesterday} day={dayOf([planned], yesterday)} past />);
      expect(reservedForms()).toEqual(forms);
      expect(wordsInSlot()).toBe(true);
      rerender(<DaySummary date={yesterday} day={null} past />);
      expect(reservedForms()).toEqual(forms);
      rerender(<DaySummary date={TODAY} day={dayOf([])} past={false} />);
      // Today has no unmarked line: the four distances and the estimate note keep the same room.
      expect(reservedForms()).toEqual(forms.slice(0, 5));
    });

    it("has no slot and no words on a past day without targets", () => {
      render(<DaySummary date={yesterday} day={dayOf([], yesterday, TODAY, null)} past noTargets={{ kind: "none" }} />);
      expect(words()).toEqual([]);
      expect(document.querySelectorAll("[data-distance]")).toHaveLength(0);
    });
  });
});
