import { COPY_LOCALE } from "@/i18n/copyLocale";

// ---------------------------------------------------------------------------
// A list of names inside a line of copy, joined as British English joins one:
// "Recipes, Saved meals and Favourite foods", with no comma before "and".
// The copy is English, so the join is too, whatever the device's language.
// The locale is the copy's own, so a test reads the same on any machine.
// Intl.ListFormat is read directly, as localDate.ts reads Intl.DateTimeFormat:
// every browser the app supports has it.
// ---------------------------------------------------------------------------

const join = new Intl.ListFormat(COPY_LOCALE, { type: "conjunction" });

/** The names joined with commas and a last "and". */
export function joinNames(names: readonly string[]): string {
  return join.format(names);
}
