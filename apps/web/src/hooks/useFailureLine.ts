import { failureLine, serverFault } from "@/lib/failure";
import { useTranslations } from "next-intl";
import { useCallback } from "react";
import { useErrorCopy } from "./useErrorCopy";

/**
 * What failed. A `save` stores what the person made or chose: a log, a
 * form's save, a favourite star, an archive. Its server fault says "Could not
 * save. Try again.". Any other write (a copy, a removal, a clear, marking an
 * entry eaten or planned) and a read say a server fault as they say no answer.
 * Filling the plan is a save, since the person put that plan together.
 * Copying entries is not, though both carry ids the app chose.
 */
export type FailureKind = "save" | "other";

/**
 * The line for a failed write (lib/failure.ts). A form, and the log block,
 * say it in full under their fields. The log sheet's status line has one
 * short line of room, so it says the short form. A save's server fault reads
 * the same in both places.
 */
export function useFailureLine(place: "form" | "status", kind: FailureKind): (err: unknown) => string {
  const tCommon = useTranslations("common");
  const tStatus = useTranslations("log.status");
  const { forError } = useErrorCopy();
  const offline = place === "form" ? tCommon("offline") : tStatus("offline");
  const notConfirmed = place === "form" ? tCommon("unconfirmed") : tStatus("unconfirmed");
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
 * from `useFailureLine("form", "save")`: they predate it, and folding them
 * onto it is an open item in TODO.md.
 */
export function useSaveRefusalLine(): (err: unknown) => string {
  const tCommon = useTranslations("common");
  const { forError } = useErrorCopy();
  const fault = tCommon("notSaved");
  return useCallback((err: unknown) => (serverFault(err) ? fault : forError(err)), [fault, forError]);
}
