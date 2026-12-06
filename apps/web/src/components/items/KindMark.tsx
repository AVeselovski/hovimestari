"use client";

import { Icon, type IconName } from "@/components/Icon";
import type { ItemKind } from "@/lib/itemKind";
import { useTranslations } from "next-intl";
import type { ReactElement, ReactNode } from "react";

// ---------------------------------------------------------------------------
// What kind a row stands for, at the start of its amount line.
//
// - `KindMark`: the 16 px slot, 6 px before the line's text. A cooking pot
//   for a recipe, a fork and knife for a saved meal, a person for an own
//   food, a database for a Fineli food, a barcode for an Open Food Facts
//   product, "≈" in the mono face for an estimate. Ink-muted and hidden from
//   assistive tech. The three foods are a food row's kinds (`sourceKind`),
//   so a food row of a known source is marked and their text starts at one
//   x. A source this build does not know is the unmarked `food`.
//   On the Day tab and in "From your library" a catalogue food is the one
//   kind `food` (`foodKind`), which has no glyph, and draws no slot and no
//   gap: its line is as wide as it would be with no marks at all. So in a
//   list there that mixes kinds, a marked row's text starts 22 px to the
//   right of a catalogue food's.
// - `KindLine`: an amount line with the slot in front when the kind has one.
//   The line's own classes (truncate, wrap, the mono face) go on its text, so
//   the slot never takes part in them.
// - `KindWord`: the kind spoken after the row's name, between commas:
//   "Shakshuka, Recipe, 1.5 servings", or "Rahka, Fineli food, 67 kcal".
//   Nothing for the unmarked catalogue food, and nothing for an estimate,
//   whose amount line already says "Estimate".
// - `KindLabel`: the legend. The glyph before a word that names the kind,
//   such as the Library's segment Recipes or the entry sheet's "Saved meal".
//   It also takes a plain `icon` for a word that names no row kind, such as
//   the Library's segment Foods, whose apple stands for every food. Such an
//   icon is never a row's mark and is never spoken.
//
// `KINDS` is the one table of what each kind draws and whether it is said.
// The glyphs are muted ink in both themes. No glyph takes a macro's hue or
// the accent.
//
// `kindSlot` and `kindLine` are class recipes, and recipes normally live in
// components/ui/styles/. These two stay here: only this file and the test
// helper that checks a list's slots read them.
// ---------------------------------------------------------------------------

interface KindDrawing {
  /** What the slot holds: an icon, "≈" in the mono face, or nothing. */
  glyph: IconName | "approx" | null;
  /** Whether a row says the kind after its name. */
  spoken: boolean;
}

const KINDS: Record<ItemKind, KindDrawing> = {
  recipe: { glyph: "kindRecipe", spoken: true },
  meal: { glyph: "kindMeal", spoken: true },
  ownFood: { glyph: "kindOwnFood", spoken: true },
  fineliFood: { glyph: "kindFineliFood", spoken: true },
  offFood: { glyph: "kindOffFood", spoken: true },
  food: { glyph: null, spoken: false },
  estimate: { glyph: "approx", spoken: false },
};

/** Whether the kind draws a glyph. The unmarked catalogue food, `food`, draws none. */
export function hasGlyph(kind: ItemKind): boolean {
  return KINDS[kind].glyph !== null;
}

/** The slot: 16 px wide, one small line tall, the glyph centred in it. */
export const kindSlot = "flex h-5 w-4 shrink-0 items-center justify-center text-ink-muted";

/** An amount line with the slot in front: 6 px between the slot and the text. With no slot, the gap is not drawn. */
export const kindLine = "flex items-start gap-1.5";

function Glyph({ kind }: { kind: ItemKind }): ReactNode {
  const t = useTranslations("figures");
  const glyph = KINDS[kind].glyph;
  if (glyph === null) return null;
  if (glyph === "approx") return <span className="font-mono text-sm leading-5">{t("approx")}</span>;
  return <Icon name={glyph} className="size-4" />;
}

/** The slot with the kind's glyph. Nothing at all for a kind with no glyph, so its line starts where its row's text does. */
export function KindMark({ kind }: { kind: ItemKind }): ReactElement | null {
  if (!hasGlyph(kind)) return null;
  return (
    <span aria-hidden="true" data-kind-slot={kind} className={kindSlot}>
      <Glyph kind={kind} />
    </span>
  );
}

export interface KindLineProps {
  kind: ItemKind;
  /** The line's place in its row, such as `mt-1`. */
  className?: string;
  /** The text's own classes, such as `truncate` or the mono face. */
  textClassName?: string;
  /** The text's id, for a control that names its detail by it. */
  textId?: string;
  children: ReactNode;
}

export function KindLine({ kind, className = "", textClassName = "", textId, children }: KindLineProps): ReactElement {
  return (
    <span data-kind-line={kind} className={`${kindLine} ${className}`}>
      <KindMark kind={kind} />
      <span id={textId} className={`block min-w-0 flex-1 ${textClassName}`}>
        {children}
      </span>
    </span>
  );
}

/** The kind, heard after the row's name between commas. Renders nothing for the unmarked `food` kind and an estimate. */
export function KindWord({ kind }: { kind: ItemKind }): ReactElement | null {
  const t = useTranslations("items");
  const tKind = useTranslations("items.kind");
  if (!KINDS[kind].spoken) return null;
  return (
    <span data-kind-word="" className="sr-only">
      {t("kindSpoken", { kind: tKind(kind) })}
    </span>
  );
}

/** The word a row's kind is said with, for a sentence built from the catalog. Empty for the unmarked `food` kind and an estimate. */
export function useKindWord(kind: ItemKind): string {
  const t = useTranslations("items.kind");
  return KINDS[kind].spoken ? t(kind) : "";
}

/** What a label draws before its word: a row kind's glyph, or a plain icon for a word that names no row kind. */
export type LabelGlyph = { kind: ItemKind; icon?: never } | { icon: IconName; kind?: never };

export type KindLabelProps = KindLabelCommon & LabelGlyph;

interface KindLabelCommon {
  /**
   * `muted` (the default) draws the glyph in muted ink. `inherit` draws it in
   * the word's own colour, for a control whose colour says its state, such
   * as a segment, chosen or not.
   */
  tone?: "muted" | "inherit";
  children: ReactNode;
}

/**
 * The glyph before a word that names the kind. A catalogue food has no glyph, and the word stands alone.
 * Top-aligned, so the inline box adds no descent under the line: a heading or the entry sheet's line
 * keeps its height with the glyph, measured in the browser.
 */
export function KindLabel({ kind, icon, tone = "muted", children }: KindLabelProps): ReactElement {
  const glyph =
    icon !== undefined ? (
      <Icon name={icon} className="size-4" />
    ) : kind !== undefined && hasGlyph(kind) ? (
      <Glyph kind={kind} />
    ) : null;
  return (
    <span data-kind-label={kind ?? icon} className="inline-flex items-center gap-1.5 align-top">
      {glyph && (
        <span aria-hidden="true" className={`flex shrink-0 items-center${tone === "muted" ? " text-ink-muted" : ""}`}>
          {glyph}
        </span>
      )}
      <span>{children}</span>
    </span>
  );
}
