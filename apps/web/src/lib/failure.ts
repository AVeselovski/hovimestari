import { AnsweredRefusal, getErrorCode, getErrorStatus } from "./errors";

// ---------------------------------------------------------------------------
// What a failed write says. Every write the app sends reads its failure the
// same way, so the forms, the log block, the toasts and the log sheet's
// status line say one of four things (`useFailureLine` words them):
//
// - Nothing was sent, because the app knows it is offline (`OfflineError`).
// - The server answered with a fault of its own, 500 and up (`serverFault`).
//   A save says it could not save (`FailureLines.fault`). A write that is
//   not a save, such as a copy or a removal, has no fault line and says the
//   next one.
// - The write may have landed: no answer came, or it timed out
//   (`unconfirmed`, which counts a server fault too, since the change may
//   have landed before the answer failed). Sending it again with the same id
//   is safe.
// - The server refused it: its code's own line from the catalog.
// ---------------------------------------------------------------------------

/** Thrown by a sheet's write that was not sent, because the device is known to be offline. */
export class OfflineError extends Error {
  constructor() {
    super("offline");
    this.name = "OfflineError";
  }
}

/** No answer came: the relay's 503 `server_unreachable`, or a request with no answer at all, which `getErrorCode` names the same. */
const relayNoAnswer = (err: unknown): boolean => getErrorCode(err) === "server_unreachable";

/** A failure the request may have survived: no answer, a timeout or a server fault. */
export function unconfirmed(err: unknown): boolean {
  // A refusal the app read from an answer, such as a clear that met another list: it carries no status.
  if (err instanceof AnsweredRefusal) return false;
  const status = getErrorStatus(err);
  return relayNoAnswer(err) || status === undefined || status >= 500;
}

/**
 * An answer of 500 and up: the server faulted. The change may still have landed. A relay's 503
 * `server_unreachable` is not one: the server never answered, so it reads as no answer.
 */
export function serverFault(err: unknown): boolean {
  // A refusal the app read from an answer carries no status, so it is never one.
  if (relayNoAnswer(err)) return false;
  const status = getErrorStatus(err);
  return status !== undefined && status >= 500;
}

/** A failure the connection explains: nothing was sent, or no answer came. */
export function connectionFailure(cause: unknown): boolean {
  return cause instanceof OfflineError || (cause !== null && cause !== undefined && unconfirmed(cause));
}

/**
 * After a failed change of a logged batch: whether what the screen holds of
 * it is out of date, or may be. The batch is gone, or the change was sent and
 * may have landed.
 */
export function cookOutdated(err: unknown): boolean {
  return getErrorCode(err) === "cook_not_found" || (!(err instanceof OfflineError) && unconfirmed(err));
}

/** The lines a place shows for a write that was not sent, met a server fault, or was not confirmed. */
export interface FailureLines {
  offline: string;
  unconfirmed: string;
  /** A save's line for a server fault. Without it a fault reads as not confirmed. */
  fault?: string;
}

/** The line for a failed write: offline, a server fault, not confirmed, or the refusal's own copy. */
export function failureLine(err: unknown, lines: FailureLines, forError: (err: unknown) => string): string {
  if (err instanceof OfflineError) return lines.offline;
  if (lines.fault !== undefined && serverFault(err)) return lines.fault;
  if (unconfirmed(err)) return lines.unconfirmed;
  return forError(err);
}
