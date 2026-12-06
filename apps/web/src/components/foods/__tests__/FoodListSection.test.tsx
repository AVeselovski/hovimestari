import { TEST_USER } from "@/__tests__/helpers/auth";
import { createTestQueryClient, queryWrapper, registerTestQueryClient } from "@/__tests__/helpers/queryClient";
import { queryKeys } from "@/lib/queryKeys";
import { render, screen, within } from "@testing-library/react";
import type { ReactElement } from "react";
import { FoodListSection, type FoodListSectionProps } from "../FoodListSection";
import { fineliFood, ownFood } from "./support";

// One titled list of food rows: its rows, its empty line, the held line's
// room while the host has no rows yet, and what the host adds to each row.

const rye = ownFood("Rye bread");
const quark = fineliFood("Rahka, maustamaton");

function show(props: Partial<FoodListSectionProps>): ReactElement | void {
  const client = registerTestQueryClient(createTestQueryClient());
  client.setQueryData(queryKeys.me(), { ...TEST_USER, foodNameLanguage: "fi" });
  render(
    <FoodListSection title="My foods" list="mine" foods={[]} empty="Nothing here." onOpen={jest.fn()} {...props} />,
    {
      wrapper: queryWrapper(client),
    },
  );
}

const region = (): HTMLElement => screen.getByRole("region", { name: "My foods" });

describe("FoodListSection", () => {
  it("lists the rows under its heading, in a list named for focus", () => {
    show({ foods: [rye, quark] });
    const list = region().querySelector('ul[data-list="mine"]')!;
    expect([...list.querySelectorAll("[data-food-row]")].map((b) => b.getAttribute("data-food-row"))).toEqual([
      rye.id,
      quark.id,
    ]);
    expect(list).not.toHaveAttribute("aria-busy");
  });

  it("says its empty line when it has no row", () => {
    show({ foods: [] });
    expect(within(region()).getByText("Nothing here.")).toBeInTheDocument();
    expect(region().querySelector("ul")).toBeNull();
  });

  it("holds the host's line and no row while it has none to show yet", () => {
    show({ foods: undefined, pending: <span>Cannot be read.</span> });
    expect(within(region()).getByText("Cannot be read.")).toBeInTheDocument();
    expect(region().querySelector("[data-food-row]")).toBeNull();
    expect(within(region()).queryByText("Nothing here.")).toBeNull();
  });

  it("marks the rows busy while the next answer loads", () => {
    show({ foods: [rye], busy: true });
    expect(region().querySelector('ul[data-list="mine"]')).toHaveAttribute("aria-busy", "true");
  });

  it("gives each row what the host adds to it", () => {
    show({ foods: [rye, quark], rowExtras: (food) => ({ trailing: <span data-extra={food.id} /> }) });
    const rows = region().querySelectorAll("li");
    expect(rows[0]!.querySelector(`[data-extra="${rye.id}"]`)).not.toBeNull();
    expect(rows[1]!.querySelector(`[data-extra="${quark.id}"]`)).not.toBeNull();
  });
});
