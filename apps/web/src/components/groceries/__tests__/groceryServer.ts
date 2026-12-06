import {
  addGroceryItem,
  changeGroceryLine,
  clearGroceryList,
  getGroceryList,
  setGroceryBatches,
  setGroceryRemovals,
  setGroceryTicks,
} from "@/lib/api/groceries";
import type { GroceryBatchRow, GroceryItemRow, GroceryList, GroceryMarkRow } from "@hovimestari/types";
import { refusal } from "./groceriesTabHarness";
import { build, LIST_ID, WEEK_RECIPES } from "./groceryFixtures";

// ---------------------------------------------------------------------------
// A faked server for the suites that change the list: what it holds, and
// each write answering the list `buildGroceryList` builds from it, as the
// real one does. The suite mocks `@/lib/api/groceries` with every function
// this file wires; `serve` points the mocks here.
//
// It refuses as the real one does: every write to a list cleared or
// replaced (`listId`) with 409 `grocery_list_changed`, an item's name taken
// away, an item or a line not on the list, an item id taken by another
// item, and a leave off with an aisle. Clear of a list already gone changes
// nothing. A tick on an item not on the list is skipped, an untick or the
// Undo of a removal touches only a line ticked or removed, a removal of a
// line left off is skipped, a name equal to the plan's is stored as none,
// and an add sent again under its id is a replay.
//
// It leaves out: a tick or a removal kept as it is on a line already ticked
// or removed (the real server keeps the one it has unless it lapsed), the
// limits of 100 items and 500 marks, a batch count for a recipe not on the
// list, and a count equal to the plan's own, which the real server stores
// as no count.
// ---------------------------------------------------------------------------

export interface ServerState {
  /** The list there is, when not cleared: another device replacing it changes this. */
  listId: string;
  cleared: boolean;
  store: GroceryList["store"];
  marks: GroceryMarkRow[];
  items: GroceryItemRow[];
  choices: { key: string; choice: GroceryList["aisles"][number]["aisle"] | "off" }[];
  batches: GroceryBatchRow[];
}

export let server: ServerState;

/** The list the server answers now. */
export const answer = (): GroceryList =>
  server.cleared
    ? build({ days: null, store: server.store })
    : build({
        id: server.listId,
        recipes: WEEK_RECIPES,
        store: server.store,
        marks: server.marks,
        items: server.items,
        choices: server.choices,
        batches: server.batches,
      });

/** The list's lines as the plan names them, without the person's own names. */
function planLines(): GroceryList["leftOff"] {
  const plain = build({
    id: server.listId,
    recipes: WEEK_RECIPES,
    marks: server.marks.map((m) => ({ ...m, ownName: null })),
    items: server.items,
    choices: server.choices,
    batches: server.batches,
  });
  return [...plain.aisles.flatMap((a) => a.lines), ...plain.leftOff];
}

/** Refuses a write to a list that is not the one there is, as the real server's lock does. */
function lockList(id: string): void {
  if (server.cleared || id !== server.listId) throw refusal(409, "grocery_list_changed");
}

function mark(key: string): GroceryMarkRow {
  let found = server.marks.find((m) => m.key === key);
  if (!found) {
    found = { key, state: null, seen: null, ownName: null, ownAmount: null };
    server.marks.push(found);
  }
  return found;
}

/** Drops the marks that hold nothing any more. */
function dropEmptyMarks(): void {
  server.marks = server.marks.filter((m) => m.state !== null || m.ownName !== null || m.ownAmount !== null);
}

const hasItem = (key: string): boolean => server.items.some((i) => `h:${i.id}` === key);
const leftOff = (key: string): boolean => server.choices.some((c) => c.key === key && c.choice === "off");

function choose(key: string, choice: ServerState["choices"][number]["choice"] | null): void {
  server.choices = server.choices.filter((c) => c.key !== key);
  if (choice) server.choices.push({ key, choice });
}

/** Clears `state` from the marks of `keys` that hold it. */
function unmark(keys: string[], state: "ticked" | "removed"): void {
  for (const m of server.marks) {
    if (!keys.includes(m.key) || m.state !== state) continue;
    m.state = null;
    m.seen = null;
  }
  dropEmptyMarks();
}

/** Starts the server on `start` and points every mocked write at it. */
export function serve(start: Partial<ServerState> = {}): void {
  server = {
    listId: LIST_ID,
    cleared: false,
    store: "s_kaupat",
    marks: [],
    items: [],
    choices: [],
    batches: [],
    ...start,
  };
  jest.mocked(getGroceryList).mockImplementation(async () => answer());
  jest.mocked(setGroceryTicks).mockImplementation(async (id, body) => {
    lockList(id);
    const keys = body.lines.map((l) => l.key).filter((k) => !k.startsWith("h:") || hasItem(k));
    if (!body.ticked) return unmark(keys, "ticked");
    for (const line of body.lines) {
      if (!keys.includes(line.key)) continue;
      const m = mark(line.key);
      m.state = "ticked";
      m.seen = line.seen ?? null;
    }
  });
  jest.mocked(setGroceryRemovals).mockImplementation(async (id, body) => {
    lockList(id);
    const keys = body.lines.map((l) => l.key);
    if (!body.removed) {
      unmark(keys, "removed");
      return answer();
    }
    for (const line of body.lines) {
      if (line.key.startsWith("h:")) {
        server.items = server.items.filter((i) => `h:${i.id}` !== line.key);
        server.marks = server.marks.filter((m) => m.key !== line.key);
        continue;
      }
      if (leftOff(line.key)) continue;
      const m = mark(line.key);
      m.state = "removed";
      m.seen = line.seen ?? null;
    }
    return answer();
  });
  jest.mocked(addGroceryItem).mockImplementation(async (id, body) => {
    lockList(id);
    const held = server.items.find((i) => i.id === body.id);
    if (held) {
      const same = held.name === body.name && held.amount === (body.amount ?? null) && held.aisle === body.aisle;
      if (!same) throw refusal(409, "grocery_item_id_taken");
      return answer();
    }
    server.items.push({ id: body.id, name: body.name, amount: body.amount ?? null, aisle: body.aisle });
    return answer();
  });
  jest.mocked(changeGroceryLine).mockImplementation(async (id, body) => {
    lockList(id);
    if (body.leftOff === true && body.aisle !== undefined) throw refusal(400, "invalid_request");
    if (body.key.startsWith("h:")) {
      if (body.name === null) throw refusal(400, "grocery_name_required");
      const item = server.items.find((i) => `h:${i.id}` === body.key);
      if (!item) throw refusal(404, "grocery_line_not_found");
      if (body.name !== undefined) item.name = body.name;
      if (body.amount !== undefined) item.amount = body.amount;
      if (body.aisle !== undefined) item.aisle = body.aisle;
      return answer();
    }
    const line = planLines().find((l) => l.key === body.key);
    if (!line) throw refusal(404, "grocery_line_not_found");
    if (body.name !== undefined || body.amount !== undefined) {
      const m = mark(body.key);
      if (body.name !== undefined) m.ownName = body.name === line.name ? null : body.name;
      if (body.amount !== undefined) m.ownAmount = body.amount;
      dropEmptyMarks();
    }
    if (body.leftOff === true) choose(body.key, "off");
    else if (body.aisle !== undefined) choose(body.key, body.aisle);
    else if (body.leftOff === false && leftOff(body.key)) choose(body.key, null);
    return answer();
  });
  jest.mocked(setGroceryBatches).mockImplementation(async (id, body) => {
    lockList(id);
    server.batches = server.batches.filter((b) => b.recipeId !== body.recipeId);
    server.batches.push({
      recipeId: body.recipeId,
      batches: body.batches,
      seenPlanned: body.seen.planned,
      seenFrom: body.seen.from,
      seenTo: body.seen.to,
    });
    return answer();
  });
  jest.mocked(clearGroceryList).mockImplementation(async (id) => {
    // A list already gone, or another one there now: nothing changes, and the answer is the same.
    if (server.cleared || id !== server.listId) return;
    server.cleared = true;
  });
}
