import { AxiosError, type AxiosResponse } from "axios";
import { AnsweredRefusal, getErrorCode } from "../errors";
import { connectionFailure, failureLine, OfflineError, unconfirmed } from "../failure";

// What a failed write says: offline, not confirmed, or the refusal's own line.

const lines = { offline: "offline line", unconfirmed: "unconfirmed line" };
/** The refusal's own line, as the catalog gives it: here, its code. */
const forError = (err: unknown): string => `copy of ${getErrorCode(err) ?? "nothing"}`;
const answered = (status: number, code: string): AxiosError =>
  new AxiosError("refused", "ERR_BAD_REQUEST", undefined, undefined, {
    status,
    data: { code },
  } as AxiosResponse);

describe("failureLine", () => {
  it("says offline for a write that was not sent", () => {
    expect(failureLine(new OfflineError(), lines, forError)).toBe("offline line");
  });

  it("says not confirmed for a write with no answer or a server fault", () => {
    expect(failureLine(new AxiosError("Network Error", "ERR_NETWORK"), lines, forError)).toBe("unconfirmed line");
    expect(failureLine(answered(500, "internal_error"), lines, forError)).toBe("unconfirmed line");
  });

  it("gives an answered refusal's own line", () => {
    expect(failureLine(answered(409, "grocery_list_changed"), lines, forError)).toBe("copy of grocery_list_changed");
  });

  it("gives the code's own line for a refusal the app read from an answer, which carries no status", () => {
    const refusal = new AnsweredRefusal("grocery_list_changed");
    expect(unconfirmed(refusal)).toBe(false);
    expect(connectionFailure(refusal)).toBe(false);
    expect(failureLine(refusal, lines, forError)).toBe("copy of grocery_list_changed");
  });
});
