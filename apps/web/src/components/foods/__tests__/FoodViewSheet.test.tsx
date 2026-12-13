import { deferred } from "@/__tests__/helpers/queryClient";
import { confirmArmed, viewHoldPassed } from "@/__tests__/sheet";
import { toasts } from "@/components/day/__tests__/harness";
import {
  fillOwnFood,
  formField,
  openDialogs,
  ownForm,
  rowIn,
  searchField,
  setUpFoodsPage,
  typeInForm,
  typeSearch,
  view,
} from "@/components/recipes/__tests__/libraryFoodsSetup";
import {
  catalogueStore,
  foodStore,
  pinClock,
  renderRecipes,
  renderRecipesHolding,
  rowNames,
  serveCatalogue,
  serveFoods,
} from "@/components/recipes/__tests__/recipesHarness";
import { createFood, getFood, lookupBarcode, searchFoodsSplit, setFavourite } from "@/lib/api/foods";
import type { FoodDetail } from "@hovimestari/types";
import { onlineManager } from "@tanstack/react-query";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import messages from "../../../../messages/en.json";
import { detailOf, fineliFood, listsInPlace, offFood, refusal } from "./support";

// The Library's food view (FoodViewSheet), on the real page: it opens on the
// row's food at once, copies a catalogue food as the person's own, closes
// with its children in one update on every path that closes it, with focus
// where the design names, and stars a food in every list the tab shows.

jest.mock("@/contexts/AuthContext");
jest.mock("@/lib/api/days", () => ({ getDay: jest.fn(), getDaySummaries: jest.fn() }));
jest.mock("@/lib/api/log", () => ({ getRecents: jest.fn() }));
jest.mock("@/lib/api/savedMeals", () => ({
  getSavedMeals: jest.fn(),
  createSavedMeal: jest.fn(),
  saveAndLog: jest.fn(),
  updateSavedMeal: jest.fn(),
  setSavedMealArchived: jest.fn(),
  deleteSavedMeal: jest.fn(),
}));
jest.mock("@/lib/api/entries", () => ({
  addEntry: jest.fn(),
  setEntriesStatus: jest.fn(),
  patchEntry: jest.fn(),
  removeEntry: jest.fn(),
  restoreEntry: jest.fn(),
}));
jest.mock("@/lib/api/targets", () => ({ getTargets: jest.fn(), putTargets: jest.fn(), deleteTargets: jest.fn() }));
jest.mock("@/lib/api/foods", () => ({
  getFood: jest.fn(),
  searchFoods: jest.fn(),
  searchFoodsSplit: jest.fn(),
  getScannedFoods: jest.fn(),
  lookupBarcode: jest.fn(),
  getFavouriteFoods: jest.fn(),
  getOwnFoods: jest.fn(),
  setFavourite: jest.fn(),
  createFood: jest.fn(),
  updateFood: jest.fn(),
  deleteFood: jest.fn(),
  addPortion: jest.fn(),
  updatePortion: jest.fn(),
  deletePortion: jest.fn(),
}));
jest.mock("next/navigation", () => ({
  useRouter: () => ({ replace: jest.fn(), push: jest.fn() }),
  useSearchParams: () => new URLSearchParams("show=foods"),
  usePathname: () => "/recipes",
}));
jest.mock("@/lib/api/recipes", () => ({
  getRecipes: jest.fn(),
  getRecipe: jest.fn(),
  createRecipe: jest.fn(),
  updateRecipe: jest.fn(),
  setRecipeArchived: jest.fn(),
  setRecipeFavourite: jest.fn(),
  deleteRecipe: jest.fn(),
}));
jest.mock("@/components/foods/scanner/decoder", () => ({ loadDecoder: jest.fn() }));

jest.setTimeout(15_000);

const OWN = "recipes-foods";
const SCANNED = "recipes-scanned";
const CODE = "6408430000258";

let clock: jest.SpyInstance;
let quark: FoodDetail;
let product: FoodDetail;
let pancake: FoodDetail;
let rye: FoodDetail;

beforeEach(() => {
  clock = pinClock();
  [pancake, rye] = serveFoods(["Rahka pancake", "Rye bread"]);
  quark = detailOf(fineliFood("Rahka, maustamaton"));
  product = offFood("Valio rahka", CODE);
  serveCatalogue([quark], [product]);
  jest.mocked(setFavourite).mockReset().mockResolvedValue(undefined);
  setUpFoodsPage();
});
afterEach(() => clock.mockRestore());

const inView = (food: FoodDetail) => within(view(food.name)!);
const back = (food: FoodDetail) => fireEvent.click(inView(food).getByRole("button", { name: "Back" }));

/** Presses the row of `food` in `list` once the lists are in, and waits for the view's presses. */
async function open(list: string, food: FoodDetail): Promise<HTMLElement> {
  await waitFor(() => expect(rowIn(list, food)).not.toBeNull());
  await listsInPlace();
  const row = rowIn(list, food)!;
  fireEvent.click(row);
  await waitFor(() => expect(view(food.name)).not.toBeNull());
  await viewHoldPassed(() => view(food.name)!);
  return row;
}

describe("The food view, opened from a row", () => {
  it("opens on the row's food at once, with no busy row, and the detail fills it in", async () => {
    renderRecipes();
    await waitFor(() => expect(rowIn(SCANNED, product)).not.toBeNull());
    await listsInPlace();
    const gate = deferred<void>();
    const answer = jest.mocked(getFood).getMockImplementation()!;
    jest.mocked(getFood).mockImplementationOnce(async (id, req) => {
      await gate.promise;
      return answer(id, req);
    });
    const row = rowIn(SCANNED, product)!;
    fireEvent.click(row);
    // In the update of the press: the view on the summary, no read awaited, no ring on the row.
    expect(view("Valio rahka")).not.toBeNull();
    expect(row).not.toHaveAttribute("aria-busy");
    expect(inView(product).queryByRole("button", { name: /^Copy as my food/ })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await act(async () => gate.resolve());
    await waitFor(() =>
      expect(inView(product).getByRole("button", { name: /^Copy as my food/ })).not.toHaveAttribute("aria-disabled"),
    );
    // Logging is the log sheet's: the view holds no amount and no Add.
    expect(inView(product).queryByRole("textbox", { name: "Amount" })).toBeNull();
  });

  it("closes on Back and puts focus back on the row that opened it", async () => {
    renderRecipes();
    const row = await open(SCANNED, product);
    expect(inView(product).getByRole("button", { name: "Back" })).toHaveFocus();
    back(product);
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(row).toHaveFocus());
  });

  it("dims the star while writes wait for today, sends nothing on a press, and takes a press once today answers", async () => {
    const { setHolding } = renderRecipesHolding(true);
    await open(SCANNED, product);
    const star = () => inView(product).getByRole("button", { name: "Favourite" });
    expect(star()).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(star());
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(setFavourite).not.toHaveBeenCalled();
    expect(star()).toHaveAttribute("aria-pressed", "false");
    setHolding(false);
    expect(star()).not.toHaveAttribute("aria-disabled");
    fireEvent.click(star());
    await waitFor(() => expect(star()).toHaveAttribute("aria-pressed", "true"));
    expect(setFavourite).toHaveBeenCalledWith(product.id, true);
  });

  it("stars the food, and its Recently scanned row shows the star at once", async () => {
    // The row's own star control, read from the page under the open sheet.
    const rowStar = () => rowIn(SCANNED, product)!.parentElement!.querySelector("[data-row-star]");
    renderRecipes();
    await open(SCANNED, product);
    const gate = deferred<void>();
    jest.mocked(setFavourite).mockImplementation(() => gate.promise);
    fireEvent.click(inView(product).getByRole("button", { name: "Favourite" }));
    // Before the server answers: the star in the view and the row under it.
    await waitFor(() =>
      expect(inView(product).getByRole("button", { name: "Favourite" })).toHaveAttribute("aria-pressed", "true"),
    );
    await waitFor(() => expect(rowStar()).toHaveAttribute("aria-pressed", "true"));
    expect(setFavourite).toHaveBeenCalledWith(product.id, true);
    await act(async () => gate.resolve());
    expect(rowStar()).toHaveAttribute("aria-pressed", "true");
  });

  it("opened offline: the row's figures, the portions line and no Copy as my food, which comes once back online", async () => {
    renderRecipes();
    await waitFor(() => expect(rowIn(SCANNED, product)).not.toBeNull());
    await listsInPlace();
    jest.mocked(getFood).mockClear();
    try {
      act(() => onlineManager.setOnline(false));
      fireEvent.click(rowIn(SCANNED, product)!);
      await waitFor(() => expect(view(product.name)).not.toBeNull());
      const section = (id: string) => view(product.name)!.querySelector<HTMLElement>(`[aria-labelledby="${id}"]`)!;
      await waitFor(() =>
        expect(section("food-portions")).toHaveTextContent(messages.foods.detail.portionsUnavailable),
      );
      // The row's figures, from its summary.
      const figures = section("food-per-100g");
      expect(figures).toHaveTextContent("Protein");
      expect(inView(product).queryByRole("button", { name: /^Copy as my food/ })).toBeNull();
      expect(getFood).not.toHaveBeenCalled();
      // Back online, the detail is read and the copy comes back.
      act(() => onlineManager.setOnline(true));
      expect(await inView(product).findByRole("button", { name: /^Copy as my food/ })).not.toHaveAttribute(
        "aria-disabled",
      );
      expect(section("food-per-100g")).toBe(figures);
    } finally {
      act(() => onlineManager.setOnline(true));
    }
  });

  it("says on the view's own line that the device is offline when a star is pressed offline, and sends nothing", async () => {
    renderRecipes();
    await open(SCANNED, product);
    const onLine = jest.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    jest.mocked(setFavourite).mockRejectedValue(new TypeError("Failed to fetch"));
    try {
      act(() => void window.dispatchEvent(new Event("offline")));
      fireEvent.click(inView(product).getByRole("button", { name: "Favourite" }));
      // The line at the top of the body, as in the log sheet's view: a toast would sit under the sheet.
      await waitFor(() => expect(view("Valio rahka")).toHaveTextContent(messages.common.offline));
      expect(inView(product).getByRole("button", { name: "Favourite" })).toHaveAttribute("aria-pressed", "false");
      expect(setFavourite).not.toHaveBeenCalled();
      expect(toasts()).toEqual([]);
    } finally {
      onLine.mockRestore();
      act(() => void window.dispatchEvent(new Event("online")));
    }
  });
});

describe("Edit food, from the view", () => {
  it("saves a rename that the view's title and the My foods row show, and focus returns to Edit food", async () => {
    renderRecipes();
    const row = await open(OWN, pancake);
    fireEvent.click(await inView(pancake).findByRole("button", { name: "Edit food" }));
    await screen.findByRole("dialog", { name: "Edit food" });
    expect(formField("Name").value).toBe("Rahka pancake");
    typeInForm("Name", "Spelt pancake");
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Edit food" })).toBeNull());
    // The view takes the new name in its title, its header line and its heading.
    const renamed = { ...pancake, name: "Spelt pancake" };
    await waitFor(() => expect(view("Spelt pancake")).not.toBeNull());
    expect(view("Rahka pancake")).toBeNull();
    expect(view("Spelt pancake")!.querySelector("[data-view-name]")).toHaveTextContent(/^Spelt pancake$/);
    expect(inView(renamed).getByRole("heading", { level: 2 })).toHaveTextContent(/^Spelt pancake$/);
    // Under the sheet, the row takes the name and moves to its place by name.
    await waitFor(() => expect(rowNames("My foods", OWN)).toEqual(["Rye bread", "Spelt pancake"]));
    expect(rowIn(OWN, pancake)).toHaveTextContent("Spelt pancake");
    await waitFor(() => expect(inView(renamed).getByRole("button", { name: "Edit food" })).toHaveFocus());
    back(renamed);
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(rowIn(OWN, pancake)).toHaveFocus());
    expect(row.isConnected).toBe(true);
  });
});

describe("Copy as my food, from the view", () => {
  it("takes no press before the food's detail lands, then opens the form on the detail, barcode included", async () => {
    renderRecipes();
    await waitFor(() => expect(rowIn(SCANNED, product)).not.toBeNull());
    await listsInPlace();
    const gate = deferred<void>();
    const answer = jest.mocked(getFood).getMockImplementation()!;
    jest.mocked(getFood).mockImplementationOnce(async (id, req) => {
      await gate.promise;
      return answer(id, req);
    });
    fireEvent.click(rowIn(SCANNED, product)!);
    await waitFor(() => expect(view(product.name)).not.toBeNull());
    await viewHoldPassed(() => view(product.name)!);
    // The row's summary holds no barcode and no portions, so a press now would open a form short of both.
    const copy = inView(product).getByRole("button", { name: /^Copy as my food/ });
    expect(copy).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(copy);
    expect(screen.queryByRole("dialog", { name: "New food" })).toBeNull();
    await act(async () => gate.resolve());
    await waitFor(() => expect(copy).not.toHaveAttribute("aria-disabled"));
    // The same button, in the same place: nothing under it moved as the detail landed.
    expect(inView(product).getByRole("button", { name: /^Copy as my food/ })).toBe(copy);
    fireEvent.click(copy);
    await screen.findByRole("dialog", { name: "New food" });
    expect(formField("Barcode (optional)").value).toBe(CODE);
  });

  it("opens the form filled in, and the saved copy shows in the view and in My foods under it", async () => {
    renderRecipes();
    await open(SCANNED, product);
    fireEvent.click(await inView(product).findByRole("button", { name: /^Copy as my food/ }));
    await screen.findByRole("dialog", { name: "New food" });
    expect(formField("Name").value).toBe("Valio rahka");
    expect(formField("Barcode (optional)").value).toBe(CODE);
    fireEvent.change(formField("Name"), { target: { value: "Rahka, my own" } });
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(view("Rahka, my own")).not.toBeNull());
    await waitFor(() =>
      expect(view("Rahka, my own")!.querySelector("[data-food-source]")).toHaveTextContent("My food"),
    );
    expect(screen.queryByRole("dialog", { name: "New food" })).toBeNull();
    // Under the sheet, by name.
    await waitFor(() => expect(rowNames("My foods", OWN)).toEqual(["Rahka pancake", "Rahka, my own", "Rye bread"]));
    // The product stays as it was: a copy is a new food.
    expect(catalogueStore.get(product.id)).toEqual(product);
  });

  it("holds the copy as the barcode block's found food, after a copy of the product the barcode found", async () => {
    jest.mocked(lookupBarcode).mockResolvedValue({ result: "found", food: product, newlyVisible: false });
    renderRecipes();
    await waitFor(() => expect(rowIn(OWN, rye)).not.toBeNull());
    typeSearch(CODE);
    const block = () => document.querySelector<HTMLElement>("[data-barcode-result]")!;
    fireEvent.click(within(block()).getByRole("button", { name: "Look up" }));
    await waitFor(() => expect(view("Valio rahka")).not.toBeNull());
    await viewHoldPassed(() => view("Valio rahka")!);
    fireEvent.click(await inView(product).findByRole("button", { name: /^Copy as my food/ }));
    await screen.findByRole("dialog", { name: "New food" });
    fillOwnFood("Rahka, my own");
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(view("Rahka, my own")).not.toBeNull());
    expect(createFood).toHaveBeenCalledWith(expect.objectContaining({ barcode: CODE }));
    back({ ...product, name: "Rahka, my own" });
    await waitFor(() => expect(openDialogs()).toEqual([]));
    // The block shows the copy, found, with no second lookup, and focus is on its row.
    expect(block()).toHaveAttribute("data-barcode-result", "found");
    expect(block()).toHaveTextContent("Rahka, my own");
    expect(lookupBarcode).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(block().querySelector("[data-food-row]")).toHaveFocus());
  });

  it("saves a second copy of the same scanned product at once: its form leaves out the barcode the first copy has", async () => {
    // As the server: a product's detail says whether an own food has its barcode, and a barcode belongs to one own food.
    const holderOf = (code: string | null) => {
      const held = [...foodStore.values()].find(
        (f) => code !== null && f.barcode?.padStart(14, "0") === code.padStart(14, "0"),
      );
      return held ? { id: held.id, name: held.name } : null;
    };
    const owned = (code: string | null) => holderOf(code) !== null;
    const read = jest.mocked(getFood).getMockImplementation()!;
    jest.mocked(getFood).mockImplementation(async (id, req) => {
      const food = await read(id, req);
      return food.source === "user"
        ? { ...food, barcodeInOwnFood: false, ownFoodWithBarcode: null }
        : { ...food, barcodeInOwnFood: owned(food.barcode), ownFoodWithBarcode: holderOf(food.barcode) };
    });
    const create = jest.mocked(createFood).getMockImplementation()!;
    jest.mocked(createFood).mockImplementation(async (body) => {
      if (owned(body.barcode ?? null)) throw refusal(409, "barcode_taken");
      return create(body);
    });
    renderRecipes();
    await open(SCANNED, product);
    fireEvent.click(await inView(product).findByRole("button", { name: /^Copy as my food/ }));
    await screen.findByRole("dialog", { name: "New food" });
    expect(formField("Barcode (optional)").value).toBe(CODE);
    fireEvent.change(formField("Name"), { target: { value: "Rahka, first" } });
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(view("Rahka, first")).not.toBeNull());
    back({ ...product, name: "Rahka, first" });
    await waitFor(() => expect(openDialogs()).toEqual([]));

    await open(SCANNED, product);
    const copy = await inView(product).findByRole("button", { name: /^Copy as my food/ });
    await waitFor(() => expect(copy).not.toHaveAttribute("aria-disabled"));
    fireEvent.click(copy);
    await screen.findByRole("dialog", { name: "New food" });
    // The first copy keeps the barcode, so a scan keeps finding it. This copy opens without it.
    expect(formField("Barcode (optional)").value).toBe("");
    // The empty field says why, and names the food a scan finds.
    expect(within(ownForm()).getByText("Your food Rahka, first already has this barcode.")).toBeInTheDocument();
    expect(formField("Name").value).toBe("Valio rahka");
    fireEvent.change(formField("Name"), { target: { value: "Rahka, second" } });
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(view("Rahka, second")).not.toBeNull());
    expect(jest.mocked(createFood).mock.calls.map(([body]) => body.barcode ?? null)).toEqual([CODE, null]);
    expect(screen.queryByText(messages.errors.barcode_taken)).toBeNull();
  });

  it("keeps the search's rows, and the row that opened the view, mounted under it while the search reads again", async () => {
    renderRecipes();
    typeSearch("rahka");
    await waitFor(() => expect(rowIn("results", quark)).not.toBeNull());
    const opener = rowIn("results", quark)!;
    const ownRow = rowIn("results-own", pancake)!;
    fireEvent.click(opener);
    await waitFor(() => expect(view(quark.name)).not.toBeNull());
    await viewHoldPassed(() => view(quark.name)!);
    // The search's next read is held, so the rows under the view are what the cache held across the save.
    const gate = deferred<void>();
    const answer = jest.mocked(searchFoodsSplit).getMockImplementation()!;
    jest.mocked(searchFoodsSplit).mockImplementation(async (q, req) => {
      await gate.promise;
      return answer(q, req);
    });
    fireEvent.click(await inView(quark).findByRole("button", { name: /^Copy as my food/ }));
    await screen.findByRole("dialog", { name: "New food" });
    fireEvent.change(formField("Name"), { target: { value: "Rahka, plain" } });
    fireEvent.click(within(ownForm()).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(view("Rahka, plain")).not.toBeNull());
    await waitFor(() => expect(searchFoodsSplit).toHaveBeenCalledTimes(2));
    expect(opener.isConnected).toBe(true);
    expect(ownRow.isConnected).toBe(true);
    back({ ...quark, name: "Rahka, plain" });
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(opener).toHaveFocus());
    await act(async () => gate.resolve());
    await waitFor(() => expect(rowNames("My foods", "results-own")).toEqual(["Rahka pancake", "Rahka, plain"]));
  });
});

describe("Every path that closes the view closes its children with it", () => {
  /** Presses Delete in `root`, then confirms. */
  async function deleteAndConfirm(root: HTMLElement, name: string, label: string): Promise<void> {
    fireEvent.click(within(root).getByRole("button", { name: label }));
    const confirm = await screen.findByRole("dialog", { name: `Delete ${name}?` });
    await confirmArmed();
    fireEvent.click(within(confirm).getByRole("button", { name: "Delete" }));
  }

  it("Delete food in the view: the confirmation and the view close, focus on the next row, then on New food", async () => {
    renderRecipes();
    await open(OWN, pancake);
    await deleteAndConfirm(view(pancake.name)!, pancake.name, "Delete food");
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(rowIn(OWN, rye)).toHaveFocus());
    await open(OWN, rye);
    await deleteAndConfirm(view(rye.name)!, rye.name, "Delete food");
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(document.querySelector("[data-recipes-action]")).toHaveFocus());
    expect(await screen.findByText("Foods you add appear here.")).toBeInTheDocument();
  });

  it("Delete in the view's edit sheet: the edit sheet, the confirmation and the view close, focus on the next row", async () => {
    renderRecipes();
    await open(OWN, pancake);
    fireEvent.click(await inView(pancake).findByRole("button", { name: "Edit food" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit food" });
    await deleteAndConfirm(sheet, pancake.name, "Delete");
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(rowIn(OWN, rye)).toHaveFocus());
  });

  it("a food gone while its edit sheet is open: the sheet and the view close, a toast says so, focus on the field", async () => {
    renderRecipes();
    await open(OWN, pancake);
    fireEvent.click(await inView(pancake).findByRole("button", { name: "Edit food" }));
    const sheet = await screen.findByRole("dialog", { name: "Edit food" });
    foodStore.delete(pancake.id);
    fireEvent.click(within(sheet).getByRole("button", { name: "Save food" }));
    await waitFor(() => expect(openDialogs()).toEqual([]));
    await waitFor(() => expect(toasts().map((t) => t.textContent)).toContain("This food is no longer available."));
    expect(searchField()).toHaveFocus();
    expect(rowIn(OWN, pancake)).toBeNull();
  });

  it("a food found gone as the view opens: the view closes, its row goes and a toast says so", async () => {
    renderRecipes();
    await waitFor(() => expect(rowIn(OWN, pancake)).not.toBeNull());
    await listsInPlace();
    foodStore.delete(pancake.id);
    fireEvent.click(rowIn(OWN, pancake)!);
    await waitFor(() => expect(toasts().map((t) => t.textContent)).toContain("This food is no longer available."));
    await waitFor(() => expect(openDialogs()).toEqual([]));
    expect(rowNames("My foods", OWN)).toEqual(["Rye bread"]);
    expect(getFood).toHaveBeenCalledWith(pancake.id, expect.anything());
  });
});

describe("A food from a search", () => {
  it("opens the view from Other matches, and Back returns focus to that row", async () => {
    jest.mocked(searchFoodsSplit).mockResolvedValue({ own: [], foods: [{ ...quark }], near: [] });
    renderRecipes();
    typeSearch("rahka");
    await waitFor(() => expect(rowIn("results", quark)).not.toBeNull());
    const row = rowIn("results", quark)!;
    fireEvent.click(row);
    await waitFor(() => expect(view(quark.name)).not.toBeNull());
    back(quark);
    await waitFor(() => expect(row).toHaveFocus());
  });
});
