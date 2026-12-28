import { focusRing } from "./base";

// ---------------------------------------------------------------------------
// Fields and forms: a field and its label, hint and refusal lines, steppers,
// text areas, selects, and how a form stacks its blocks.
// ---------------------------------------------------------------------------

/** A field: 48px tall, 16px text so iOS Safari never zooms on focus. */
export const inputClass = `block h-12 w-full rounded-control border border-field-rule bg-surface-raised px-3.5 text-base text-ink placeholder:text-ink-muted ${focusRing} aria-invalid:border-accent`;

/**
 * A short field for one small whole number between a minus and a plus, such
 * as a recipe page's servings: the field recipe at a fixed width, its figure
 * centred in the monospaced face.
 */
export const stepperField = `block h-12 w-14 rounded-control border border-field-rule bg-surface-raised px-1 text-center font-mono text-lg text-ink tabular-nums ${focusRing}`;

/** The minus and the plus beside a `stepperField`: 48px squares. At its limit a button dims and keeps focus. */
export const stepperButton = `inline-flex size-12 shrink-0 items-center justify-center rounded-control border border-field-rule bg-surface-raised text-ink hover:bg-surface active:bg-surface aria-disabled:cursor-not-allowed aria-disabled:opacity-40 ${focusRing}`;

/**
 * A stepper's title and the stepper on one row: the title at the start, the
 * stepper at the end. Where the row is too narrow for both, the stepper takes
 * a line of its own under the title, still at the row's end. The stepper is
 * one width whatever it shows (`stepperGroup`), so a row wraps by its width
 * alone, the same way in every state.
 */
export const stepperRow = "flex flex-wrap items-center justify-between gap-x-2 gap-y-1";

/** The title in a `stepperRow`: 44px tall, so a wrapped row is its line and the stepper's. */
export const stepperTitle = "flex min-h-11 items-center text-base font-semibold text-ink";

/**
 * The stepper in a `stepperRow`: the revert button's room, the minus, the
 * field and the plus, 6px apart, 214px in all, which leaves a row 294px
 * wide (a card on a phone 360px wide) room for a title beside it. The width
 * is stated, so the room it keeps while empty is the same.
 */
export const stepperGroup = "ml-auto flex h-12 w-53.5 shrink-0 items-center gap-1.5";

/**
 * The button before a stepper's minus that puts the number back, such as a
 * recipe's own servings: a 44px square with no edge, so it reads apart from
 * the minus and the plus. It keeps its room while hidden.
 */
export const stepperRevert = `inline-flex size-11 shrink-0 items-center justify-center rounded-control text-ink-muted hover:bg-surface-raised hover:text-ink active:bg-surface-raised ${focusRing}`;

/** A text area for prose that runs over several lines, such as a recipe's method: the field recipe, taller, with its own padding. */
const textareaBox = `block w-full resize-y rounded-control border border-field-rule bg-surface-raised px-3.5 py-3 text-base leading-6 text-ink placeholder:text-ink-muted ${focusRing} aria-invalid:border-accent`;
export const textareaClass = `${textareaBox} min-h-32`;

/** A lower text area, for a few lines, such as a recipe's notes. */
export const textareaShortClass = `${textareaBox} min-h-24`;

/**
 * A text area as tall as its text, from two lines up, such as a saved meal's
 * description, which is read in the field. No scroll of its own, so on a
 * phone one finger scrolls the sheet. A browser without `field-sizing` keeps
 * the box at its `rows` and scrolls inside it.
 */
export const textareaGrowingClass = `${textareaBox} field-sizing-content min-h-18.5`;

/**
 * The select itself: a field's box (48px, 16px text, so iOS Safari never
 * zooms on focus), with the browser's own arrow drawn away and room on the
 * right for the app's chevron. `h-12` rather than a minimum height, because
 * WebKit ignores `min-height` on a select.
 */
export const selectFieldClass = `${inputClass} appearance-none pr-11`;

/** Holds the select and its chevron. */
export const selectFieldWrap = "relative flex w-full";

/** The chevron over the select's right edge. Presses pass through it to the select. */
export const selectFieldChevron =
  "pointer-events-none absolute top-1/2 right-3.5 size-5 -translate-y-1/2 text-ink-muted";

/**
 * Text a person copies by hand, such as a connection key or a setup command:
 * the monospaced face on the raised surface, inside a hairline box. Long text
 * wraps at its spaces, and inside a word only where a word is longer than the
 * line, so it never widens what holds it. Indentation is kept.
 */
export const codeBox =
  "rounded-control border border-rule bg-surface-raised px-3.5 py-3 font-mono text-sm leading-relaxed text-ink wrap-anywhere whitespace-pre-wrap";

export const labelClass = "mb-1.5 block text-sm font-semibold text-ink";

/** A label on the left of its field, on the same row (`DecimalField`'s `layout="beside"`). */
export const labelBesideClass = "min-w-0 flex-1 text-base font-semibold text-ink";

/** A label inside a labelled group, such as Number and Unit under As written: smaller and muted. */
export const subLabelClass = "mb-1 block text-sm text-ink-muted";

/** A line under a field: what the field wants. */
export const fieldHintClass = "mt-1.5 text-sm text-ink-muted";

/**
 * The room a field's line keeps whether or not it holds anything: one line
 * of text, for its hint or its refusal. Every such line fits one line at 320
 * pixels wide. One that cannot grows its block when it shows, which moves
 * only what is below it. `field-line` marks it, so a line that ends a form
 * sheet's body is the room above the footer (`form-ends-in-line` in
 * globals.css).
 */
export const lineRoom = "min-h-5 field-line";

/**
 * A field's line that holds a hint it does not show, under what it shows:
 * its children share one grid cell (`lineLayer`), so the line is as tall as
 * the taller of the two.
 */
export const lineStack = "grid";

/** A child of a `lineStack`: every child sits in the same cell. */
export const lineLayer = "[grid-area:1/1]";

/**
 * A field's hint while it does not apply, such as a hint about an empty
 * field once a code is typed in it, or under a refusal: still in the line,
 * so the line keeps the height the hint gave it, but not drawn and not read
 * out. Under a refusal it keeps the hint's own weight, so it wraps as the
 * hint does. A hint that takes more than one line at a narrow width keeps its
 * room this way, so typing or a refusal moves nothing in the form.
 */
export const lineHeld = `invisible font-normal ${lineLayer}`;

/**
 * A form's fields, top to bottom: 8px between one field's block and the
 * next. A block ends in its reserved line, which already sets it apart.
 */
export const formStack = "flex flex-col gap-2";

/**
 * A block in a `formStack` that starts a section, such as a heading over a
 * group of fields, or that closes the form, such as a note: 16px from the
 * block above it.
 */
export const sectionStart = "mt-2";

/**
 * A line in a `formStack` that starts a section only while it says
 * something, such as the line under the targets sheet's fields: 16px from the block
 * above it when filled. Empty, it takes back the stack's gap, so it costs no
 * room and the block after it sits where it would without it. It stays in
 * the layout, so a live region still announces what it comes to say.
 */
export const sectionStartWhenFilled = `${sectionStart} empty:-mt-2`;

/**
 * A block in a `formStack` that keeps no line under it, because it cannot be
 * refused, such as Eaten or planned: 16px to the block under it, where a
 * field's reserved line and the stack's gap would leave 34. Last in its
 * stack, it adds nothing.
 */
export const linelessBlock = "not-last:mb-2";

/** Sections that each start with a heading, such as the targets form's Calories and Protein: 16px apart. */
export const sectionStack = "flex flex-col gap-4";

/** Two short fields side by side at every width, such as a recipe's Serves and Time. */
export const pairRowAlways = "grid grid-cols-2 gap-3";

/** Two fields stacked on a phone and side by side from `md`, so a dialog shows its whole form. */
export const pairRow = "flex flex-col gap-2 md:grid md:grid-cols-2 md:gap-x-3 md:gap-y-2";

/** The text of a line that says what went wrong. Errors use the accent. */
export const errorTextClass = "text-sm font-medium text-accent";

/** A line under a field or a form: what went wrong. */
export const fieldErrorClass = `mt-1.5 ${errorTextClass}`;

/**
 * The line for a refusal that belongs to no field (`FormError`), right above
 * a form's buttons, on a page and in a form sheet's footer alike. On a phone
 * it keeps no room: it is as tall as what it says. In a sheet the footer grows
 * upward into the held sheet, and on a page the button moves down by the
 * refusal's height, which stays next to the button. From `md` it keeps two
 * lines of room, so a dialog's buttons and a page's button never move under
 * the pointer. On a page it sits in the form's `formStack`, 8px from the last
 * field's line and from the button.
 */
export const refusalLine = `${errorTextClass} md:min-h-10`;

/**
 * `refusalLine` in a form sheet's footer (`FormError inFooter`), which is no
 * stack: it keeps the 8px above the buttons itself, and gives them back on a
 * phone while empty.
 */
export const footerRefusal = `${refusalLine} mb-2 max-md:empty:mb-0`;

/**
 * What the footer's refusal line holds while no refusal stands there, such as
 * what Save reaches (`FormError note`). In ink, the refusal's size and room,
 * so a refusal that takes its place, and the note coming back, move nothing.
 */
export const footerNote = "text-sm text-ink md:min-h-10 mb-2";

/**
 * A confirm dialog's refusal, in its footer above the buttons. It keeps no
 * room at any width while empty, so a dialog at rest is as it always is. On
 * a phone the footer grows upward into the held sheet, so the line is in
 * sight over the buttons. From `md` the dialog opens centred and then keeps
 * its top (`useAnchoredPanel`), so it grows downward by the line, and its
 * buttons move down by the line's height (48px for a two-line refusal at
 * 768 and 1280, measured).
 */
export const confirmRefusal = `${errorTextClass} mb-2 empty:mb-0`;

/** A note above a form, such as "Password updated." */
export const noticeClass = "rounded-control border border-rule bg-surface px-4 py-3 text-sm text-ink";

/** A note that something went wrong, above a form or in place of one. */
export const errorNoticeClass =
  "rounded-control border border-accent bg-surface px-4 py-3 text-sm font-medium text-accent";

/**
 * A field and one icon button after it, such as the recipes' search and
 * Filter: the field takes the row, the button keeps its square.
 */
export const fieldWithButtonRow = "flex items-start gap-2";
/** The field's part of a `fieldWithButtonRow`. Alone, it is the whole row. */
export const fieldWithButtonField = "min-w-0 flex-1";
