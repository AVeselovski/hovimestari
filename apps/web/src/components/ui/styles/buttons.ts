import { focusRing } from "./base";
import { secondaryFill } from "./shared";

// ---------------------------------------------------------------------------
// Buttons and links: the full-size buttons, the text buttons, Back, a link,
// an icon button beside a field with its corner count, and the busy ring.
// ---------------------------------------------------------------------------

const btnShape = `inline-flex items-center justify-center gap-2 rounded-control font-semibold transition-colors duration-150 ${focusRing} disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60`;

/** A full-size button: 48px tall, readable at arm's length. */
const btnSize = "h-12 px-5 text-base";

/** The one primary action on a surface. */
export const btnPrimary = `${btnShape} ${btnSize} bg-accent text-on-accent hover:opacity-90 active:opacity-80`;

/** A secondary action: an outlined button on the page. */
export const btnSecondary = `${btnShape} ${btnSize} ${secondaryFill} hover:bg-surface active:bg-surface`;

/**
 * A secondary action in a row that leads the page, such as Edit beside Back
 * on a recipe's page: 40px tall where a full button is 48, with a press
 * target of 44px, 2px above and below it. The target is placed from inside
 * the button's 1px edge, so it reaches 3px past that.
 */
export const btnCompact = `${btnShape} relative h-10 border border-field-rule bg-surface-raised px-4 text-base text-ink after:absolute after:inset-x-0 after:-inset-y-0.75 after:content-[''] hover:bg-surface active:bg-surface`;

/**
 * Two equal actions side by side at every width, such as "New meal"
 * and "Add an estimate". The grid stretches both to the taller one, so a
 * label that wraps to two lines never leaves its neighbour shorter.
 */
export const actionPair = "grid grid-cols-2 gap-2";

/** A button in `actionPair`: secondary, at least 48 px tall, growing with a wrapped label. */
export const actionPairButton = `${btnSecondary} h-auto! min-h-12 px-3 py-2 text-center`;

/** A secondary action across the full width whose label names typed text, such as "Add “rahka” as your own food". A long label wraps. */
export const btnWide = `${btnSecondary} h-auto! min-h-12 w-full py-2.5 text-center wrap-anywhere`;

/**
 * A destructive action, such as Delete account. The accent, as every
 * destructive button and error line is: the identity has one chromatic
 * colour, and a second red would read as the same one.
 */
export const btnDanger = btnPrimary;

/**
 * A secondary action that leads to something destructive, such as the
 * button that opens Delete account: outlined, in the accent.
 */
export const btnSecondaryDanger = `${btnShape} ${btnSize} border border-accent bg-surface-raised text-accent hover:bg-surface active:bg-surface`;

/** A quiet action. */
export const btnGhost = `${btnShape} ${btnSize} text-ink hover:bg-surface active:bg-surface`;

/**
 * An action that reads as a word rather than a button, such as Sign out on
 * the first-run page: underlined, with a full 44px target on a phone.
 */
export const btnText = `inline-flex min-h-11 items-center rounded-sm text-base font-semibold text-ink underline decoration-field-rule underline-offset-4 hover:decoration-ink active:decoration-ink ${focusRing} disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60`;

/** A text button that leads to something destructive, such as Delete account: in the accent. A press or a hover fills in its underline, as with `btnText`. */
export const btnTextDanger = `inline-flex min-h-11 items-center rounded-sm text-base font-semibold text-accent underline decoration-accent/70 underline-offset-4 hover:decoration-accent active:decoration-accent ${focusRing} disabled:cursor-not-allowed disabled:opacity-60 aria-disabled:cursor-not-allowed aria-disabled:opacity-60`;

/** Back, at the start of a page's or a sheet view's first row: a chevron and the word, 44px tall. */
export const backButton = `inline-flex min-h-11 shrink-0 items-center gap-1 rounded-control px-2 text-base font-semibold text-ink hover:bg-surface-raised active:bg-surface-raised ${focusRing}`;

/** A text link inside copy. A press darkens its underline, so a tap shows at once. */
export const linkClass = `rounded-sm font-medium text-ink underline decoration-field-rule underline-offset-4 hover:decoration-ink active:decoration-ink ${focusRing}`;

/** A link that stands on its own line, such as "Forgot your password?": a full 44px target on a phone. */
export const standaloneLinkClass = `${linkClass} inline-flex min-h-11 items-center`;

/**
 * A spinning ring that says a control is busy, laid over the control's own
 * box (`absolute`, placed by the caller). In the ink, and still when the
 * reader asks for less motion.
 */
export const busyRing = "animate-spin rounded-pill border-2 border-transparent border-t-ink motion-reduce:animate-none";

/**
 * An outlined button without its size or colour: `iconButtonBesideField` and
 * `rowActionButton` add a size, `iconButtonOff`/`iconButtonOn` a colour.
 */
const iconButtonBase = `relative inline-flex shrink-0 items-center justify-center rounded-control border transition-colors duration-150 ${focusRing}`;
/**
 * An icon button beside a field: a 48px square, as tall as the field, with
 * the field's edge and fill. `iconButtonOn` puts it in the accent while what
 * it opens is in force, as a chosen chip is.
 */
export const iconButtonBesideField = `${iconButtonBase} size-12`;
/**
 * An icon and a word in the same outline, in a row of text actions, such as
 * Filter and Fill in the Day tab's library heading: 44px tall, the height of
 * the text actions' targets, so the row is no taller with it than without
 * it. Small type and a 16px icon (`rowActionIcon`), so a pair fits beside a
 * section heading from 375px. Its words never wrap. `iconButtonOff` or
 * `iconButtonOn` colour it, and change nothing of its size, so it is one box
 * in both. A `cornerBadge` hangs on its corner as on the square button.
 * `RowActionButton` builds it.
 */
export const rowActionButton = `${iconButtonBase} h-11 gap-1 px-2 text-sm font-semibold whitespace-nowrap aria-disabled:cursor-not-allowed aria-disabled:opacity-60`;
/** The icon in a `rowActionButton`. */
export const rowActionIcon = "size-4 shrink-0";
/**
 * The plain colours of an outlined button. A hover or a press darkens it,
 * except while it is unavailable (`aria-disabled`), where nothing answers
 * the pointer.
 */
export const iconButtonOff =
  "border-field-rule bg-surface-raised text-ink not-aria-disabled:hover:bg-surface not-aria-disabled:active:bg-surface";
/** The accent colours of an outlined button, while what it opens is in force. */
export const iconButtonOn = "border-accent bg-accent text-on-accent";

/**
 * A count on the corner of an icon button, such as how many filters are in
 * force. It hangs over the button's top right corner, out of its flow, so the
 * button is one size with and without it, whatever the count. Ink on the
 * page's colour reversed, with a ring of the page's colour, so it reads apart
 * from the accent under it in both themes.
 */
export const cornerBadge =
  "pointer-events-none absolute -top-1.5 -right-1.5 inline-flex h-5 min-w-5 items-center justify-center rounded-pill bg-ink px-1 text-xs leading-none font-semibold text-bg tabular-nums ring-2 ring-bg";
