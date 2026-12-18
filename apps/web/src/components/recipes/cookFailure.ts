import { getErrorCode, getErrorLine } from "@/lib/errors";
import type { ErrorCode } from "@hovimestari/types";
import type { CookDraftLine } from "./cookDraft";

// ---------------------------------------------------------------------------
// Where a refusal of the batch sheet's request lands, read from the error
// alone. The sheet applies it: new ids for an id another account holds,
// a line's refusal under that line, a field's under that field, anything
// else in the footer.
// ---------------------------------------------------------------------------

/** A field of the batch sheet a refusal can stand under. */
export type CookField = "date" | "servings" | "lines" | "figures" | "entries";

/** Which field a refusal the server answered belongs under. A code not listed goes to the footer. */
const FIELD_OF: Partial<Record<ErrorCode, CookField>> = {
  invalid_date: "date",
  recipe_servings_invalid: "servings",
  recipe_lines_required: "lines",
  recipe_lines_too_many: "lines",
  recipe_serving_too_large: "figures",
  cook_entries_required: "entries",
};

/** The refusals that mean another account holds an id the app made. */
const ID_TAKEN = ["cook_id_taken", "ingredient_id_taken", "entry_id_taken"] as const;
type IdTaken = (typeof ID_TAKEN)[number];

const isIdTaken = (code: ErrorCode | undefined): code is IdTaken =>
  code !== undefined && (ID_TAKEN as readonly ErrorCode[]).includes(code);

export type CookFailure =
  /** Another account holds an id of this kind: the ids of that kind are made anew for the next press. */
  | { kind: "idTaken"; code: IdTaken }
  /** A refusal of one line. `portionGone`: its portion went away since it was read, so it is in grams from here on. */
  | { kind: "line"; line: CookDraftLine; portionGone: boolean }
  | { kind: "field"; field: CookField; code: ErrorCode }
  /** Anything else: the footer says it. */
  | { kind: "form" };

/** Where `err` lands, with `sent` the lines the request carried in their order: a refusal's `line` indexes them. */
export function cookFailure(err: unknown, sent: readonly CookDraftLine[]): CookFailure {
  const code = getErrorCode(err);
  if (isIdTaken(code)) return { kind: "idTaken", code };
  const index = getErrorLine(err);
  if (index !== undefined && index < sent.length) {
    const line = sent[index];
    return { kind: "line", line, portionGone: code === "portion_not_found" && line.kind === "counted" };
  }
  const field = code ? FIELD_OF[code] : undefined;
  if (field && code) return { kind: "field", field, code };
  return { kind: "form" };
}
