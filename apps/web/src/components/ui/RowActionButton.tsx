"use client";

import { Icon, type IconName } from "@/components/Icon";
import { iconButtonOff, iconButtonOn, rowActionButton, rowActionIcon } from "@/components/ui/styles";
import type { ButtonHTMLAttributes, ReactElement, ReactNode } from "react";

// ---------------------------------------------------------------------------
// RowActionButton: an icon and a word in one outline, in a row of text
// actions, such as Filter and Fill in the Day tab's library heading. The
// `rowActionButton` recipe sets its size, and `iconButtonOff` or, while `on`,
// `iconButtonOn` its colours, so it is one box in both. Anything after the
// word, such as a `cornerBadge`, goes in `children` after it.
// ---------------------------------------------------------------------------

export interface RowActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "type"> {
  icon: IconName;
  /** In the accent, while what the button opens is in force. */
  on?: boolean;
  /** The word, then anything that hangs on the button. */
  children: ReactNode;
}

export function RowActionButton({ icon, on = false, children, ...button }: RowActionButtonProps): ReactElement {
  return (
    <button type="button" {...button} className={`${rowActionButton} ${on ? iconButtonOn : iconButtonOff}`}>
      <Icon name={icon} className={rowActionIcon} />
      {children}
    </button>
  );
}
