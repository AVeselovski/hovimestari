import {
  GroceryAisleSchema,
  GroceryAmountTextSchema,
  GroceryBatchesBodySchema,
  GroceryKeySchema,
  groceryLinesSchema,
  GroceryNameSchema,
  GrocerySeenSchema,
  MAX_GROCERY_BATCHES,
  MAX_GROCERY_LINES,
  type GroceryList,
} from "@hovimestari/types";
import { z } from "zod";
import {
  recordedAddGroceryItem,
  recordedChangeGroceryLine,
  recordedClearGroceryList,
  recordedRemoveGroceryLines,
  recordedSetGroceryBatches,
  recordedSetGroceryDays,
  recordedSetGroceryTicks,
  replayGroceryList,
} from "../../../services/writes/recorded/groceries.js";
import { dateIn, DayDate, writeInput } from "../../inputs.js";
import type { ToolContext } from "../../result.js";
import { groceryListAsRead } from "../groceries.js";
import { defineWriteTool, type WriteToolData } from "./run.js";

// The grocery list write tools (grocery list design, slice G2), each through
// one recorded service in services/writes/recorded/groceries.ts, which calls
// the service its REST route calls. Field names are the REST body's. The app
// makes the list's id and every item's id. Each answers, under `groceries`,
// the list as get_grocery_list reads it. Putting a removed line back is the
// screen's Undo, so no tool does it.

const LIST_CHANGED = "If the app answers that the list changed, read the list again before anything else.";
const ListId = z.uuid().describe(`The list's id as get_grocery_list gave it. ${LIST_CHANGED}`);
const SEEN = "Copy it from get_grocery_list. Never build or change it.";
const LineKey = GroceryKeySchema.describe("The line's key, from get_grocery_list.");
const Lines = <S extends z.ZodType>(seen: S) =>
  groceryLinesSchema(z.object({ key: LineKey, seen })).describe(`1 to ${MAX_GROCERY_LINES} lines, each key once.`);

/** A write's answer: its outcome and, under `groceries`, the list as get_grocery_list reads it. */
const asRead = ({ outcome, value }: { outcome: WriteToolData["outcome"]; value: GroceryList }): WriteToolData => ({
  outcome,
  data: { groceries: groceryListAsRead(value) },
});

/** A retry answers the list as it reads now. */
const replay = async (service: ToolContext["service"], recorded: Parameters<typeof replayGroceryList>[1]) => ({
  groceries: groceryListAsRead((await replayGroceryList(service, recorded)).list),
});

export const setGroceryDaysTool = defineWriteTool({
  name: "set_grocery_days",
  description:
    "Set the days of the person's grocery list, 1 to 14 days. With no list, starts one on those days. " +
    "When the new days share a day with the list's days, the list moves to them and keeps its ticks, batch counts, items and changes. " +
    "When they share none, a new list starts in its place, and the old list's ticks, batch counts, items and changes go. " +
    "Answers groceries, the list as get_grocery_list reads it, with the days now in force.",
  inputSchema: writeInput({
    listId: ListId.nullable().describe(
      `The list's id as get_grocery_list gave it, or null when it gave no list. ${LIST_CHANGED}`,
    ),
    from: DayDate.describe("The list's first day, YYYY-MM-DD, or today."),
    to: DayDate.describe("The list's last day, YYYY-MM-DD, or today, on or after from, at most 13 days after it."),
  }),
  destructive: true,
  async run({ listId, from, to }, { service, via }) {
    return asRead(
      await recordedSetGroceryDays(service, via, {
        listId,
        from: dateIn(from, service.today),
        to: dateIn(to, service.today),
      }),
    );
  },
  replay,
});

const { seen: BatchSeen } = GroceryBatchesBodySchema.shape;

export const setGroceryBatchesTool = defineWriteTool({
  name: "set_grocery_batches",
  description:
    "Set how many whole batches of a planned recipe the list buys for, 0 to 100, such as 0 for a pot already in the freezer or 3 for guests. " +
    "The count holds until the plan needs more servings of that recipe than it held when the count was set. " +
    "The plan's own count makes the recipe follow the plan again. Answers groceries, the list as get_grocery_list reads it.",
  inputSchema: writeInput({
    listId: ListId,
    recipeId: z.uuid().describe("The recipe's id, from the list's recipes in get_grocery_list."),
    batches: z.number().int().min(0).max(MAX_GROCERY_BATCHES).describe(`Whole batches, 0 to ${MAX_GROCERY_BATCHES}.`),
    seen: BatchSeen.describe(`The recipe's seen. ${SEEN}`),
  }),
  destructive: false,
  async run(args, { service, via }) {
    return asRead(await recordedSetGroceryBatches(service, via, args));
  },
  replay,
});

export const tickGroceryLinesTool = defineWriteTool({
  name: "tick_grocery_lines",
  description:
    "Ticks or unticks lines by their key. To tick, send each line's seen exactly as get_grocery_list gave it. " +
    "A tick then holds until the plan needs more of that line. Ticking a line the list shows ticked changes nothing. A tick on a line the person removed brings it back ticked. Answers groceries, the list as get_grocery_list reads it.",
  inputSchema: writeInput({
    listId: ListId,
    ticked: z.boolean().describe("true ticks the lines, false unticks them."),
    lines: Lines(
      GrocerySeenSchema.optional().describe(`The line's seen, needed to tick and left out to untick. ${SEEN}`),
    ),
  }),
  destructive: true,
  async run(args, { service, via }) {
    return asRead(await recordedSetGroceryTicks(service, via, args));
  },
  replay,
});

export const addGroceryItemTool = defineWriteTool({
  name: "add_grocery_item",
  description:
    "Add an item of the person's own to the list, such as dish soap, with optional amount words and the aisle it goes in. It counts toward no figure. Answers groceries, the list as get_grocery_list reads it.",
  inputSchema: writeInput({
    listId: ListId,
    name: GroceryNameSchema.describe("The item's name, up to 80 characters."),
    amount: GroceryAmountTextSchema.nullable()
      .default(null)
      .describe("Optional amount words, such as 2 rolls, up to 40 characters."),
    aisle: GroceryAisleSchema.describe("The aisle it goes in."),
  }),
  destructive: false,
  async run(args, { service, via }) {
    return asRead(await recordedAddGroceryItem(service, via, args));
  },
  replay,
});

export const changeGroceryLineTool = defineWriteTool({
  name: "change_grocery_line",
  description:
    "Change one line: its name or amount words on this list, its aisle, kept for later lists, or whether its food or name is left off the person's lists. " +
    "Give at least one of name, amount, aisle and leftOff. On an item the person added, name, amount and aisle change the item. Answers groceries, the list as get_grocery_list reads it.",
  inputSchema: writeInput({
    listId: ListId,
    key: LineKey,
    name: GroceryNameSchema.nullable()
      .optional()
      .describe("A name of the person's own for the line on this list. null puts back the plan's name."),
    amount: GroceryAmountTextSchema.nullable()
      .optional()
      .describe(
        "Amount words of the person's own on this list, up to 40 characters. null puts back the plan's amount.",
      ),
    aisle: GroceryAisleSchema.optional().describe("The aisle for this food or name, on this list and later ones."),
    leftOff: z
      .boolean()
      .optional()
      .describe(
        "true leaves this food or name off every later list until it is put back; false puts it back. Not with aisle, and not on an item.",
      ),
  }),
  destructive: true,
  async run(args, { service, via }) {
    return asRead(await recordedChangeGroceryLine(service, via, args));
  },
  replay,
});

export const removeGroceryLinesTool = defineWriteTool({
  name: "remove_grocery_lines",
  description:
    "Take lines off the list, such as what the person already has. A line of the plan comes back when the plan needs more of it. " +
    "An item the person added is deleted. A line left off the person's lists is not among the list's lines, so there is nothing to remove, and it is skipped. Answers groceries, the list as get_grocery_list reads it.",
  inputSchema: writeInput({
    listId: ListId,
    lines: Lines(GrocerySeenSchema.describe(`The line's seen. ${SEEN}`)),
  }),
  destructive: true,
  async run(args, { service, via }) {
    return asRead(await recordedRemoveGroceryLines(service, via, args));
  },
  replay,
});

export const clearGroceryListTool = defineWriteTool({
  name: "clear_grocery_list",
  description:
    "Deletes the list with its ticks, changes and the items the person added, which cannot be undone. Aisle moves and lines left off stay. " +
    "A listId that is not the list now changes nothing, and is not refused: the answer then shows the list there is now, or none. " +
    "Answers groceries, the list as it is after, with list null when there is none.",
  inputSchema: writeInput({
    listId: z.uuid().describe("The id of the list to delete, as get_grocery_list gave it."),
  }),
  destructive: true,
  async run({ listId }, { service, via }) {
    return asRead(await recordedClearGroceryList(service, via, listId));
  },
  replay,
});
