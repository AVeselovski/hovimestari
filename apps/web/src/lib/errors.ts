import { isErrorCode, type ErrorCode } from "@hovimestari/types";
import axios from "axios";

// ---------------------------------------------------------------------------
// Errors from the API and from the auth route handlers. The web app shows
// catalog copy by the error's code (lib/errorCopy.ts), never the server's
// English `message`, which is for API clients and logs.
// ---------------------------------------------------------------------------

/**
 * A refused call to one of the app's own auth route handlers (`/api/auth/*`),
 * which answer with fetch rather than through the axios client.
 */
export class AuthRequestError extends Error {
  readonly status: number;
  readonly code: ErrorCode | undefined;

  constructor(status: number, code: ErrorCode | undefined) {
    super(code ?? `request failed with ${status}`);
    this.name = "AuthRequestError";
    this.status = status;
    this.code = code;
  }

  /** The error for a handler's response, reading `code` from its JSON body when there is one. */
  static async from(res: Response): Promise<AuthRequestError> {
    let code: ErrorCode | undefined;
    try {
      const body = (await res.json()) as { code?: unknown };
      if (isErrorCode(body.code)) code = body.code;
    } catch {
      // No JSON body: the code stays unknown.
    }
    return new AuthRequestError(res.status, code);
  }
}

/**
 * A refusal the app reads from an answer that carries no code itself, such as
 * a clear the server answered with no content while another list stood in
 * its place. It carries the code the refusal is shown by.
 */
export class AnsweredRefusal extends Error {
  readonly code: ErrorCode;

  constructor(code: ErrorCode) {
    super(code);
    this.name = "AnsweredRefusal";
    this.code = code;
  }
}

/**
 * The error code of a failed call: the code the server answered with, or
 * `server_unreachable` for a request that never got an answer. Undefined for
 * an answer without a known code, which shows the generic line.
 */
export function getErrorCode(err: unknown): ErrorCode | undefined {
  if (err instanceof AuthRequestError || err instanceof AnsweredRefusal) return err.code;
  if (axios.isAxiosError(err)) {
    if (!err.response) return err.code === "ERR_CANCELED" ? undefined : "server_unreachable";
    const code = (err.response.data as { code?: unknown } | undefined)?.code;
    return isErrorCode(code) ? code : undefined;
  }
  // fetch rejects with a TypeError when the network fails.
  if (err instanceof TypeError) return "server_unreachable";
  return undefined;
}

/**
 * The values a refusal's catalog line reads: the strings and numbers in the
 * answer's `details`, such as the recipe a refused food edit names. Empty for
 * an answer without details.
 */
export function getErrorValues(err: unknown): Record<string, string | number> {
  if (!axios.isAxiosError(err)) return {};
  const details = (err.response?.data as { details?: unknown } | undefined)?.details;
  if (typeof details !== "object" || details === null) return {};
  return Object.fromEntries(
    Object.entries(details).filter((pair): pair is [string, string | number] =>
      ["string", "number"].includes(typeof pair[1]),
    ),
  );
}

/**
 * The recipe line a refusal is about, by its index from 0 in the lines sent,
 * so the editor puts the refusal under that ingredient. Undefined for a
 * refusal that names no line.
 */
export function getErrorLine(err: unknown): number | undefined {
  if (!axios.isAxiosError(err)) return undefined;
  const line = (err.response?.data as { line?: unknown } | undefined)?.line;
  return typeof line === "number" && Number.isInteger(line) && line >= 0 ? line : undefined;
}

/** The HTTP status of a failed call, or undefined for one that never got an answer. */
export function getErrorStatus(err: unknown): number | undefined {
  if (err instanceof AuthRequestError) return err.status;
  if (axios.isAxiosError(err)) return err.response?.status;
  return undefined;
}

/**
 * The codes a write answers for an item no longer in the person's library:
 * a food, a saved meal, a recipe, or the portion an amount is counted in.
 * A screen that sends library items it showed earlier, such as the fill's
 * Add to plan, says them all with one line.
 */
export const LIBRARY_ITEM_GONE: ReadonlySet<string> = new Set([
  "food_not_found",
  "saved_meal_not_found",
  "recipe_not_found",
  "portion_not_found",
]);
