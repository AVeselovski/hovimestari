import { TEST_USER } from "@/__tests__/helpers/auth";
import { api } from "@/lib/api";
import { getFillAlternatives, proposeFill } from "@/lib/api/fills";
import { getSuggestions } from "@/lib/api/gap";
import { getMe } from "@/lib/api/users";
import { NOTHING_LEFT_OUT } from "@hovimestari/types";
import type { AxiosAdapter } from "axios";
import { answeredLeftOut, leftOutCountOf, leftOutInEffect, leftOutKey, leftOutOf, listLeftOutOf } from "../leftOut";

// A web build meets a server from before the list's left-out choice for one
// deploy, and the web reads answers as plain casts, not through their
// schemas. Each old body here goes through the real API function, over the
// real axios instance with a fake transport, and the helpers read it as
// "nothing left out" and 0.

/** Answers every request with `body`, as a server would, and records what was asked. */
function serverAnswering(body: unknown): { asked: string[] } {
  const asked: string[] = [];
  const adapter: AxiosAdapter = async (config) => {
    asked.push(`${config.method?.toUpperCase()} ${config.url}`);
    return { data: body, status: 200, statusText: "OK", headers: {}, config };
  };
  api.defaults.adapter = adapter;
  return { asked };
}

const original = api.defaults.adapter;
afterEach(() => {
  api.defaults.adapter = original;
});

describe("an answer from a server without the choice", () => {
  it("reads a suggestions list with no leftOut and no leftOutCount as nothing left out and 0", async () => {
    const { asked } = serverAnswering({ date: "2026-12-14", gap: null, suggestions: [], overCount: 0 });
    const list = await getSuggestions("2026-12-14", false);
    expect(asked).toEqual(["GET /days/2026-12-14/suggestions"]);
    expect(list).not.toHaveProperty("leftOut");
    expect(leftOutOf(list)).toEqual(NOTHING_LEFT_OUT);
    expect(leftOutCountOf(list)).toBe(0);
  });

  it("reads a proposal with no leftOut as nothing left out", async () => {
    serverAnswering({ days: [], repeats: [] });
    const proposal = await proposeFill({ dates: ["2026-12-14"], shownBefore: [] });
    expect(proposal).not.toHaveProperty("leftOut");
    expect(leftOutOf(proposal)).toEqual(NOTHING_LEFT_OUT);
  });

  it("reads alternatives with no leftOut as nothing left out", async () => {
    serverAnswering({ alternatives: [] });
    const answer = await getFillAlternatives({
      date: "2026-12-14",
      proposal: [],
      replace: { kind: "recipe", id: crypto.randomUUID() },
    });
    expect(leftOutOf(answer)).toEqual(NOTHING_LEFT_OUT);
  });

  it("reads an account with no listLeftOut as nothing left out", async () => {
    const old: Partial<typeof TEST_USER> = { ...TEST_USER };
    delete old.listLeftOut;
    serverAnswering(old);
    const me = await getMe();
    expect(me).not.toHaveProperty("listLeftOut");
    expect(listLeftOutOf(me)).toEqual(NOTHING_LEFT_OUT);
  });

  it("reads a choice with a part missing as the part that is there", () => {
    expect(listLeftOutOf({ listLeftOut: { kinds: ["recipe"] } as never })).toEqual({ kinds: ["recipe"], sources: [] });
    expect(listLeftOutOf(null)).toEqual(NOTHING_LEFT_OUT);
  });
});

describe("an answer from a server with the choice", () => {
  it("reads what it says", async () => {
    const leftOut = { kinds: ["saved_meal" as const], sources: ["Calori"] };
    serverAnswering({ date: "2026-12-14", gap: null, suggestions: [], overCount: 0, leftOut, leftOutCount: 4 });
    const list = await getSuggestions("2026-12-14", true);
    expect(leftOutOf(list)).toEqual(leftOut);
    expect(leftOutCountOf(list)).toBe(4);
  });
});

describe("leftOutKey", () => {
  it("gives two equal choices one key and two different choices two", () => {
    const a = leftOutKey({ kinds: ["recipe"], sources: ["Calori", "Wolt"] });
    expect(leftOutKey({ kinds: ["recipe"], sources: ["Calori", "Wolt"] })).toBe(a);
    expect(leftOutKey({ kinds: ["recipe"], sources: ["Calori"] })).not.toBe(a);
    // A source cannot pose as a kind: the two parts are kept apart.
    expect(leftOutKey({ kinds: [], sources: ["recipe"] })).not.toBe(leftOutKey({ kinds: ["recipe"], sources: [] }));
    // Whatever a source holds, it stays one source.
    expect(leftOutKey({ kinds: [], sources: ["a\nb"] })).not.toBe(leftOutKey({ kinds: [], sources: ["a", "b"] }));
    expect(leftOutKey({ kinds: [], sources: ["a|b"] })).not.toBe(leftOutKey({ kinds: [], sources: ["a", "b"] }));
  });
});

describe("leftOutInEffect", () => {
  it("drops the sources while Saved meals is left out, and keeps everything else as it is", () => {
    expect(leftOutInEffect({ kinds: ["saved_meal"], sources: ["Calori", "Wolt"] })).toEqual({
      kinds: ["saved_meal"],
      sources: [],
    });
    expect(leftOutInEffect({ kinds: ["recipe", "saved_meal", "food"], sources: ["Calori"] })).toEqual({
      kinds: ["recipe", "saved_meal", "food"],
      sources: [],
    });
    const listed = { kinds: ["recipe" as const], sources: ["Calori"] };
    expect(leftOutInEffect(listed)).toBe(listed);
    expect(leftOutInEffect({ kinds: [], sources: [] })).toEqual({ kinds: [], sources: [] });
  });
});

describe("answeredLeftOut", () => {
  it("reads the choice an answer says, and null for an answer that does not say", () => {
    expect(answeredLeftOut({ leftOut: { kinds: ["food"], sources: [] } })).toEqual({ kinds: ["food"], sources: [] });
    expect(answeredLeftOut({ leftOut: { kinds: [], sources: [] } })).toEqual({ kinds: [], sources: [] });
    expect(answeredLeftOut({})).toBeNull();
    expect(answeredLeftOut({ leftOut: null })).toBeNull();
  });
});
