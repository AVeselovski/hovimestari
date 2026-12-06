import { fineliFood, uuid } from "@/components/foods/__tests__/support";
import type { FavouriteFood } from "@hovimestari/types";
import { FakeDays } from "./fakeDays";
import { fakePlan } from "./fakeFills";

// The fill's fake plan route refuses what the server refuses, so a suite
// that leans on it cannot pass where the server would answer 404.

/** Banana with its last portion, a 55 g piece, and Rahka with a portion of its own. */
function library(): { server: FakeDays; banana: FavouriteFood; bananaPiece: string; rahkaTub: string } {
  const server = new FakeDays();
  const bananaPiece = uuid();
  const rahkaTub = uuid();
  const banana: FavouriteFood = {
    ...fineliFood("Banana"),
    isFavourite: true,
    lastAmount: { grams: 110, portion: { id: bananaPiece, unit: null, name: "Piece", count: 2 } },
  };
  const rahka: FavouriteFood = {
    ...fineliFood("Rahka"),
    isFavourite: true,
    lastAmount: { grams: 250, portion: { id: rahkaTub, unit: null, name: "Tub", count: 1 } },
  };
  server.portionGrams.set(bananaPiece, 55);
  server.portionGrams.set(rahkaTub, 250);
  server.favourites = [banana, rahka];
  for (const f of [banana, rahka]) server.foods.set(f.id, f);
  return { server, banana, bananaPiece, rahkaTub };
}

const planFood = (foodId: string, portionId: string) => ({
  entries: [{ kind: "food" as const, id: uuid(), date: "2026-11-17", foodId, amount: { portionId, count: 2 } }],
});

describe("fakePlan", () => {
  it("plans a food as a count of its own portion", () => {
    const { server, banana, bananaPiece } = library();
    const answer = fakePlan(server, planFood(banana.id, bananaPiece));
    expect(answer.outcome).toBe("created");
    expect(server.entries).toHaveLength(1);
  });

  it("answers 404 for a portion of another food, and adds nothing", () => {
    const { server, banana, rahkaTub } = library();
    expect(() => fakePlan(server, planFood(banana.id, rahkaTub))).toThrow(
      expect.objectContaining({ response: { status: 404, data: { code: "portion_not_found" } } }),
    );
    expect(server.entries).toHaveLength(0);
  });
});
