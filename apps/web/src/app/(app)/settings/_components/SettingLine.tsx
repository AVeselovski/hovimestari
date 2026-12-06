"use client";

import { fieldErrorClass, fieldHintClass, lineRoom } from "@/components/ui/styles";
import type { ReactElement } from "react";

/**
 * The line under a setting saved as soon as it is chosen: its hint, or why
 * the save failed. The two share one cell, and the hint stays in it unseen
 * while the failure shows, so the line keeps the hint's room and a failure
 * moves nothing under it, however the hint wraps.
 */
export function SettingLine({ id, hint, error }: { id: string; hint: string; error: string | null }): ReactElement {
  return (
    <p
      id={id}
      role={error ? "alert" : undefined}
      className={`grid ${error ? fieldErrorClass : fieldHintClass} ${lineRoom}`}
    >
      <span className="[grid-area:1/1]">{error ?? hint}</span>
      {error && (
        <span aria-hidden="true" className="invisible [grid-area:1/1]">
          {hint}
        </span>
      )}
    </p>
  );
}
