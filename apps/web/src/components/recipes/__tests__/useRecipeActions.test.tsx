import { createTestQueryClient, queryWrapper } from "@/__tests__/helpers/queryClient";
import { refusal } from "@/components/foods/__tests__/support";
import { setRecipeArchived } from "@/lib/api/recipes";
import type { RecipeSummary } from "@hovimestari/types";
import { act, renderHook } from "@testing-library/react";
import { useRecipeActions, type RecipeOutcome } from "../useRecipeActions";

// A recipe's archive and restore on their own: the line a failure answers,
// which the Library's row and the recipe's page show.

jest.mock("@/lib/api/recipes", () => ({ setRecipeArchived: jest.fn(), setRecipeFavourite: jest.fn() }));

const soup = { id: "22222222-2222-4222-9222-222222222222", name: "Lentil soup" } as RecipeSummary;

async function archive(): Promise<RecipeOutcome> {
  const { result } = renderHook(() => useRecipeActions(), { wrapper: queryWrapper(createTestQueryClient()) });
  let outcome!: RecipeOutcome;
  await act(async () => {
    outcome = await result.current.setArchived(soup, true);
  });
  return outcome;
}

describe("useRecipeActions", () => {
  it("answers a server fault on an archive with the save's line: an archive is a save", async () => {
    jest.mocked(setRecipeArchived).mockRejectedValue(refusal(500, "internal_error"));
    expect(await archive()).toEqual({ ok: false, failure: "Could not save. Try again." });
  });

  it("answers no answer with the line that says it could not confirm", async () => {
    jest
      .mocked(setRecipeArchived)
      .mockRejectedValue(Object.assign(new Error("timeout"), { isAxiosError: true, code: "ECONNABORTED" }));
    expect(await archive()).toEqual({
      ok: false,
      failure: "Could not confirm. Check your connection and try again.",
    });
  });
});
