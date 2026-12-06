"use client";

import { btnText } from "@/components/ui/styles";
import { useTranslations } from "next-intl";
import type { ReactElement } from "react";

// ---------------------------------------------------------------------------
// ListEmpty: the one way out of a Library list that nothing matches. Each
// list says its own line first ("No food matches."), then this one text
// button sits centred in the column under them, Clear search. 32 px from the
// last line's text to the button's 44 px target (the host's 24 px stack gap, the
// line's 12 px padding, and 4 px taken back here), so it reads as the way out
// of the whole list, not as part of the last section.
// ---------------------------------------------------------------------------

export function ListEmpty({ onClear }: { onClear: () => void }): ReactElement {
  const t = useTranslations("recipes.noMatch");
  return (
    <div data-list-empty="" className="-mt-1 flex justify-center">
      <button type="button" onClick={onClear} className={btnText}>
        {t("clear")}
      </button>
    </div>
  );
}
