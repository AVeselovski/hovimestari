import { favouritesFirst } from "../favouritesFirst";

describe("favouritesFirst", () => {
  const items = [
    { name: "a", favourite: false },
    { name: "b", favourite: true },
    { name: "c", favourite: false },
    { name: "d", favourite: true },
  ];

  it("puts the favourites first, each group in the order given", () => {
    expect(favouritesFirst(items, (i) => i.favourite).map((i) => i.name)).toEqual(["b", "d", "a", "c"]);
  });

  it("leaves the items given as they are", () => {
    favouritesFirst(items, (i) => i.favourite);
    expect(items.map((i) => i.name)).toEqual(["a", "b", "c", "d"]);
  });

  it("answers an empty list for none", () => {
    expect(favouritesFirst([], () => true)).toEqual([]);
  });
});
