import { OfflineError } from "@/lib/failure";
import { renderHook } from "@testing-library/react";
import { AxiosError, type AxiosResponse } from "axios";
import { useFailureLine, useSaveRefusalLine, type FailureKind } from "../useFailureLine";

// What each kind of failure line says, read from the real catalog. A server
// fault says "Could not save." only for a save. A copy, a removal and a read
// say it as they say no answer, which is true whatever they were.

const answered = (status: number, code?: string): AxiosError =>
  new AxiosError("refused", "ERR_BAD_RESPONSE", undefined, undefined, {
    status,
    data: code === undefined ? {} : { code },
  } as AxiosResponse);
const noAnswer = (): AxiosError => new AxiosError("timeout", "ECONNABORTED");

function lineOf(place: "form" | "status", write: FailureKind): (err: unknown) => string {
  return renderHook(() => useFailureLine(place, write)).result.current;
}

describe("useFailureLine", () => {
  it("says a save's server fault the same short way in a form and in the status line", () => {
    for (const place of ["form", "status"] as const) {
      const line = lineOf(place, "save");
      expect(line(answered(500))).toBe("Could not save. Try again.");
      expect(line(answered(502))).toBe("Could not save. Try again.");
      expect(line(answered(503, "internal_error"))).toBe("Could not save. Try again.");
    }
  });

  it("keeps the no-answer and offline lines for a save", () => {
    expect(lineOf("form", "save")(noAnswer())).toBe("Could not confirm. Check your connection and try again.");
    expect(lineOf("status", "save")(noAnswer())).toBe("Could not confirm. Try again.");
    expect(lineOf("form", "save")(new OfflineError())).toBe("You are offline. Changes need a connection.");
    expect(lineOf("status", "save")(new OfflineError())).toBe("You are offline.");
    // The web's relay answering for a server it could not reach is no answer.
    expect(lineOf("form", "save")(answered(503, "server_unreachable"))).toBe(
      "Could not confirm. Check your connection and try again.",
    );
  });

  it("never says a write that is not a save could not save: its server fault reads as no answer", () => {
    expect(lineOf("form", "other")(answered(500))).toBe("Could not confirm. Check your connection and try again.");
    expect(lineOf("status", "other")(answered(500))).toBe("Could not confirm. Try again.");
  });

  it("gives a refusal its code's own line, whatever the write", () => {
    expect(lineOf("form", "save")(answered(404, "recipe_not_found"))).toBe(
      lineOf("form", "other")(answered(404, "recipe_not_found")),
    );
    expect(lineOf("form", "save")(answered(404, "recipe_not_found"))).not.toMatch(/Could not/);
  });
});

describe("useSaveRefusalLine", () => {
  it("says a server fault could not save, and keeps every other failure's own line", () => {
    const line = renderHook(() => useSaveRefusalLine()).result.current;
    expect(line(answered(500))).toBe("Could not save. Try again.");
    expect(line(answered(409, "barcode_taken"))).toBe("One of your foods already has this barcode.");
    expect(line(noAnswer())).toBe("Hovimestari cannot be reached right now. Try again in a moment.");
  });
});
