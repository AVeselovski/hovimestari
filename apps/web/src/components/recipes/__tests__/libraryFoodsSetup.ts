import { fakeAuth } from "@/__tests__/helpers/auth";
import { useAuth } from "@/contexts/AuthContext";
import type { FoodDetail } from "@hovimestari/types";
import { fireEvent, screen, within } from "@testing-library/react";
import { FakeRecipes, serveRecipes } from "./recipeServer";
import { serveMeals } from "./recipesHarness";

// ---------------------------------------------------------------------------
// What the Library's Foods suites share: the page set up on its Foods
// segment, and the questions they ask of it. A suite mocks the API modules
// itself, because `jest.mock` applies to the file that calls it, and calls
// `setUpFoodsPage()` in a `beforeEach` after `serveFoods`.
// ---------------------------------------------------------------------------

/** Puts up the page's other lists, empty, and signs the user in. */
export function setUpFoodsPage(): void {
  serveRecipes(new FakeRecipes());
  serveMeals([]);
  jest.mocked(useAuth).mockReturnValue(fakeAuth("authenticated"));
}

/** The Foods segment's tab panel. */
export const panel = (): HTMLElement => screen.getByRole("tabpanel");

/** The headings of the sections the segment shows, in order. */
export const headings = (): string[] => [...panel().querySelectorAll("section > h2")].map((h) => h.textContent ?? "");

/** The row of `food` in the list named `list`, or null. */
export const rowIn = (list: string, food: Pick<FoodDetail, "id">): HTMLElement | null =>
  document.querySelector<HTMLElement>(`[data-list="${list}"] [data-food-row="${food.id}"]`);

export const searchField = (): HTMLInputElement => screen.getByLabelText("Search foods") as HTMLInputElement;
export const typeSearch = (value: string): boolean => fireEvent.change(searchField(), { target: { value } });

/** The food view: the open dialog named for the food. */
export const view = (name: string): HTMLElement | null =>
  [...document.querySelectorAll<HTMLElement>('[role="dialog"][data-open]')].find(
    (d) => d.getAttribute("aria-label") === name,
  ) ?? null;

/** Every sheet and dialog open on the page, toasts aside. */
export const openDialogs = (): HTMLElement[] => [
  ...document.querySelectorAll<HTMLElement>('[role="dialog"][data-open]:not([data-toast])'),
];

/** The own-food form open over the page or a view. */
export const ownForm = (): HTMLElement => screen.getByRole("dialog", { name: /^(New food|Edit food)$/ });
export const formField = (label: string): HTMLInputElement =>
  within(ownForm()).getByLabelText(label, { selector: "input" }) as HTMLInputElement;
export const typeInForm = (label: string, value: string): boolean =>
  fireEvent.change(formField(label), { target: { value } });

/** Fills the own-food form with a valid food called `name`. */
export function fillOwnFood(name: string): void {
  typeInForm("Name", name);
  typeInForm("Energy", "350");
  typeInForm("Protein", "8");
  typeInForm("Carbohydrates", "50");
  typeInForm("Fat", "10");
}
