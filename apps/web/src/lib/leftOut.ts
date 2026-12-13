import { NOTHING_LEFT_OUT, type ListLeftOut } from "@hovimestari/types";

// ---------------------------------------------------------------------------
// What the gap's list and every fill leave out, read from an answer. The
// web reads these answers as plain casts, not through their schemas, so a
// server from before the choice existed answers without the fields. Every
// read goes through these three functions, which answer "nothing left out"
// and 0 for a field that is not there.
// ---------------------------------------------------------------------------

/** An answer that may carry what was left out: a suggestions list, a proposal or alternatives. */
interface LeftOutAnswer {
  leftOut?: ListLeftOut | null;
  leftOutCount?: number | null;
}

/** A choice as it may arrive: whole, or with a part missing. */
function wholeLeftOut(value: Partial<ListLeftOut> | null | undefined): ListLeftOut {
  if (value === null || value === undefined) return NOTHING_LEFT_OUT;
  const kinds = Array.isArray(value.kinds) ? value.kinds : [];
  const sources = Array.isArray(value.sources) ? value.sources : [];
  return kinds.length === 0 && sources.length === 0 ? NOTHING_LEFT_OUT : { kinds, sources };
}

/** The choice an answer was built under, or null when the answer does not say, as a server from before it. */
export function answeredLeftOut(answer: LeftOutAnswer): ListLeftOut | null {
  return answer.leftOut === null || answer.leftOut === undefined ? null : wholeLeftOut(answer.leftOut);
}

/** The choice an answer was built under. Nothing left out when the answer does not say. */
export function leftOutOf(answer: LeftOutAnswer): ListLeftOut {
  return answeredLeftOut(answer) ?? NOTHING_LEFT_OUT;
}

/**
 * What of a choice takes effect, the part the line names and Filter counts. With Saved meals left out as a kind,
 * no saved meal is listed, so a left-out source adds nothing and is neither named nor counted. The stored choice
 * keeps it, so it is back once Saved meals is listed again.
 */
export function leftOutInEffect(leftOut: ListLeftOut): ListLeftOut {
  return leftOut.kinds.includes("saved_meal") && leftOut.sources.length > 0
    ? { kinds: leftOut.kinds, sources: [] }
    : leftOut;
}

/** How many library items a suggestions answer left out. 0 when the answer does not say. */
export function leftOutCountOf(answer: LeftOutAnswer): number {
  return typeof answer.leftOutCount === "number" ? answer.leftOutCount : 0;
}

/** The choice stored on the account. Nothing left out when the account does not say. */
export function listLeftOutOf(me: { listLeftOut?: ListLeftOut | null } | null | undefined): ListLeftOut {
  return wholeLeftOut(me?.listLeftOut);
}

/** The choice as one string, for a query key: two choices that are the same give the same key. */
export function leftOutKey(leftOut: ListLeftOut): string {
  return JSON.stringify([leftOut.kinds, leftOut.sources]);
}
