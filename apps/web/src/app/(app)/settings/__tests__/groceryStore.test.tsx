import { setTestLocale } from "@/__tests__/helpers/locale";
import { deferred } from "@/__tests__/helpers/queryClient";
import type { AuthContextValue } from "@/contexts/AuthContext";
import { updateSettings } from "@/lib/api/settings";
import { getMe } from "@/lib/api/users";
import type { Me } from "@hovimestari/types";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { fakeAuth, TEST_USER } from "../../../../__tests__/helpers/auth";
import { clockFrom } from "../../../../__tests__/helpers/clock";
import { refusal, renderTab } from "../../../../components/groceries/__tests__/groceriesTabHarness";
import { NOW } from "../../../../components/groceries/__tests__/groceryFixtures";
import { serve, server } from "../../../../components/groceries/__tests__/groceryServer";
import { GroceriesSection } from "../_components/GroceriesSection";

// Settings, Groceries: the store the list links to, beside the Groceries tab
// in one tree, so a choice is seen reaching the list's rows.

jest.mock("@/lib/api/groceries", () => ({
  getGroceryList: jest.fn(),
  setGroceryDays: jest.fn(),
  setGroceryTicks: jest.fn(),
  changeGroceryLine: jest.fn(),
  setGroceryRemovals: jest.fn(),
  addGroceryItem: jest.fn(),
  setGroceryBatches: jest.fn(),
  clearGroceryList: jest.fn(),
}));
jest.mock("@/lib/api/settings", () => ({ updateSettings: jest.fn() }));
jest.mock("@/lib/api/users", () => ({ getMe: jest.fn() }));
let mockAuth: AuthContextValue = fakeAuth("authenticated");
jest.mock("@/contexts/AuthContext", () => ({ useAuth: () => mockAuth, useOptionalAuth: () => mockAuth }));

let me: Me;
beforeEach(() => {
  clockFrom(NOW);
  setTestLocale("en-GB");
  localStorage.clear();
  mockAuth = fakeAuth("authenticated");
  me = { ...TEST_USER, groceryStore: "s_kaupat" };
  jest
    .mocked(getMe)
    .mockReset()
    .mockImplementation(async () => me);
  jest
    .mocked(updateSettings)
    .mockReset()
    .mockImplementation(async (body) => {
      me = { ...me, ...body } as Me;
      server.store = me.groceryStore;
      return me;
    });
  serve();
});
afterEach(() => {
  jest.restoreAllMocks();
  localStorage.clear();
});

const select = () => screen.getByLabelText("Store links") as HTMLSelectElement;
const storeLinks = () => screen.queryAllByRole("link", { name: /^Search S-kaupat for / });

describe("Settings, Groceries", () => {
  it("offers S-kaupat and no store as the platform's own select, on the person's choice", async () => {
    renderTab(<GroceriesSection />);
    expect(screen.getByRole("region", { name: "Groceries" })).toBeInTheDocument();
    expect(select().tagName).toBe("SELECT");
    expect([...select().options].map((o) => o.textContent)).toEqual(["S-kaupat", "No store links"]);
    expect(select()).toHaveValue("s_kaupat");
    expect(select()).toHaveAccessibleDescription("Each line on the list opens the store's own search for it.");
  });

  it("choosing no store saves it and reads the list again, so the rows lose their links", async () => {
    renderTab(<GroceriesSection />);
    await screen.findByRole("heading", { name: "Pantry" });
    expect(storeLinks().length).toBeGreaterThan(0);
    fireEvent.change(select(), { target: { value: "none" } });
    expect(select()).toHaveValue("none");
    expect(updateSettings).toHaveBeenCalledWith({ groceryStore: "none" });
    await waitFor(() => expect(storeLinks()).toEqual([]));
    expect(screen.queryAllByRole("link")).toEqual([]);
  });

  it("shows the choice at once, and puts it back with the reason when the save fails", async () => {
    const held = deferred<Me>();
    jest.mocked(updateSettings).mockReturnValueOnce(held.promise);
    renderTab(<GroceriesSection />);
    await screen.findByRole("heading", { name: "Pantry" });
    fireEvent.change(select(), { target: { value: "none" } });
    expect(select()).toHaveValue("none");
    await act(async () => held.reject(refusal(500, "internal_error")));
    await waitFor(() => expect(select()).toHaveValue("s_kaupat"));
    expect(select()).not.toHaveAccessibleDescription("Each line on the list opens the store's own search for it.");
    expect(screen.getByRole("alert")).toBe(document.getElementById("settings-grocery-store-line"));
    expect(storeLinks().length).toBeGreaterThan(0);
  });

  it("keeps the hint's room, unseen, in the line's one cell while the failure shows, so nothing under it moves", async () => {
    jest.mocked(updateSettings).mockRejectedValueOnce(refusal(500, "internal_error"));
    renderTab(<GroceriesSection />);
    fireEvent.change(select(), { target: { value: "none" } });
    await waitFor(() => expect(screen.getByRole("alert")).toBeInTheDocument());
    const line = document.getElementById("settings-grocery-store-line")!;
    const cells = [...line.children] as HTMLElement[];
    expect(line.className.split(" ")).toContain("grid");
    expect(cells.map((c) => c.className.split(" ").includes("[grid-area:1/1]"))).toEqual([true, true]);
    expect(cells[0]).toHaveTextContent("Something went wrong. Try again.");
    expect(cells[1]).toHaveTextContent("Each line on the list opens the store's own search for it.");
    expect(cells[1]).toHaveAttribute("aria-hidden", "true");
    expect(cells[1].className.split(" ")).toContain("invisible");
    expect(select()).toHaveAccessibleDescription("Something went wrong. Try again.");
  });
});
