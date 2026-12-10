import { createTestQueryClient, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { searchFoods } from "@/lib/api/foods";
import { onlineManager, type QueryClient } from "@tanstack/react-query";
import { act, screen } from "@testing-library/react";
import { addOwn, back, body, installServer, openDetail, renderSheet, server, settle, type } from "./foodSheetServer";
import { detailOf, ownFood } from "./support";

// Back from a view finds the lists, or the search's answer, it left in the
// cache, also when the view stayed open past the cache's idle time. The
// query cache collects a query no screen observes once that time is out.
// Here the collection is done at once, with `removeQueries` on the queries
// that have no observer, which is what the collection removes. Every read the
// sheet makes after that hangs, as on a slow network, so only what the cache
// still holds can be on screen when Back lands.
//
// jsdom lays nothing out, so these tests cannot show the scroll the browser
// would clamp. They show what decides it: the rows are drawn in the render
// Back makes, the scroll is put back to where it was, and the opened row
// takes focus. Measured live, a list that was not drawn yet left the sheet
// at its top.

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/" }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn().mockResolvedValue({ items: [] }) }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn().mockResolvedValue({ recipes: [] }) }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn().mockResolvedValue({ meals: [] }),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  deleteSavedMeal: jest.fn(),
}));
jest.mock("@/lib/api/foods", () => ({
  searchFoods: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
  getFood: jest.fn(),
  createFood: jest.fn(),
  updateFood: jest.fn(),
  deleteFood: jest.fn(),
  addPortion: jest.fn(),
  updatePortion: jest.fn(),
  deletePortion: jest.fn(),
  setFavourite: jest.fn(),
}));

beforeEach(installServer);
afterEach(() => onlineManager.setOnline(true));

/** What the cache's collection does once its idle time is out: every query with no observer goes. */
const collect = (client: QueryClient) =>
  act(() => client.removeQueries({ predicate: (query) => query.getObserversCount() === 0 }));
const rowOf = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}`) });

describe("FoodSheet, Back after the cache's idle time", () => {
  it("draws the lists in Back's own render, puts the scroll back and focuses the opened row", async () => {
    addOwn(detailOf(ownFood("Oma rahka")));
    addOwn(detailOf(ownFood("Oma puuro")));
    const client = registerTestQueryClient(createTestQueryClient());
    renderSheet(client);
    await screen.findByText("Oma rahka");
    body().scrollTop = 300;
    await openDetail("Oma rahka");
    server.holdReads = true;
    collect(client);

    back();

    expect(rowOf("Oma rahka")).toHaveFocus();
    expect(screen.getByText("Oma puuro")).toBeInTheDocument();
    expect(body().scrollTop).toBe(300);
  });

  it("draws the search's answer in Back's own render, with focus on the opened row", async () => {
    const client = registerTestQueryClient(createTestQueryClient());
    renderSheet(client);
    type("rahka");
    await settle();
    await screen.findByText("Rahka, maustamaton");
    body().scrollTop = 120;
    await openDetail("Rahka, maustamaton");
    server.holdReads = true;
    collect(client);

    back();

    expect(rowOf("Rahka, maustamaton")).toHaveFocus();
    expect(screen.getByText("Rahka, vaniljalla")).toBeInTheDocument();
    expect(body().scrollTop).toBe(120);
    expect(searchFoods).toHaveBeenCalledTimes(1);
  });
});
