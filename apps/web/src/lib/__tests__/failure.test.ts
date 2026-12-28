import { AxiosError, type AxiosResponse } from "axios";
import { AnsweredRefusal, getErrorCode } from "../errors";
import { connectionFailure, cookOutdated, failureLine, OfflineError, serverFault, unconfirmed } from "../failure";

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

  it("says not confirmed for a write with no answer, or a server fault where the place has no fault line", () => {
    expect(failureLine(new AxiosError("Network Error", "ERR_NETWORK"), lines, forError)).toBe("unconfirmed line");
    expect(failureLine(answered(500, "internal_error"), lines, forError)).toBe("unconfirmed line");
  });

  it("gives a save's fault line for an answer of 500 and up, and keeps the no-answer line for no answer", () => {
    const save = { ...lines, fault: "fault line" };
    expect(failureLine(answered(500, "internal_error"), save, forError)).toBe("fault line");
    expect(failureLine(answered(503, "internal_error"), save, forError)).toBe("fault line");
    expect(failureLine(new AxiosError("Network Error", "ERR_NETWORK"), save, forError)).toBe("unconfirmed line");
    expect(failureLine(new AxiosError("timeout", "ECONNABORTED"), save, forError)).toBe("unconfirmed line");
    expect(failureLine(new OfflineError(), save, forError)).toBe("offline line");
    expect(failureLine(answered(409, "barcode_taken"), save, forError)).toBe("copy of barcode_taken");
  });

  it("counts a server fault as unconfirmed, since the change may have landed", () => {
    expect(serverFault(answered(500, "internal_error"))).toBe(true);
    expect(unconfirmed(answered(500, "internal_error"))).toBe(true);
    expect(serverFault(answered(499, "invalid_request"))).toBe(false);
    expect(serverFault(new AxiosError("Network Error", "ERR_NETWORK"))).toBe(false);
    expect(serverFault(new AnsweredRefusal("grocery_list_changed"))).toBe(false);
    // The web's own relay answers 503 server_unreachable when the server did not answer it.
    expect(serverFault(answered(503, "server_unreachable"))).toBe(false);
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

describe("cookOutdated", () => {
  it("holds for a batch that is gone, and for a change that was sent and may have landed", () => {
    expect(cookOutdated(answered(404, "cook_not_found"))).toBe(true);
    expect(cookOutdated(answered(500, "internal_error"))).toBe(true);
    expect(cookOutdated(new AxiosError("Network Error", "ERR_NETWORK"))).toBe(true);
  });

  it("does not hold for a change that was never sent, or refused for another reason", () => {
    expect(cookOutdated(new OfflineError())).toBe(false);
    expect(cookOutdated(answered(404, "food_not_found"))).toBe(false);
  });
});
