import { Fragment, type ReactElement } from "react";
import type { ReadingDistances } from "./distanceCopy";

/**
 * A reading's two distances as a line shows them, each kept whole: a line
 * that wraps does so between the distances, never inside one. `end` is a
 * mark that closes the last distance, such as the full stop of a sentence,
 * and stays on its line. A line that already gives a screen reader its own
 * sentence uses this part alone, and so does the room such a line keeps.
 */
export function DistanceParts({
  parts: [energy, protein],
  end = "",
}: {
  parts: ReadingDistances["parts"];
  end?: string;
}): ReactElement {
  return (
    <Fragment>
      <span className="whitespace-nowrap">{energy} ·</span>{" "}
      <span className="whitespace-nowrap">
        {protein}
        {end}
      </span>
    </Fragment>
  );
}

/** The distances as shown, and as a screen reader hears them, as on the summary. */
export function Distances({ distances }: { distances: ReadingDistances }): ReactElement {
  return (
    <Fragment>
      <span aria-hidden="true">
        <DistanceParts parts={distances.parts} />
      </span>
      <span className="sr-only">{distances.spoken}</span>
    </Fragment>
  );
}
