import { render } from "@testing-library/react";
import { PerOneFiguresLine } from "../PerOneFiguresLine";

// ---------------------------------------------------------------------------
// The figures of one of a thing, one serving or one saved meal, in its row.
// One rule for both: the basis is heard at every width and seen from `md`
// only. Words leave first, and a figure never does. jsdom applies no media
// query and lays nothing out, so the test pins what holds at every width:
// the basis is always in the line for a screen reader and hidden below `md`
// by the whole token; the words are the only piece that can wrap out of
// sight; and no box around a figure can cut it. The layout itself is
// measured in a real browser.
// ---------------------------------------------------------------------------

const tokens = (el: Element): string[] => (el.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);
const nbsp = (text: string | null): string => (text ?? "").replace(/ /g, " ");
/** A class that cuts what overflows the box, or keeps it from taking a second line. */
const CUTS = ["overflow-hidden", "overflow-clip", "truncate", "text-ellipsis", "line-clamp-1"];
const HEIGHT_CAP = /^(h|max-h)-/;

function line(per: "serving" | "meal", className?: string): HTMLElement {
  const { container } = render(
    <PerOneFiguresLine figures={{ energyKcal: 1480.4, proteinG: 112.5 }} per={per} className={className} />,
  );
  return container.querySelector<HTMLElement>(`[data-figures-line="${per}"]`)!;
}

describe("PerOneFiguresLine", () => {
  it.each([
    ["serving", "per serving"],
    ["meal", "per meal"],
  ] as const)("reads one %s's figures in full, and shows the basis from md only", (per, basis) => {
    const el = line(per);
    // Heard at every width, the basis included.
    expect(el.querySelector(".sr-only")!.textContent).toBe(`1480 kcal · 112.5 g protein ${basis}`);
    // Seen: each figure after its dot, then the word, the basis last.
    const energy = el.querySelector('[data-figure="energy"]')!;
    const protein = el.querySelector('[data-figure="protein"]')!;
    const words = el.querySelector("[data-figures-words]")!;
    const from = el.querySelector("[data-basis-from-md]")!;
    expect([energy, protein, words, from].map((piece) => nbsp(piece.textContent))).toEqual([
      "1480 kcal",
      "112.5 g",
      "protein",
      basis,
    ]);
    expect(energy.querySelector('[data-macro-dot="energy"]')).not.toBeNull();
    expect(protein.querySelector('[data-macro-dot="protein"]')).not.toBeNull();
    // Shown, and not heard twice.
    for (const piece of [energy, protein, words, from]) {
      expect(piece.closest('[aria-hidden="true"]')).not.toBeNull();
    }
    // The basis is hidden below md and shown from md: the whole token, never `md:hidden` or `hidden`.
    expect(tokens(from)).toEqual(["max-md:hidden"]);
  });

  it("never cuts a figure: words leave first, and a figure that does not fit takes the next line whole", () => {
    for (const per of ["serving", "meal"] as const) {
      const el = line(per);
      // The line itself may take a second line: it caps no height and cuts nothing.
      expect(tokens(el).filter((c) => CUTS.includes(c) || HEIGHT_CAP.test(c))).toEqual([]);
      expect(tokens(el)).toContain("flex-wrap");
      for (const figure of el.querySelectorAll<HTMLElement>("[data-figure]")) {
        // No figure cuts itself, and each keeps its dot and unit together.
        expect(tokens(figure).filter((c) => CUTS.includes(c))).toEqual([]);
        expect(tokens(figure)).toContain("shrink-0");
        // Every box between the figure and the line that hides what overflows is never narrower than its
        // widest piece, and holds the figure first, so what it hides is only what wraps after the figure.
        for (let box = figure.parentElement; box && box !== el; box = box.parentElement) {
          if (!tokens(box).some((c) => CUTS.includes(c))) continue;
          expect(tokens(box)).toContain("min-w-min");
          expect(tokens(box)).toContain("flex-wrap");
          expect(box.firstElementChild).toBe(figure);
        }
      }
      // The energy figure sits in no box that hides anything.
      const energy = el.querySelector<HTMLElement>('[data-figure="energy"]')!;
      for (let box = energy.parentElement; box && box !== el; box = box.parentElement) {
        expect(tokens(box).filter((c) => CUTS.includes(c))).toEqual([]);
      }
      // The words are what may leave. The protein figure, the word and the basis are three pieces of one
      // box, in that order, so the basis leaves first, the word second and the figure moves down last.
      const protein = el.querySelector<HTMLElement>('[data-figure="protein"]')!;
      const rest = protein.parentElement!;
      expect(Array.from(rest.children)).toEqual([
        protein,
        el.querySelector("[data-figures-words]"),
        el.querySelector("[data-basis-from-md]"),
      ]);
      // The box starts at no width and takes the room the line has left (`grow basis-0`), so it moves to
      // the next line only when its widest piece does not fit, not when all of it does not.
      expect(tokens(rest)).toEqual(expect.arrayContaining(["grow", "basis-0"]));
    }
  });

  it("draws a meal's line and a serving's line from the same classes, placed by its row", () => {
    const meal = line("meal");
    const serving = line("serving", "mt-1");
    expect(
      tokens(serving)
        .filter((c) => c !== "mt-1")
        .sort(),
    ).toEqual(tokens(meal).sort());
    expect(tokens(serving)).toContain("mt-1");
    expect(tokens(meal)).not.toContain("mt-1");
  });
});
