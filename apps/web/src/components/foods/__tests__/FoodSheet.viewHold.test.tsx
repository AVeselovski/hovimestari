import { tap } from "@/__tests__/helpers/tap";
import { viewHoldPassed } from "@/__tests__/sheet";
import { ARM_DELAY_MS } from "@/hooks/usePressGuard";
import { getSavedMeals } from "@/lib/api/savedMeals";
import type { FoodDetail } from "@hovimestari/types";
import { act, fireEvent, render, waitFor, within } from "@testing-library/react";
import { FoodSheet } from "../FoodSheet";
import { installLookups, keepProduct, lookups, releaseLookups } from "./barcodeServer";
import { body, dialog, installServer, type } from "./foodSheetServer";
import { fakeLogActions, offFood, SHEET_DATE } from "./support";

// A food a barcode opens appears under the finger too: after Look up finds
// it, and after a tap on the barcode block's row that holds it. For the half
// second after, the food's view takes no press, so a tap on Log, live with
// the food's last amount, writes nothing. The same tap after the half second
// logs once. The fake server answers what it holds (./barcodeServer.ts).

jest.mock("next/navigation", () => ({ useRouter: () => ({ push: jest.fn() }), usePathname: () => "/" }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn().mockResolvedValue({ items: [] }) }));
jest.mock("@/lib/api/recipes", () => ({ getRecipes: jest.fn().mockResolvedValue({ recipes: [] }) }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn(),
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
  lookupBarcode: jest.fn(),
}));

jest.setTimeout(15_000);

const CODE = "6408430000258";
const milk: FoodDetail = offFood("Eila laktoositon kevytmaitojuoma, Valio", CODE, {
  per100g: { energyKcal: 39, proteinG: 3.3, carbsG: 3.125, fatG: 1.5 },
  lastAmount: { grams: 250, portion: null },
});

beforeEach(() => {
  installServer();
  installLookups();
  jest.mocked(getSavedMeals).mockReset().mockResolvedValue({ meals: [] });
  keepProduct(CODE, milk);
});
afterEach(() => jest.useRealTimers());

const logButton = () => within(dialog()).getByRole("button", { name: "Log" });
const amount = () => within(dialog()).getByRole("textbox", { name: "Amount" }) as HTMLInputElement;
const block = () => body().querySelector<HTMLElement>("[data-barcode-result]");
const heldRow = () => block()?.querySelector<HTMLElement>('[data-list="barcode"] [data-food-row]') ?? null;
const wait = (ms: number) =>
  act(async () => {
    jest.advanceTimersByTime(ms);
  });

function renderSheet() {
  const actions = fakeLogActions();
  actions.add.mockResolvedValue({ outcome: "created", announce: jest.fn() });
  render(<FoodSheet open onClose={jest.fn()} returnFocusTo={null} date={SHEET_DATE} actions={actions} />);
  return actions;
}

describe("A food a barcode opens, in the half second after", () => {
  it("logs nothing on a tap on Log after Look up finds it, and logs once after the half second", async () => {
    const actions = renderSheet();
    type(CODE);
    lookups.hold = true;
    fireEvent.click(within(block()!).getByRole("button", { name: "Look up" }));
    await waitFor(() => expect(lookups.held).toHaveLength(1));
    // The answer lands on the fake clock: the view opens as it lands.
    jest.useFakeTimers();
    await releaseLookups();
    for (let ms = 0; ms < 100 && within(dialog()).queryByRole("textbox", { name: "Amount" }) === null; ms += 10) {
      await wait(10);
    }
    expect(amount().value).toBe("250");
    tap(logButton());
    await wait(0);
    expect(actions.add).not.toHaveBeenCalled();
    await wait(ARM_DELAY_MS);
    tap(logButton());
    await wait(0);
    expect(actions.add).toHaveBeenCalledTimes(1);
  });

  it("logs nothing on a tap on Log after the barcode block's row opens it, and logs once after the half second", async () => {
    const actions = renderSheet();
    type(CODE);
    fireEvent.click(within(block()!).getByRole("button", { name: "Look up" }));
    await waitFor(() => expect(within(dialog()).queryByRole("button", { name: "Back" })).not.toBeNull());
    await viewHoldPassed();
    fireEvent.click(within(dialog()).getByRole("button", { name: "Back" }));
    await waitFor(() => expect(heldRow()).not.toBeNull());
    jest.useFakeTimers();
    tap(heldRow()!);
    await wait(0);
    expect(amount().value).toBe("250");
    tap(logButton());
    await wait(0);
    expect(actions.add).not.toHaveBeenCalled();
    await wait(ARM_DELAY_MS);
    tap(logButton());
    await wait(0);
    expect(actions.add).toHaveBeenCalledTimes(1);
  });
});
