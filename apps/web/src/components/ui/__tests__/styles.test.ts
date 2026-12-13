import {
  btnText,
  btnTextDanger,
  cardPadClass,
  cardPadDenseClass,
  dayEntriesHead,
  dayEntriesHeadButton,
  dayEntriesHeading,
  dayHeadLine,
  formStack,
  iconButtonOff,
  iconButtonOn,
  lineRoom,
  listRow,
  pairRow,
  rowBleedPage,
  rowControlProps,
  rowControlShape,
  rowControlWash,
  rowEdgeEnd,
  rowEdges,
  rowEdgeStart,
  rowList,
  rowListTable,
  rowMain,
  rowMainEdges,
  rowTrailSlotEdge,
  sectionStart,
  sectionStartWhenFilled,
  segmentedTray,
  sheetBodyClass,
  sheetChipRow,
  sheetChipRowWrapping,
  sheetFooter,
  sheetHeader,
  sheetPopup,
  sheetPopupStacked,
} from "@/components/ui/styles";
import fs from "node:fs";
import path from "node:path";

const tokens = (recipe: string) => recipe.split(/\s+/);

describe("text buttons", () => {
  it.each([
    ["btnText", btnText],
    ["btnTextDanger", btnTextDanger],
  ])("%s answers a hover and a press by filling in its underline", (_name, recipe) => {
    const list = tokens(recipe);
    const rest = list.find((t) => t.startsWith("decoration-"));
    const hover = list.find((t) => t.startsWith("hover:decoration-"));
    const active = list.find((t) => t.startsWith("active:decoration-"));
    expect(rest).toBeDefined();
    expect(hover).toBeDefined();
    expect(active).toBe(`active:${hover?.slice("hover:".length)}`);
    // The underline at rest is lighter than under the finger.
    expect(hover?.slice("hover:".length)).not.toBe(rest);
  });

  // The underline is what marks the words as a button, so at rest it is a mark that reaches
  // 3 to 1 (themeColors.test.ts): the control edge, or the accent at 70 %.
  it("rest on underlines that can be seen", () => {
    expect(tokens(btnText)).toContain("decoration-field-rule");
    expect(tokens(btnTextDanger)).toContain("decoration-accent/70");
  });
});

describe("an outlined button's colours", () => {
  // A dimmed button (`aria-disabled`), such as Fill while the app asks for today, answers no pointer.
  it.each([
    ["iconButtonOff", iconButtonOff],
    ["iconButtonOn", iconButtonOn],
  ])("%s darkens on a hover or a press only while it is available", (_name, recipe) => {
    const answers = tokens(recipe).filter((t) => /(?:^|:)(?:hover|active):/.test(t));
    for (const t of answers) expect(t.startsWith("not-aria-disabled:")).toBe(true);
  });

  it("darkens the plain colours on a hover and a press", () => {
    expect(tokens(iconButtonOff)).toEqual(
      expect.arrayContaining(["not-aria-disabled:hover:bg-surface", "not-aria-disabled:active:bg-surface"]),
    );
  });
});

describe("segmented tray", () => {
  it("has the control edge, not a decoration rule", () => {
    expect(tokens(segmentedTray)).toContain("border-field-rule");
    expect(tokens(segmentedTray)).not.toContain("border-rule");
  });
});

describe("a form's density", () => {
  it("keeps one line of room under a field", () => {
    // One line of room, and the hook that lets a last line be the room above a sheet's footer.
    expect(lineRoom).toBe("min-h-5 field-line");
  });

  // The reserved line already sets a field apart: 8 px to the next field, 16 before a section.
  it("puts 8 px between fields and 16 before a section, on a phone and from md", () => {
    expect(tokens(formStack)).toEqual(["flex", "flex-col", "gap-2"]);
    expect(tokens(sectionStart)).toEqual(["mt-2"]);
    // A line that starts a section only while filled: 16 px when filled, and the stack's 8 px gap taken back when empty.
    expect(tokens(sectionStartWhenFilled)).toEqual(["mt-2", "empty:-mt-2"]);
    expect(tokens(pairRow)).toEqual(expect.arrayContaining(["flex-col", "gap-2", "md:gap-y-2"]));
    expect(tokens(pairRow)).not.toContain("space-y-3");
  });
});

describe("the Day tab's head lines", () => {
  const belowLg = (recipe: string) => tokens(recipe).filter((t) => !t.startsWith("lg:"));

  it("keeps the phone's Entries row as it was: everything the lg line adds is lg only", () => {
    expect(belowLg(dayEntriesHead)).toEqual(tokens("flex min-h-11 items-center justify-between gap-3"));
    // The heading's base is the section label, the button's is btnText, set beside it.
    expect(
      tokens(dayEntriesHeading)
        .filter((t) => t !== "section-label")
        .every((t) => t.startsWith("lg:")),
    ).toBe(true);
    expect(tokens(dayEntriesHeadButton).every((t) => t.startsWith("lg:"))).toBe(true);
  });

  it("puts the Entries heading on the same line as the summary's heads from lg", () => {
    // Tailwind reads whole class strings, so the line is written in both recipes.
    // From md the summary's head line is this height, and from lg the Entries heading's.
    const md = tokens(dayHeadLine)
      .filter((t) => t.startsWith("md:"))
      .map((t) => t.slice(3));
    const lg = tokens(dayEntriesHeading)
      .filter((t) => t.startsWith("lg:"))
      .map((t) => t.slice(3));
    const lineOf = (list: string[]) => list.filter((t) => t.startsWith("min-h-"));
    expect(lineOf(lg)).toEqual(lineOf(md));
    expect(lineOf(lg)).toHaveLength(1);
    expect(lg).toEqual(expect.arrayContaining(["flex", "items-center"]));
    expect(tokens(dayHeadLine)).toEqual(expect.arrayContaining(["flex", "items-center"]));
  });

  it("is the line the summary's macro heads sit on", () => {
    const source = fs.readFileSync(path.resolve(__dirname, "../../day/DaySummary.tsx"), "utf8");
    expect(source).toContain("className={`${dayHeadLine} justify-between gap-3`}");
  });
});

describe("a row of chips in a sheet", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");
  const pad = "(--sheet-pad-x)";

  it("takes the sheet's inline padding from the one token the header, body and footer pad by", () => {
    for (const recipe of [sheetHeader, sheetFooter, sheetBodyClass({ header: true, footer: true })]) {
      expect(tokens(recipe)).toContain(`px-${pad}`);
      // No second value beside it that could drift, at any width.
      expect(tokens(recipe).filter((t) => /(^|:)px-/.test(t))).toEqual([`px-${pad}`]);
    }
    expect(css).toMatch(/--sheet-pad-x: 1\.25rem;/);
    expect(css).toMatch(/@media \(width >= 48rem\) \{\s*:root \{[^}]*--sheet-pad-x: 1\.5rem;/);
  });

  it("bleeds to the sheet's edges by that padding and pads itself back by it, and stops a chip focus reveals at the fields' edge", () => {
    expect(tokens(sheetChipRow)).toEqual(
      expect.arrayContaining([
        `-mx-${pad}`,
        `px-${pad}`,
        `scroll-px-${pad}`,
        "overflow-x-auto",
        "py-1",
        "no-scrollbar",
      ]),
    );
    expect(tokens(sheetChipRow).filter((t) => /^-?(m|p|scroll-p)x-/.test(t))).toEqual([
      `-mx-${pad}`,
      `scroll-px-${pad}`,
      `px-${pad}`,
    ]);
  });

  it("stays inside the body's padding from md, where it wraps and clips nothing", () => {
    const md = tokens(sheetChipRowWrapping).filter((t) => t.startsWith("md:"));
    expect(md).toEqual(expect.arrayContaining(["md:mx-0", "md:px-0", "md:flex-wrap", "md:overflow-x-visible"]));
  });
});

describe("the row form", () => {
  const css = fs.readFileSync(path.resolve(__dirname, "../../../app/globals.css"), "utf8");
  const root = css.slice(css.indexOf(":root {"), css.indexOf("}", css.indexOf(":root {")));
  /** A custom variant's whole definition, from its name to the next variant or block. */
  const variant = (name: string) => {
    const at = css.indexOf(`@custom-variant ${name} `);
    expect(at).toBeGreaterThan(-1);
    const next = css.slice(at + 1).search(/\n(?:@custom-variant|\/\*|:root|@theme)/);
    return css.slice(at, next === -1 ? undefined : at + 1 + next);
  };
  const BLEED = /^(?:md:)?\[--row-bleed-([lr]):(.+)\]$/;

  it("bleeds nothing where no container sets a bleed", () => {
    expect(root).toMatch(/--row-bleed-l: 0px;/);
    expect(root).toMatch(/--row-bleed-r: 0px;/);
  });

  it("reaches past the column by the bleed its container sets, on both sides, a table by its width too", () => {
    expect(tokens(rowList)).toEqual(expect.arrayContaining(["-ml-(--row-bleed-l)", "-mr-(--row-bleed-r)"]));
    expect(tokens(rowListTable)).toEqual(expect.arrayContaining(tokens(rowList)));
    expect(rowListTable).toMatch(/w-\[calc\(100%\+var\(--row-bleed-l\)\+var\(--row-bleed-r\)\)\]/);
    // Every container sets both sides, at every size it sets one.
    for (const container of [rowBleedPage, sheetPopup, sheetPopupStacked, cardPadClass, cardPadDenseClass]) {
      const set = tokens(container)
        .map((t) => BLEED.exec(t))
        .filter((m): m is RegExpExecArray => m !== null);
      expect(set.filter((m) => m[1] === "l").length).toBeGreaterThan(0);
      expect(set.filter((m) => m[1] === "l").length).toBe(set.filter((m) => m[1] === "r").length);
    }
  });

  it("bleeds a card by its own padding at each size, so its rows meet its border", () => {
    for (const card of [cardPadClass, cardPadDenseClass]) {
      for (const size of ["", "md:"]) {
        const pad = tokens(card).find((t) => new RegExp(`^${size}p-(\\d+)$`).test(t));
        if (pad === undefined) continue;
        const n = pad.slice(size.length + 2);
        expect(tokens(card)).toEqual(
          expect.arrayContaining([`${size}[--row-bleed-l:--spacing(${n})]`, `${size}[--row-bleed-r:--spacing(${n})]`]),
        );
      }
    }
  });

  it("washes the whole row from the main control's own layer, under the row's content and never catching a press", () => {
    // The row is the positioned box, and its own stacking context, so the layer sits behind its content.
    expect(tokens(listRow)).toEqual(expect.arrayContaining(["relative", "isolate"]));
    // The main control is not positioned, so its layer fills the row, not the control.
    expect(tokens(rowMain).filter((t) => /^(?:relative|absolute|fixed|sticky)$/.test(t))).toEqual([]);
    expect(tokens(rowMain)).toEqual(
      expect.arrayContaining(["before:absolute", "before:inset-0", "before:-z-10", "before:pointer-events-none"]),
    );
    // Nothing reads the row's children or its list: a press washes from the control's own state.
    expect(rowMain).not.toMatch(/(?:^|[\s:])(?:has|group|peer)-/);
  });

  it("washes in one colour everywhere: every wash is the row's wash", () => {
    for (const recipe of [rowMain, rowControlWash]) {
      const fills = tokens(recipe).filter((t) => /(?:^|:)bg-/.test(t));
      expect(fills.length).toBeGreaterThan(0);
      for (const fill of fills) expect(fill).toMatch(/bg-\(--row-wash\)$/);
    }
    // A row washes whole while its main control is busy, and only then: a second control's send shows on its own shape.
    expect(tokens(rowMain).filter((t) => t.includes("busy"))).toEqual(["aria-busy:before:bg-(--row-wash)"]);
  });

  it("hovers only on a device that hovers, and presses and hovers nothing disabled, with one guard for all four", () => {
    const guard = ':not(:disabled, [aria-disabled="true"], [data-disabled])';
    for (const name of ["row-press", "row-hover", "control-press", "control-hover"]) {
      expect(variant(name)).toContain(guard);
      expect(variant(name).split(":not(").length - 1).toBe(1);
    }
    for (const name of ["row-hover", "control-hover"]) expect(variant(name)).toMatch(/@media \(hover: hover\)/);
    for (const name of ["row-press", "control-press"]) expect(variant(name)).not.toMatch(/@media/);
    expect(variant("control-press")).toMatch(/\[data-row-control\]:active/);
    expect(variant("control-focus")).toMatch(/\[data-row-control\]:focus-visible/);
  });

  it("draws a second control on its own 44 px shape, which its focus outlines", () => {
    expect(tokens(rowControlShape)).toEqual(expect.arrayContaining(["size-11", "control-focus:outline-2"]));
    // The shape is the same with or without the wash, so "+" can bring its own fill.
    expect(tokens(rowControlWash).filter((t) => tokens(rowControlShape).includes(t))).toEqual([]);
    const props = rowControlProps("pr-(--row-bleed-r)");
    expect(props["data-row-control"]).toBe("");
    expect(tokens(props.className)).toEqual(expect.arrayContaining(["shrink-0", "pr-(--row-bleed-r)"]));
  });

  it("washes on a surface the row does not stand on: the stacked sheet's wash differs from its background", () => {
    const fill = (recipe: string) =>
      tokens(recipe)
        .find((t) => /^bg-[a-z-]+$/.test(t))!
        .slice(3);
    const wash = (recipe: string) => /\[--row-wash:var\(--color-([a-z-]+)\)\]/.exec(recipe)?.[1];
    for (const popup of [sheetPopup, sheetPopupStacked]) {
      expect(wash(popup)).toBeDefined();
      expect(wash(popup)).not.toBe(fill(popup));
    }
    // On the page a row stands on the page's background.
    const pageWash = /--row-wash: var\(--color-([a-z-]+)\);/.exec(root)?.[1];
    expect(pageWash).toBeDefined();
    expect(pageWash).not.toBe("bg");
  });

  it("pads the main control by both edges alone in its row, and by its start before a trailing control", () => {
    expect(rowMainEdges(false)).toBe(rowEdges);
    expect(rowMainEdges(true)).toBe(rowEdgeStart);
    expect(tokens(rowEdges)).toEqual(expect.arrayContaining([rowEdgeStart, rowEdgeEnd]));
  });

  it("ends a row's trailing slot at the row's content edge: its width plus the gutter, padded back by the gutter", () => {
    expect(tokens(rowTrailSlotEdge)).toContain(rowEdgeEnd);
    expect(tokens(rowTrailSlotEdge).find((t) => t.startsWith("w-"))).toMatch(/\+var\(--row-bleed-r\)\)\]$/);
  });
});
