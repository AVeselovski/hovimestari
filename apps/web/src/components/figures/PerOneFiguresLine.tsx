"use client";

import { MacroDot } from "@/components/figures/MacroDot";
import { figuresLine, figuresLinePiece, figuresLineRest } from "@/components/ui/styles";
import { formatKcal, formatMacroGrams } from "@/lib/foodFormat";
import type { Figures } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// PerOneFiguresLine: the calories and protein of one of a thing, one serving
// of a recipe or one saved meal, in that thing's row. Each figure sits after
// its dot in the macro's hue, in the monospaced face. The Library's recipe
// and meal rows and the log sheet's recipe and meal rows all draw it, so
// meals and recipes read the same.
//
// One rule for the basis: figures for one of a thing name it from `md`
// only. On a phone the line reads "365 kcal" and "21.8 g protein", and from
// `md` it ends "per serving" or "per meal". Read aloud it always does. The
// row says what the one is: its kind mark, and the list it sits in.
//
// Words leave first, and a figure never does. Where the line is narrow, the
// basis leaves first, then the word "protein", each whole. Both figures,
// each after its dot with its unit, always show. Where even the two figures
// do not fit on one line, such as an archived meal's row beside Restore at
// 320 px, the protein figure moves to a second line whole, with the words
// that fit there. The protein figure, the word and the basis are three
// pieces of one `figuresLineRest`, which is never narrower than its widest
// piece. So where a word is wider than the figure, the figure moves down by
// that difference early rather than being cut.
// ---------------------------------------------------------------------------

export interface PerOneFiguresLineProps {
  figures: Pick<Figures, "energyKcal" | "proteinG">;
  /** What the figures are for one of. */
  per: "serving" | "meal";
  /** The line's place in its row, such as `mt-1`, as `KindLine` takes it. */
  className?: string;
}

export function PerOneFiguresLine({ figures, per, className = "" }: PerOneFiguresLineProps): ReactElement {
  const t = useTranslations("figures");
  const kcal = formatKcal(figures.energyKcal);
  const protein = formatMacroGrams(figures.proteinG);
  return (
    <span data-figures-line={per} className={`${className} ${figuresLine}`}>
      <span className="sr-only">{t("perOneSpoken", { kcal, protein, per })}</span>
      <span aria-hidden="true" data-figure="energy" className={figuresLinePiece}>
        <MacroDot macro="energy" />
        {t("kcal", { value: kcal })}
      </span>
      <span aria-hidden="true" data-figures-rest="" className={figuresLineRest}>
        <span data-figure="protein" className={figuresLinePiece}>
          <MacroDot macro="protein" />
          {t("grams", { value: protein })}
        </span>
        <span data-figures-words="">{t("proteinWord")}</span>{" "}
        <span data-basis-from-md="" className="max-md:hidden">
          {t("perOne", { per })}
        </span>
      </span>
    </span>
  );
}
