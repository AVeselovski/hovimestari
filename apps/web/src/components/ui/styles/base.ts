// ---------------------------------------------------------------------------
// Base: the focus ring, the touch target and the z-index ladder that the
// other recipe files build on.
// ---------------------------------------------------------------------------

/** The keyboard focus ring. Ink, never the accent, so focus never reads as selection. */
export const focusRing = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** Below `md`, a control a thumb must hit is at least 44 by 44. */
export const touchTarget = "max-md:min-h-11 max-md:min-w-11";

/**
 * For a control that must not grow: an invisible 44px hit area centred on it.
 * The control needs `relative`, and its neighbours must sit outside the reach.
 */
export const touchHitArea =
  "relative after:absolute after:top-1/2 after:left-1/2 after:size-11 after:-translate-x-1/2 after:-translate-y-1/2 after:content-['']";

/** The guest pages' column: 26rem wide from `md`, centred, with the phone's gutter. */
export const authColumn = "mx-auto max-w-auth px-4";

/**
 * The z-index ladder. Page content sits at the default. A page's own header
 * that stays in view while its content scrolls under it sits at 20. The
 * header, the tab bar and the rail sit at 30, under the sheets at 50. Every
 * layer above the page takes its class from here.
 */
export const zPageHeader = "z-20";
export const zShell = "z-30";
/**
 * A toast: above the shell, under every sheet, so an open sheet always
 * covers a toast and a toast never covers a sheet's footer. A press on a
 * toast's button over a modal sheet would count as a press outside it and
 * close the sheet.
 */
export const zToast = "z-40";
/** A sheet, its backdrop and its viewport. */
export const zSheet = "z-50";
