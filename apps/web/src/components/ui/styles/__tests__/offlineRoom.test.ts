import fs from "node:fs";
import path from "node:path";
import { PAGE_TOAST_END_CLASS, PAGE_TOAST_END_HALF_CLASS, PAGE_VERTICAL_PADDING_CLASS } from "../../PageContainer";
import { offlineStrip, offlineStripFace, offlineStripGuestLine, offlineStripLine, scrollAreaEnd } from "../toasts";

// The offline strip is laid over the bottom of the page's scroll area. It
// reaches its height plus its hang up from that edge. Every end room a page
// can keep must be at least that reach, or the strip covers the page's last
// box with the page scrolled to its end. A bottom inset counts too: the line
// hangs above it, so the scroll area must keep it at its end. jsdom has no
// layout, so this adds up the tokens the strip and the end rooms are made of,
// as DayTab.test.tsx does for summary-stays. docs/app/shell.md#offline holds
// what the browser sweep measured.

const css = fs.readFileSync(path.resolve(__dirname, "../../../../app/globals.css"), "utf8");

/** The `@theme` block, where the tokens are declared once. */
const theme = css.slice(css.indexOf("@theme"), css.indexOf("\n}", css.indexOf("@theme")));
/** The `:root` block from md that sets the page's end room. */
const mdBlock = css.match(/@media \(width >= 48rem\) \{\s*:root \{([^}]*--spacing-page-end[^}]*)\}/)?.[1] ?? "";

function declared(block: string, name: string): string {
  const m = block.match(new RegExp(`${name}:\\s*([^;]+);`));
  if (!m) throw new Error(`no ${name}`);
  return m[1].trim();
}

/**
 * A token's value in rem, with `var()` and `calc()` worked out from the theme's own tokens. `inset` is the
 * device's bottom inset in rem, which `--safe-bottom` reads.
 */
function rem(expr: string, inset = 0): number {
  const flat = expr.replace(/var\((--[\w-]+)\)/g, (_, name: string) =>
    name === "--safe-bottom" ? `(${inset})` : `(${rem(declared(theme, name), inset)})`,
  );
  const arithmetic = flat.replace(/calc\(/g, "(").replace(/rem/g, "");
  if (!/^[\d.\s()+\-*/]+$/.test(arithmetic)) throw new Error(`cannot add up ${expr}`);
  return Number(new Function(`return (${arithmetic});`)());
}
const token = (name: string): number => rem(declared(theme, name));

const tokens = (className: string): string[] => className.split(/\s+/).filter(Boolean);

/**
 * The CSS value of the one class in `className` for `utility` at a breakpoint: `""` for the base, `"md:"` from md.
 * An arbitrary value (`bottom-[calc(...)]`) gives its calc, a variable (`pb-(--x)`) gives `var(--x)`, none gives 0.
 */
function valueOf(className: string, utility: string, at: "" | "md:"): string {
  const found = tokens(className).filter((c) => c.startsWith(`${at}${utility}-`));
  if (found.length > 1) throw new Error(`more than one ${at}${utility} in ${className}`);
  if (found.length === 0) return "0";
  const value = found[0].slice(`${at}${utility}-`.length);
  if (value.startsWith("[") && value.endsWith("]")) return value.slice(1, -1);
  if (value.startsWith("(") && value.endsWith(")")) return `var${value}`;
  throw new Error(`cannot read ${found[0]}`);
}

/** Tailwind's `text-sm` line height, `--text-sm--line-height` (calc(1.25 / 0.875) of 0.875rem), in rem. */
const TEXT_SM_LINE_HEIGHT = 1.25;
/** The strip's rule, 1px above and below its text, in rem. */
const RULE = 1 / 16;

/**
 * How far up from the screen's bottom edge the app's scroll area, `<main>`, ends. Below md it ends at the tab bar,
 * whose cell is `--spacing-tab-bar` over its `--safe-bottom` padding (TabBar.tsx). From md it runs to the edge.
 */
const AREA_BOTTOM = { "": "calc(var(--spacing-tab-bar) + var(--safe-bottom))", "md:": "0" } as const;

/** Bottom insets to add up with, in px: none, an iPad's, a phone on its side, a phone's home indicator. */
const INSETS = [0, 20, 21, 34];

const strip = token("--spacing-offline-strip");
const hang = token("--spacing-hang");
const hangMd = token("--spacing-hang-md");
const reachPhone = strip + hang;
const reachMd = strip + hangMd;
const reachGuest = strip + hang;

describe("the room the offline strip needs", () => {
  it("draws the strip at its token's height, with nothing of its own that adds to it", () => {
    for (const face of [offlineStrip, offlineStripFace]) {
      const classes = tokens(face);
      expect(classes).toEqual(expect.arrayContaining(["min-h-offline-strip", "items-center", "text-sm", "border"]));
      // Padding or a height of its own would make the strip taller than the token the end rooms add up.
      expect(classes.filter((c) => /^(md:)?(p[ytb]?-|h-|min-h-|max-h-|leading-)/.test(c))).toEqual([
        "min-h-offline-strip",
      ]);
    }
    // One line of text-sm and the rule above and below it fit inside the token.
    expect(tokens(offlineStripFace)).toContain("text-sm");
    expect(TEXT_SM_LINE_HEIGHT + 2 * RULE).toBeLessThanOrEqual(strip);
  });

  it("hangs the strip by the hang tokens", () => {
    expect(tokens(offlineStripLine)).toEqual(
      expect.arrayContaining([
        "bottom-[calc(var(--spacing-tab-bar)+var(--safe-bottom)+var(--spacing-hang))]",
        "md:bottom-[calc(var(--safe-bottom)+var(--spacing-hang-md))]",
      ]),
    );
    expect(tokens(offlineStripGuestLine)).toContain("bottom-[calc(var(--safe-bottom)+var(--spacing-hang))]");
  });

  it("keeps the plain end room at least the strip's reach, on a phone and from md", () => {
    expect(tokens(PAGE_VERTICAL_PADDING_CLASS)).toContain("pb-page-end");
    expect(token("--spacing-page-end")).toBeGreaterThanOrEqual(reachPhone);
    expect(mdBlock).not.toBe("");
    expect(rem(declared(mdBlock, "--spacing-page-end"))).toBeGreaterThanOrEqual(reachMd);
  });

  it("keeps a toast's end rooms, whole and half, at least the strip's reach at every width", () => {
    expect(PAGE_TOAST_END_CLASS).toBe("pb-toast-clearance");
    expect(PAGE_TOAST_END_HALF_CLASS).toBe("pb-toast-clearance-half");
    for (const name of ["--spacing-toast-clearance", "--spacing-toast-clearance-half"]) {
      expect(token(name)).toBeGreaterThanOrEqual(Math.max(reachPhone, reachMd));
    }
  });

  it("keeps a guest page's end room at least the guest strip's reach", () => {
    expect(token("--spacing-guest-end")).toBeGreaterThanOrEqual(reachGuest);
  });

  it("clears every end room over a bottom inset too, on a phone and from md, because the scroll area keeps the inset", () => {
    const rooms = {
      "": ["--spacing-page-end", "--spacing-toast-clearance", "--spacing-toast-clearance-half"].map(token),
      "md:": [
        rem(declared(mdBlock, "--spacing-page-end")),
        token("--spacing-toast-clearance"),
        token("--spacing-toast-clearance-half"),
      ],
    };
    for (const at of ["", "md:"] as const) {
      for (const px of INSETS) {
        const inset = px / 16;
        // Where the line sits above the screen's edge, less where the scroll area ends and the room it keeps there.
        const reach =
          rem(valueOf(offlineStripLine, "bottom", at), inset) -
          rem(AREA_BOTTOM[at], inset) -
          rem(valueOf(scrollAreaEnd, "pb", at), inset) +
          strip;
        for (const room of rooms[at]) expect({ at, px, room: room >= reach - 1e-9 }).toEqual({ at, px, room: true });
      }
    }
  });
});
