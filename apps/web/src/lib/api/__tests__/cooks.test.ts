import { api } from "@/lib/api";
import type { CookEditBody } from "@hovimestari/types";
import { updateEntryCook } from "../cooks";

// ---------------------------------------------------------------------------
// The route a change of a batch goes to: it names the entry, never the batch,
// since only that entry changes.
// ---------------------------------------------------------------------------

jest.mock("@/lib/api", () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));

it("puts the batch of one entry under that entry, and answers what the server answered", async () => {
  const body: CookEditBody = { date: "2026-11-16", servings: 3, lines: [] };
  const answer = { cook: { id: "cook-2" }, days: [], outcome: "changed" };
  jest.mocked(api.put).mockResolvedValue({ data: answer });
  expect(await updateEntryCook("entry-1", body)).toBe(answer);
  expect(jest.mocked(api.put).mock.calls).toEqual([["/entries/entry-1/cook", body]]);
});
