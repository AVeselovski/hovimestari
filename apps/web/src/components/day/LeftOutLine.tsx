"use client";

import { joinNames } from "@/lib/copyList";
import { leftOutInEffect } from "@/lib/leftOut";
import { leftOutSize, type ListLeftOut } from "@hovimestari/types";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// LeftOutLine: "Left out: Saved meals and Calori." What the gap's list and
// every fill leave out, one small muted line. The kinds come first, in the
// order the choice stores them, then the sources as the meals write them,
// joined as British English joins a list (`joinNames`). It names only what
// takes effect (`leftOutInEffect`): with Saved meals left out, no source.
// Nothing renders while nothing is left out. It is not a button: Filter, in the row above it, changes the
// choice.
// ---------------------------------------------------------------------------

export interface LeftOutLineProps {
  leftOut: ListLeftOut;
  className?: string;
}

export function LeftOutLine({ leftOut, className = "" }: LeftOutLineProps): ReactElement | null {
  const t = useTranslations("day.leftOut");
  const named = leftOutInEffect(leftOut);
  if (leftOutSize(named) === 0) return null;
  const names = joinNames([...named.kinds.map((kind) => t(`kinds.${kind}`)), ...named.sources]);
  return (
    <p data-left-out-line="" className={`text-sm text-ink-muted ${className}`}>
      {t("line", { names })}
    </p>
  );
}
