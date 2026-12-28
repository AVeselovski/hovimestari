"use client";

import {
  fieldErrorClass,
  fieldHintClass,
  labelClass,
  lineRoom,
  textareaClass,
  textareaGrowingClass,
  textareaShortClass,
} from "@/components/ui/styles";
import type { ReactElement } from "react";

const BOX = { tall: textareaClass, short: textareaShortClass, growing: textareaGrowingClass };

/**
 * A labelled text area with its line: the hint, or the refusal in its place,
 * its room always kept. The recipe editor's Method and Notes, and a saved
 * meal's description. `box` is how tall it starts: `short` for a few lines of
 * notes, `growing` for a text that is read where it is typed, so the box is
 * as tall as what it holds. `rows` is its height where the browser cannot
 * size a box by its text.
 */
export function ProseField({
  id,
  name,
  label,
  value,
  onChange,
  rows,
  box = "tall",
  hint,
  error,
}: {
  id: string;
  name: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  rows: number;
  box?: keyof typeof BOX;
  hint?: string;
  /** The refusal, in place of the hint. */
  error: string | null;
}): ReactElement {
  const lineId = `${id}-line`;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <textarea
        id={id}
        name={name}
        rows={rows}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-invalid={error !== null || undefined}
        aria-describedby={lineId}
        className={BOX[box]}
      />
      <p id={lineId} className={`${error !== null ? fieldErrorClass : fieldHintClass} ${lineRoom}`}>
        {error ?? hint ?? null}
      </p>
    </div>
  );
}
