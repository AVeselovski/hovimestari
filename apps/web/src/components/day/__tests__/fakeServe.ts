import { overview } from "@/components/targets/__tests__/support";
import { getDay, getDaySummaries, setDaysUntracked } from "@/lib/api/days";
import {
  addEntry,
  copyEntries,
  patchEntry,
  removeEntries,
  removeEntry,
  restoreEntry,
  setEntriesStatus,
} from "@/lib/api/entries";
import { getFavouriteFoods, getOwnFoods } from "@/lib/api/foods";
import { getSuggestions } from "@/lib/api/gap";
import { getRecents } from "@/lib/api/log";
import { getRecipes } from "@/lib/api/recipes";
import {
  createSavedMeal,
  deleteSavedMeal,
  getSavedMeals,
  saveAndLog,
  setSavedMealArchived,
  setSavedMealFavourite,
  updateSavedMeal,
} from "@/lib/api/savedMeals";
import { setListLeftOut } from "@/lib/api/settings";
import { getTargets } from "@/lib/api/targets";
import type { FakeDays } from "./fakeDays";
import { fakeSetListLeftOut } from "./fakeLibrary";

// ---------------------------------------------------------------------------
// Puts a `FakeDays` behind the API modules a suite mocks. Each route answers
// as fakeDays.ts, fakeLibrary.ts and fakeFills.ts describe. A route whose
// module the suite does not mock stays the real one.
// ---------------------------------------------------------------------------

/**
 * Puts the fake behind the mocked API functions. Each call's arguments stay on the mocks. A suite whose
 * recipes come from a recipe server of its own (recipeServer.ts) passes `recipes: false`, so `GET /recipes`
 * stays that server's.
 */
export function serve(server: FakeDays, { recipes = true }: { recipes?: boolean } = {}): void {
  jest.mocked(getDay).mockImplementation(async (date) => server.day(date));
  jest.mocked(getDaySummaries).mockImplementation(async (from, to) => server.range(from, to));
  // Mocked by the suites that press the untracked row.
  if (jest.isMockFunction(setDaysUntracked)) {
    jest.mocked(setDaysUntracked).mockImplementation(async (dates, untracked) => server.setUntracked(dates, untracked));
  }
  jest.mocked(setEntriesStatus).mockImplementation(async (ids, status) => server.status(ids, status));
  jest.mocked(patchEntry).mockImplementation(async (id, patch) => server.patch(id, patch));
  jest.mocked(removeEntry).mockImplementation(async (id) => server.remove(id));
  jest.mocked(restoreEntry).mockImplementation(async (id) => server.restore(id));
  // The copy's routes, where the suite mocks them.
  if (jest.isMockFunction(copyEntries)) jest.mocked(copyEntries).mockImplementation(async (body) => server.copy(body));
  if (jest.isMockFunction(removeEntries)) {
    jest.mocked(removeEntries).mockImplementation(async (ids) => server.removeMany(ids));
  }
  // The log sheet's routes, where the suite mocks them.
  if (jest.isMockFunction(addEntry)) jest.mocked(addEntry).mockImplementation(async (body) => server.add(body));
  if (jest.isMockFunction(getRecents)) jest.mocked(getRecents).mockImplementation(async () => server.recentList());
  if (recipes && jest.isMockFunction(getRecipes)) {
    jest.mocked(getRecipes).mockImplementation(async (archived) => server.recipeList(archived));
  }
  if (jest.isMockFunction(getSavedMeals)) {
    jest.mocked(getSavedMeals).mockImplementation(async (archived) => server.mealList(archived));
    jest.mocked(createSavedMeal).mockImplementation(async (body) => server.createMeal(body).meal);
    jest.mocked(saveAndLog).mockImplementation(async (body) => server.saveAndLog(body));
    jest.mocked(updateSavedMeal).mockImplementation(async (id, body) => server.updateMeal(id, body));
    jest.mocked(setSavedMealArchived).mockImplementation(async (id, archived) => server.setMealArchived(id, archived));
    jest.mocked(deleteSavedMeal).mockImplementation(async (id) => server.deleteMeal(id));
  }
  // Mocked by the suites that press a meal's star.
  if (jest.isMockFunction(setSavedMealFavourite)) {
    jest
      .mocked(setSavedMealFavourite)
      .mockImplementation(async (id, favourite) => server.setMealFavourite(id, favourite));
  }
  if (jest.isMockFunction(getFavouriteFoods) && !jest.mocked(getFavouriteFoods).getMockImplementation()) {
    jest.mocked(getFavouriteFoods).mockResolvedValue({ foods: [] });
  }
  if (jest.isMockFunction(getSuggestions)) {
    jest.mocked(getSuggestions).mockImplementation(async (date, includeOver) => server.suggestions(date, includeOver));
  }
  if (jest.isMockFunction(getOwnFoods) && !jest.mocked(getOwnFoods).getMockImplementation()) {
    jest.mocked(getOwnFoods).mockResolvedValue({ foods: [] });
  }
  // The list's left-out choice, where the suite mocks it.
  if (jest.isMockFunction(setListLeftOut)) {
    jest.mocked(setListLeftOut).mockImplementation(async (body) => fakeSetListLeftOut(server, body));
  }
  jest.mocked(getTargets).mockImplementation(async () => overview(server.changes, server.today, server.today));
}
