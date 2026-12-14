import {
  fieldErrorClass,
  fieldHintClass,
  inputClass,
  labelClass,
  lineHeld,
  lineLayer,
  lineRoom,
  lineStack,
} from "@/components/ui/styles";
import type { InputHTMLAttributes, ReactElement } from "react";

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id" | "name"> {
  id: string;
  /** The field's name, which password managers read alongside `autoComplete`. */
  name: string;
  label: string;
  hint?: string;
  /**
   * Whether the hint applies now, for a hint that comes and goes. Given, the
   * hint keeps its room whenever it is not what the line shows: hidden
   * (`lineHeld`) while it does not apply, and under a refusal, so the line
   * holds its height as the hint comes and goes and as a refusal shows.
   * Left out, the hint always applies and a refusal takes its place.
   */
  hintShown?: boolean;
  error?: string | null;
}

/**
 * A labelled input with one line under it for its hint or its error. The
 * line's room is always there, so an error appearing moves nothing below it.
 * A hint that comes and goes (`hintShown`) keeps its own room, however many
 * lines it takes.
 */
export function Field({ id, label, hint, hintShown, error, ...input }: FieldProps): ReactElement {
  const lineId = `${id}-line`;
  const line = error ?? (hintShown === false ? undefined : hint);
  // A hint that comes and goes, while the line shows something else or nothing.
  const held = hintShown !== undefined && hint !== undefined && line !== hint;
  return (
    <div>
      <label htmlFor={id} className={labelClass}>
        {label}
      </label>
      <input
        id={id}
        className={inputClass}
        aria-invalid={error ? true : undefined}
        aria-describedby={line ? lineId : undefined}
        {...input}
      />
      <p
        id={lineId}
        className={`${error ? fieldErrorClass : fieldHintClass} ${lineRoom}${held ? ` ${lineStack}` : ""}`}
      >
        {held ? (
          <>
            {line && <span className={lineLayer}>{line}</span>}
            <span className={lineHeld} aria-hidden="true">
              {hint}
            </span>
          </>
        ) : (
          line
        )}
      </p>
    </div>
  );
}
