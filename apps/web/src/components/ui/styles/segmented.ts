import { focusRing } from "./base";

// ---------------------------------------------------------------------------
// Segmented controls: a few options in one tray, one chosen, such as the
// theme and the food-name language. The chosen option is the accent, because
// selection reads accent. The keyboard half is `useRovingChoice`.
// ---------------------------------------------------------------------------

/** The tray. The caller sets the columns (`grid-cols-3`), so every option is the same width. */
export const segmentedTray = "grid gap-1 rounded-control border border-field-rule bg-surface-raised p-1";

/** One option in a `segmentedTray`: a full 44px target. */
export const segmentButton = `flex min-h-11 items-center justify-center gap-1.5 rounded-[calc(var(--radius-control)-0.25rem)] px-1.5 text-base font-semibold transition-colors duration-150 ${focusRing}`;

/** The chosen option. */
export const segmentActive = "bg-accent text-on-accent";

/** An option not chosen. */
export const segmentInactive = "text-ink-muted hover:text-ink active:bg-surface";

/**
 * A tray in a column of fields and buttons, such as the Library's Recipes,
 * Meals and Foods over its action and its search: 48 pixels tall, as they
 * are, with 2 pixels of padding around options drawn 42 tall. Each option's
 * press target is the tray's whole height (`segmentButtonFieldHeight`).
 */
export const segmentedTrayFieldHeight = "p-0.5!";
/** An option in a `segmentedTrayFieldHeight`: drawn 42 pixels tall, pressed over 48. */
export const segmentButtonFieldHeight =
  "relative min-h-10.5! after:absolute after:inset-x-0 after:-inset-y-0.75 after:content-['']";

/**
 * A tray that sits beside a field from `md`, such as Eaten or planned beside
 * a name: 48 pixels tall there, as the field is, with 2 pixels of padding
 * around options of 42. On a phone it keeps its 44 pixel options.
 */
export const segmentedTrayBesideField = "md:p-0.5";
/** An option in a `segmentedTrayBesideField`. */
export const segmentButtonBesideField = "md:min-h-10.5";
