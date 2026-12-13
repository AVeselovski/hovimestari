import { authColumn, zShell, zToast } from "./base";

// ---------------------------------------------------------------------------
// The page's bottom line: where a toast shows, and the offline strip under
// it. Above the tab bar on a phone, and from `md` near the bottom edge in a
// 40rem box centred right of the side rail. The offset reads the tab bar's
// own height token, so the two never drift apart. A toast and the strip share one line and one box, so a toast
// covers the strip whole while it shows, and neither moves the page.
// ---------------------------------------------------------------------------

/**
 * The fixed line a toast or the offline strip hangs from. Below `md` it spans
 * the screen above the tab bar and the home indicator. From `md` it spans the
 * area right of the side rail, near the bottom edge.
 */
const bottomLine =
  "fixed inset-x-0 h-0 bottom-[calc(var(--spacing-tab-bar)+var(--safe-bottom)+var(--spacing-hang))] md:left-(--spacing-rail) md:bottom-[calc(var(--safe-bottom)+var(--spacing-hang-md))]";

/**
 * The box on that line: the page's column, read from the page's own gutter
 * (`--page-pad-left`, `--page-pad-right`), so it lines up with the page at
 * every width and clear of a phone's side insets. It hangs from the line's
 * bottom, so whatever it holds grows upward and nothing above it moves.
 */
const bottomBox = "absolute bottom-0 right-(--page-pad-right) left-(--page-pad-left) mx-auto max-w-page";

/** The toasts' line: above the shell, under every sheet. */
export const toastViewport = `${bottomLine} ${zToast} outline-hidden`;

/**
 * The toast: ink, with the page colour as its text, so it reads apart from
 * every surface under it. A toast fading out and the next fading in share one
 * place and nothing above them moves.
 */
export const toastRoot = `toast-motion ${bottomBox} flex items-center gap-3 rounded-control bg-ink py-2 pr-2 pl-4 text-bg outline-hidden select-none`;

/**
 * The toast's line: at most three lines, a long name cut short, so a page's `toast-clearance` always clears it.
 * Its room above and below is margin, not padding: a line clamp cuts at the padding box, so padding would let the
 * top of a fourth line show through it.
 */
export const toastTitle = "min-w-0 flex-1 my-2.5 text-base line-clamp-3 break-words";

/** The toast's one action, such as Undo: a 44px target in the inverted ink. */
export const toastAction = `inline-flex min-h-11 shrink-0 items-center rounded-sm px-3 text-base font-semibold text-bg underline decoration-bg/60 underline-offset-4 hover:decoration-bg active:decoration-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-bg`;

/**
 * The offline strip's line in the app: the toasts' line, one layer under
 * them, so a toast covers the strip and the strip never covers a toast. Under
 * every sheet too, so it never covers a sheet's buttons.
 */
export const offlineStripLine = `${bottomLine} ${zShell}`;

/**
 * The strip's look: a solid surface with a hairline rule in the tab bar's
 * colour, so it reads over whatever scrolls under it. Its height is the token
 * `--spacing-offline-strip` (34px), its one line centred in it, with no
 * padding of its own to add to it. Shorter than the shortest toast, which
 * hides it whole. The app and the guest pages share it.
 *
 * The rule for every end room: the strip reaches its height plus its hang
 * (`--spacing-hang` above the tab bar or a guest page's bottom edge,
 * `--spacing-hang-md` above the bottom edge from `md`) up from the bottom of
 * the page's scroll area. Every end room a page keeps is at least that reach:
 * the plain one (`--spacing-page-end`), the toast's
 * (`--spacing-toast-clearance`), half of it under a recipe
 * (`--spacing-toast-clearance-half`), and a guest page's
 * (`--spacing-guest-end`). From `md` the line also hangs above the bottom
 * inset, so the scroll area keeps that inset at its end (`scrollAreaEnd`).
 * So with a page scrolled to its end the strip covers nothing.
 * offlineRoom.test.ts adds the tokens up. A text size larger than the
 * default grows the strip past its token.
 */
export const offlineStripFace =
  "flex min-h-offline-strip items-center justify-center rounded-control border border-rule bg-surface px-4 text-center text-sm font-medium text-ink";

/** The offline strip in the app, in the toasts' box. */
export const offlineStrip = `${bottomBox} ${offlineStripFace}`;

/**
 * The end of the app's scroll area, `<main>`. Below `md` it ends at the tab
 * bar, which keeps the bottom inset under itself. From `md` it runs to the
 * screen's bottom edge, under the home indicator, while a toast and the
 * offline strip hang above that inset. So from `md` it keeps the inset at its
 * end, after every page's own end room, and each end room clears the strip's
 * reach with or without an inset. It is 0 on a screen with no inset.
 */
export const scrollAreaEnd = "md:pb-(--safe-bottom)";

/**
 * The offline strip on a guest page, which has no tab bar, rail or toast:
 * the bottom of the guest column, clear of the home indicator. The column's
 * end keeps `--spacing-guest-end` free under the last control, so the strip
 * covers nothing with the page scrolled to its end.
 */
export const offlineStripGuestLine = `fixed inset-x-0 bottom-[calc(var(--safe-bottom)+var(--spacing-hang))] ${zShell} ${authColumn}`;
