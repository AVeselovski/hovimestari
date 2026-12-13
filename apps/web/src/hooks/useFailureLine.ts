import { failureLine, serverFault } from "@/lib/failure";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { useErrorCopy } from "./useErrorCopy";

/**
 * What failed. A `save` stores what the person made or chose: a log, an add
 * in one press (the log sheet's "+", the gap's "+", "Log another"), a mark
 * eaten or planned, a form's save, a favourite star, an archive, filling the
 * plan. Its server fault says "Could not save. Try again.". Any other write (a
 * copy of entries, a removal, a clear) and a read say a server fault as they
 * say no answer. In both kinds a request that got no answer keeps the
 * "could not confirm" line, since there the connection is the cause.
 */
export type FailureKind = "save" | "other";

/**
 * The line for a failed write (lib/failure.ts), for every way it failed:
 * offline, a server fault, no answer, or the refusal's own line. A form, the
 * log block and a toast say it in `"full"`. The log sheet's status line has
 * one short line of room, so it says the `"short"` form. A save's server
 * fault reads the same in both. A caller decides only whether to offer Try
 * again.
 */
export function useFailureLine(place: "full" | "short", kind: FailureKind): (err: unknown) => string {
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("log.status");
  const { forError } = useErrorCopy();
  const full = place === "full";
  const offline = full ? tCommon("offline") : tStatus("offline");
  const notConfirmed = full ? tCommon("unconfirmed") : tStatus("unconfirmed");
  const fault = kind === "save" ? tCommon("notSaved") : undefined;
  return useCallback(
    (err: unknown) => failureLine(err, { offline, unconfirmed: notConfirmed, fault }, forError),
    [fault, forError, notConfirmed, offline],
  );
}

/**
 * The line for a failed save in a form that words every other failure by its
 * code (`useErrorCopy().forError`): a server fault says it could not save,
 * and anything else keeps the code's own line, so no answer reads as
 * "Hovimestari cannot be reached right now…". The targets sheet, the first
 * run's targets and the settings choices use it. Nothing keeps them apart
 * from `useFailureLine("full", "save")`: they predate it, and folding them
 * onto it is an open item in TODO.md.
 */
export function useSaveRefusalLine(): (err: unknown) => string {
  const tCommon = useTranslations("common");
  const { forError } = useErrorCopy();
  const fault = tCommon("notSaved");
  return useCallback((err: unknown) => (serverFault(err) ? fault : forError(err)), [fault, forError]);
}
