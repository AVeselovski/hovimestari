import { joinNames } from "../copyList";

describe("joinNames", () => {
  it("joins as British English does, with no comma before the last and", () => {
    expect(joinNames(["Recipes", "Saved meals", "Favourite foods"])).toBe("Recipes, Saved meals and Favourite foods");
    expect(joinNames(["Recipes", "Calori"])).toBe("Recipes and Calori");
    expect(joinNames(["Calori"])).toBe("Calori");
    expect(joinNames([])).toBe("");
  });
});
