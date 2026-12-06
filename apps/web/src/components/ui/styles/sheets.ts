import { touchTarget, zSheet } from "./base";

// ---------------------------------------------------------------------------
// Sheets: the parts `BottomSheet` renders on Base UI's Drawer. Below `md` a
// sheet hangs off the bottom edge of the viewport. From `md` the same DOM is
// a centred panel. The motion lives in globals.css (`sheet-backdrop-motion`,
// `sheet-popup-motion`), timed by the motion tokens there. Solid surfaces: a
// sheet lifts from the page by its surface colour and a hairline rule, and
// the scrim behind it is the only shading.
// ---------------------------------------------------------------------------

/** A sheet's rows: to its edges, at every width. Set once, on the popup. */
const rowBleedSheet = "[--row-bleed-l:var(--sheet-pad-x)] [--row-bleed-r:var(--sheet-pad-x)]";

/** The dimmed page behind a sheet. It fades in and out, and lightens as the sheet is dragged away. */
export const sheetBackdrop = `fixed inset-0 ${zSheet} bg-scrim sheet-backdrop-motion`;

/**
 * The full-screen box that places the sheet: at the bottom edge below `md`,
 * centred from `md`. `touch-none` keeps a drag on it from scrolling the page
 * behind. The sheet's body opts back in to scroll.
 */
export const sheetViewport = `fixed inset-0 ${zSheet} flex touch-none items-end justify-center md:items-center md:p-4`;

/**
 * The viewport once its centred panel has opened: the panel's top is pinned
 * by a margin (`useAnchoredPanel`), so a change in its height moves only its
 * bottom edge. Below `md` it is the same as `sheetViewport`.
 */
export const sheetViewportAnchored = `fixed inset-0 ${zSheet} flex touch-none items-end justify-center md:items-start md:p-4`;

/**
 * The sheet's shape: rounded at the top corners while it hangs off the
 * bottom edge, fully rounded as a centred panel. Below `md` it stops 1.5rem
 * short of the top safe area and stands at least `--sheet-min-height` tall
 * above the home indicator, so a short prompt is not a sliver at the bottom.
 * From `md` it sizes to its content, up to 1rem short of the viewport above
 * and below, so a form of a dozen rows fits a 1280 by 800 screen. Its
 * width from `md` comes from `BottomSheet`'s `panelClassName`.
 *
 * `--sheet-footer-pad` is the footer's bottom padding below `md`: it clears
 * whichever is taller, the home indicator or the software keyboard.
 * `--drawer-keyboard-inset` is the keyboard's height while one is open (Base
 * UI's `Drawer.VirtualKeyboardProvider` sets it on the viewport for a
 * `keyboardAware` sheet), and the keyboard already covers the home
 * indicator, so the two never add up. It is set here, on the popup, so it
 * reads the inset the viewport holds, and both the footer and the sheet's
 * held height (`useHeldSheetHeight`) add the same amount.
 */
const sheetPopupShape = `[--sheet-footer-pad:calc(1rem+max(var(--safe-bottom),var(--drawer-keyboard-inset,0px)))] relative flex w-full flex-col outline-hidden rounded-t-card border border-rule max-md:border-x-0 max-md:border-b-0 md:rounded-card max-h-[calc(100dvh-var(--safe-top)-1.5rem)] max-md:min-h-[calc(var(--sheet-min-height)+var(--safe-bottom))] md:max-h-[calc(100dvh-2rem)] sheet-popup-motion ${rowBleedSheet}`;

/**
 * The sheet itself, on the surface colour. A card in it takes the other
 * surface (`cardInSheetClass`), and a pressed row washes in the raised one.
 */
export const sheetPopup = `${sheetPopupShape} bg-surface [--sheet-card:var(--color-surface-raised)] [--row-wash:var(--color-surface-raised)]`;

/**
 * A sheet stacked on another: the raised surface, so the two read apart. A
 * card in it and a pressed row take the plain surface, which shows on it.
 */
export const sheetPopupStacked = `${sheetPopupShape} bg-surface-raised [--sheet-card:var(--color-surface)] [--row-wash:var(--color-surface)]`;

/**
 * A tall sheet (`BottomSheet size="tall"`): one fixed height that never
 * follows its content. On a phone it stands 3rem short of the top safe area,
 * so the page still shows above it. As the centred panel from `md` it is
 * 48rem tall, or the viewport less 1rem above and below on a shorter
 * screen, so a form dialog such as a new saved meal shows its whole form at
 * 1366 by 768. Its top edge therefore stays put however its content changes.
 */
export const sheetPopupTall = "h-[calc(100dvh-var(--safe-top)-3rem)] md:h-[min(48rem,calc(100dvh-2rem))]";

/**
 * A sheet held at the height it opened at, below `md` (`useHeldSheetHeight`):
 * `--sheet-held-height` is that height less the footer's bottom padding, which
 * is added back, so a keyboard opening still lifts the footer above it.
 */
export const sheetPopupHeld = "h-[calc(var(--sheet-held-height)+var(--sheet-footer-pad))]";

/** The drag handle: the one visible cue that a sheet can be swiped. A phone-only affordance. */
export const sheetHandle = "mx-auto mt-2 h-1.5 w-10 shrink-0 rounded-pill bg-field-rule md:hidden";

/** A sheet's title row, fixed above its scrolling body, so the title never scrolls away. */
export const sheetHeader = "shrink-0 px-(--sheet-pad-x) pt-4 md:pt-6";

/** The title in a `sheetHeader`, in the display face. A title that wraps is balanced. */
export const sheetTitle = "font-display text-2xl font-medium text-balance text-ink";

/**
 * A heading inside a sheet's body that opens a group of rows, such as one
 * day of the fill's proposal: the title's face, a step smaller.
 */
export const sheetGroupHeading = "font-display text-xl font-medium text-ink";

/** The line that closes a sheet's group of rows, such as a day's result: ink on a rule. */
export const sheetGroupEnd = "border-t border-rule pt-2 text-sm font-medium text-ink";

/**
 * The first line of a sheet's header that says where the sheet's work goes,
 * or for a moment what a press did: one line, its room always kept, cut with
 * an ellipsis, so what is under it never moves.
 */
export const statusLineClass = "h-5 truncate text-sm leading-5";

/** The scrolling part every sheet body shares. `touch-auto` undoes the viewport's `touch-none`. */
const sheetBodyScroll = "min-h-0 flex-1 touch-auto overflow-y-auto overscroll-contain px-(--sheet-pad-x)";

/**
 * The sheet's scrolling body, padded for what sits around it. Above a footer
 * it keeps one step above the footer's rule, and the footer clears the home
 * indicator or the software keyboard. Alone, its own bottom padding does,
 * with the footer's `--sheet-footer-pad`, so the end of a list can be
 * scrolled above the keyboard in a sheet that shows no footer. With no
 * keyboard open that is one step over the home indicator.
 */
export function sheetBodyClass({ header, footer }: { header: boolean; footer: boolean }): string {
  const top = header ? "pt-4" : "pt-4 md:pt-6";
  const bottom = footer ? "pb-4" : "pb-(--sheet-footer-pad) md:pb-6";
  return `${sheetBodyScroll} ${top} ${bottom}`;
}

/**
 * A sheet's action row, fixed below its scrolling body, so the actions stay
 * in reach however long the body is. Below `md` its bottom padding is
 * `--sheet-footer-pad`, which clears the home indicator or the software
 * keyboard (`sheetPopupShape`).
 */
export const sheetFooter = "shrink-0 border-t border-rule px-(--sheet-pad-x) pt-4 pb-(--sheet-footer-pad) md:pb-5";

/**
 * The buttons in a `sheetFooter`: two equal halves below `md`, 8px apart, the
 * dialog's right-aligned row from `md`. No gap between rows: a secondary
 * action's row above the two keeps its own room below it
 * (`sheetActionsStartButton`), so that room goes with the row when the row
 * gives way to the keyboard. A grid's row gap would stay.
 */
export const sheetActions = "grid grid-cols-2 gap-x-2 md:flex md:flex-wrap md:justify-end";

/**
 * A secondary action in a `sheetActions` row, such as "Delete entry": a row
 * of its own above the two buttons below `md`, the full width. From `md` it
 * sits at the start of the buttons' row, and takes a row of its own above
 * them when the three do not fit, as in a `md:max-w-sm` dialog. It is a
 * `<fieldset>`, so the browser's own border, padding and minimum width are
 * reset.
 */
export const sheetActionsStart = "col-span-2 m-0 grid min-w-0 border-0 p-0 md:mr-auto md:flex md:items-center";

/**
 * The text button in a `sheetActionsStart` row. Below `md` it keeps its 44px
 * target, which reaches 10px above its row, into the footer's top padding,
 * and keeps 2px of its own under it, off Cancel and Save. Its words sit 4px
 * above the target's middle (`pb-2`), so their ink is centred in the room
 * between the footer's rule and the two buttons: the room above a capital's
 * top and the room under the underline differ by 1px at most. From `md` it
 * stands in the buttons' row at its full height.
 */
export const sheetActionsStartButton = "max-md:-mt-(--footer-start-reach) max-md:mb-0.5 max-md:pb-2";

/**
 * Cancel or the submit button in a `sheetActionsPair`. Below `md` each is half
 * the footer, 136px at 320 wide, so it keeps 12px at its sides and a label
 * such as "Show recipes" stays on one line.
 */
export const sheetActionsButton = `${touchTarget} max-md:px-3`;

/** Cancel and the submit button together: the two halves below `md`, one group at the end of the row from `md`. */
export const sheetActionsPair = "contents md:ml-auto md:flex md:gap-3";

/**
 * A footer with one button, such as the scanner's Type the number: the full
 * width on a phone, at the end of the row from `md`.
 */
export const sheetActionsSingle = "flex flex-col md:flex-row md:justify-end";
