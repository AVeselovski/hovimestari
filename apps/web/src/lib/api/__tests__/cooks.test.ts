import { api } from "@/lib/api";
import type { CookEditBody } from "@hovimestari/types";
import { updateCook } from "../cooks";

// ---------------------------------------------------------------------------
// The route a change of a batch goes to: it names the batch, since every
// serving from it changes.
// ---------------------------------------------------------------------------

jest.mock("@/lib/api", () => ({ api: { get: jest.fn(), post: jest.fn(), put: jest.fn() } }));

it("puts the batch under its own id, and answers what the server answered", async () => {
  const body: CookEditBody = { date: "2026-11-16", servings: 3, lines: [] };
  const answer = { cook: { id: "cook-1" }, days: [], outcome: "changed" };
  jest.mocked(api.put).mockResolvedValue({ data: answer });
  expect(await updateCook("cook-1", body)).toBe(answer);
  expect(jest.mocked(api.put).mock.calls).toEqual([["/cooks/cook-1", body]]);
});
