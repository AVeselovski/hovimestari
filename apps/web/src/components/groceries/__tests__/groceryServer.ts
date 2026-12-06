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
import { build, week } from "./groceryFixtures";

// ---------------------------------------------------------------------------
// A faked server for the suites that change the list: what it holds, and
// each write answering the list `buildGroceryList` builds from it, as the
// real one does. The suite mocks `@/lib/api/groceries` with every function
// this file wires; `serve` points the mocks here.
// ---------------------------------------------------------------------------

export interface ServerState {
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
    : week({
        store: server.store,
        marks: server.marks,
        items: server.items,
        choices: server.choices,
        batches: server.batches,
      });

function mark(key: string): GroceryMarkRow {
  let found = server.marks.find((m) => m.key === key);
  if (!found) {
    found = { key, state: null, seen: null, ownName: null, ownAmount: null };
    server.marks.push(found);
  }
  return found;
}

function choose(key: string, choice: ServerState["choices"][number]["choice"] | null): void {
  server.choices = server.choices.filter((c) => c.key !== key);
  if (choice) server.choices.push({ key, choice });
}

/** Starts the server on `start` and points every mocked write at it. */
export function serve(start: Partial<ServerState> = {}): void {
  server = { cleared: false, store: "s_kaupat", marks: [], items: [], choices: [], batches: [], ...start };
  jest.mocked(getGroceryList).mockImplementation(async () => answer());
  jest.mocked(setGroceryTicks).mockImplementation(async (_id, body) => {
    for (const line of body.lines) {
      const m = mark(line.key);
      m.state = body.ticked ? "ticked" : null;
      m.seen = line.seen ?? null;
    }
  });
  jest.mocked(setGroceryRemovals).mockImplementation(async (_id, body) => {
    for (const line of body.lines) {
      if (line.key.startsWith("h:")) {
        server.items = server.items.filter((i) => `h:${i.id}` !== line.key);
        server.marks = server.marks.filter((m) => m.key !== line.key);
        continue;
      }
      const m = mark(line.key);
      m.state = body.removed ? "removed" : null;
      if (body.removed) m.seen = line.seen ?? null;
    }
    return answer();
  });
  jest.mocked(addGroceryItem).mockImplementation(async (_id, body) => {
    server.items.push({ id: body.id, name: body.name, amount: body.amount ?? null, aisle: body.aisle });
    return answer();
  });
  jest.mocked(changeGroceryLine).mockImplementation(async (_id, body) => {
    const m = mark(body.key);
    if (body.name !== undefined) m.ownName = body.name;
    if (body.amount !== undefined) m.ownAmount = body.amount;
    if (body.leftOff === true) choose(body.key, "off");
    else if (body.aisle !== undefined) choose(body.key, body.aisle);
    else if (body.leftOff === false) choose(body.key, null);
    return answer();
  });
  jest.mocked(setGroceryBatches).mockImplementation(async (_id, body) => {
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
  jest.mocked(clearGroceryList).mockImplementation(async () => {
    server.cleared = true;
  });
}
