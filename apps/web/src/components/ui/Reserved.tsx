import type { ReactElement, ReactNode } from "react";

// ---------------------------------------------------------------------------
// Reserved: text that keeps the room of its longest forms whatever it holds.
// Each form is laid invisibly in the same grid cell, under the text shown, so
// a line that changes its words never changes its height, at any width. A
// form is a string, or an element marked up as the shown text is,
// for a line whose wrapping depends on its markup. The
// forms are `invisible` and `aria-hidden`, so a screen reader hears only what
// shows.
//
// StableLabel is the same technique for a button's two labels.
// ---------------------------------------------------------------------------

export function Reserved({
  longest,
  children,
  className,
}: {
  /** The forms whose room the line keeps: strings, a string given twice laid once, or elements. */
  longest: readonly (string | ReactElement)[];
  children: ReactNode;
  className: string;
}): ReactElement {
  const forms = [...new Set(longest)];
  return (
    <span data-reserved="" className={`grid ${className}`}>
      {forms.map((form, i) => (
        // A line keeps its forms or adds to their end, so a form keeps its place and its key.
        <span key={i} aria-hidden="true" className="invisible [grid-area:1/1]">
          {form}
        </span>
      ))}
      <span className="[grid-area:1/1]">{children}</span>
    </span>
  );
}
