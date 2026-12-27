import { logCookTool, saveCookAsRecipeTool, updateCookTool } from "./cooks.js";
import { setDaysUntrackedTool } from "./days.js";
import {
  copyEntriesTool,
  logEstimateTool,
  logFoodTool,
  logRecipeTool,
  logSavedMealTool,
  planEntriesTool,
  removeEntriesTool,
  restoreEntryTool,
  setEntriesStatusTool,
  updateEntryTool,
} from "./entries.js";
import { addPortionTool, createOwnFoodTool, setFavouriteTool, updateOwnFoodTool, updatePortionTool } from "./foods.js";
import {
  addGroceryItemTool,
  changeGroceryLineTool,
  clearGroceryListTool,
  removeGroceryLinesTool,
  setGroceryBatchesTool,
  setGroceryDaysTool,
  tickGroceryLinesTool,
} from "./groceries.js";
import { setListLeftOutTool } from "./listLeftOut.js";
import {
  createSavedMealTool,
  setSavedMealArchivedTool,
  setSavedMealFavouriteTool,
  updateSavedMealTool,
} from "./meals.js";
import { createRecipeTool, setRecipeArchivedTool, setRecipeFavouriteTool, updateRecipeTool } from "./recipes.js";
import type { WriteTool } from "./run.js";
import { removeTargetsTool, setTargetsTool } from "./targets.js";

// The write tools, listed only to a key that can write while writing is
// switched on (server.ts). One file per area under tools/writes/, each tool
// defined with defineWriteTool and added here, never to READ_TOOLS.

/* eslint-disable @typescript-eslint/no-explicit-any -- each tool keeps its own args type; the set is heterogeneous. */
type AnyWriteTool = WriteTool<any>;
/* eslint-enable @typescript-eslint/no-explicit-any */

export const WRITE_TOOLS: readonly AnyWriteTool[] = [
  logFoodTool,
  logSavedMealTool,
  logEstimateTool,
  logRecipeTool,
  updateEntryTool,
  setEntriesStatusTool,
  copyEntriesTool,
  planEntriesTool,
  removeEntriesTool,
  restoreEntryTool,
  createOwnFoodTool,
  updateOwnFoodTool,
  addPortionTool,
  updatePortionTool,
  setFavouriteTool,
  createSavedMealTool,
  updateSavedMealTool,
  setSavedMealArchivedTool,
  setSavedMealFavouriteTool,
  createRecipeTool,
  updateRecipeTool,
  setRecipeArchivedTool,
  setRecipeFavouriteTool,
  logCookTool,
  updateCookTool,
  saveCookAsRecipeTool,
  setTargetsTool,
  removeTargetsTool,
  setListLeftOutTool,
  setDaysUntrackedTool,
  setGroceryDaysTool,
  setGroceryBatchesTool,
  tickGroceryLinesTool,
  addGroceryItemTool,
  changeGroceryLineTool,
  removeGroceryLinesTool,
  clearGroceryListTool,
];
