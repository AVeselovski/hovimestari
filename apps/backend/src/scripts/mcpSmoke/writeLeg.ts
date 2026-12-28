import type { Client } from "@modelcontextprotocol/client";
import { randomBytes, randomUUID } from "node:crypto";
import { READ_TOOL_NAMES, same, WRITE_TOOL_NAMES, type Json } from "./checks.js";
import { groceryWrite } from "./groceryLeg.js";

// The write leg of the smoke check (design g.1): a read-and-write key made
// through POST /connections lists every tool, logs one food through
// log_food, and the same body posted to POST /entries must give the same
// entry and the same day. The record must hold one row for the tool's
// change, by its id, and none for the screen's. A retry with the same
// request key must answer `replayed` and write nothing. Then a food made
// through create_own_food must equal GET /foods/:id, log through log_food,
// and leave two record rows, the food's and the entry's. The three changes
// must read back through GET /connections/:id/changes, two a page, and as
// the connection's count in GET /connections. Last, an item added to the
// grocery list through add_grocery_item (groceryLeg.ts). Between them, a
// meal saved with a description through create_saved_meal keeps it through
// an edit that leaves it out, by update_saved_meal and on screen. Two
// foods planned on tomorrow through plan_entries must give the entries and
// the day POST /entries/plan gives, in the order sent, and one record row
// that a retry does not repeat. And today marked untracked through
// set_days_untracked must read as GET /days reads it, until PUT
// /days/untracked takes the mark off.

export interface SmokeSession {
  rest: (method: string, path: string, body?: unknown) => Promise<Json>;
  connect: (key: string) => Promise<Client>;
  /** The record rows of the smoke user, oldest first: action and entity ids. */
  recordRows: () => Promise<{ action: string; entityIds: string[] }[]>;
  callOn: (client: Client, name: string, args: Record<string, unknown>) => Promise<Json>;
}

export async function writeLeg(s: SmokeSession, foodId: string, today: string): Promise<string> {
  console.log("\n== write leg");
  const created = await s.rest("POST", "/connections", {
    name: "MCP smoke, writing",
    access: "read_write",
    expiresInDays: 7,
  });
  const client = await s.connect(created.key);
  try {
    same(
      "write key tools",
      (await client.listTools()).tools.map((t) => t.name),
      [...READ_TOOL_NAMES, ...WRITE_TOOL_NAMES],
    );

    const amount = { grams: 135 };
    const requestKey = `smoke_${randomBytes(9).toString("base64url")}`;
    const before = (await s.recordRows()).length;
    const tool = await s.callOn(client, "log_food", { requestKey, foodId, amount, date: today, status: "eaten" });
    same("log_food outcome", tool.outcome, "created");
    same("log_food day = GET /days/:date", tool.days, [await s.rest("GET", `/days/${today}`)]);

    const rest = await s.rest("POST", "/entries", {
      kind: "food",
      id: randomUUID(),
      foodId,
      amount,
      date: today,
      status: "eaten",
    });
    const fields = (e: Json) => [e.kind, e.date, e.status, e.name, e.grams, e.figures, e.isEstimate];
    same("log_food entry = POST /entries entry", fields(tool.entry), fields(rest.entry));
    same("get_day after both = POST /entries day", await s.callOn(client, "get_day", { date: today }), rest.days[0]);

    const rows = await s.recordRows();
    same("one record row for the tool, none for the screen", rows.length, before + 1);
    same("the record row", rows.at(-1), { action: "entry.added", entityIds: [tool.entry.id] });

    const again = await s.callOn(client, "log_food", { requestKey, foodId, amount, date: today, status: "eaten" });
    same("a retry replays", [again.outcome, again.entry?.id], ["replayed", tool.entry.id]);
    same("a retry records nothing", (await s.recordRows()).length, before + 1);

    // A food made through create_own_food, then logged through log_food: two
    // record rows, the food's and the entry's.
    const made = await s.callOn(client, "create_own_food", {
      requestKey: `smoke_${randomBytes(9).toString("base64url")}`,
      name: "Smoke leipä",
      per100g: { energyKcal: 250, proteinG: 9, carbsG: 45, fatG: 3 },
    });
    same("create_own_food outcome", made.outcome, "created");
    same("create_own_food food = GET /foods/:id", made.food, await s.rest("GET", `/foods/${made.food.id}`));
    const logged = await s.callOn(client, "log_food", {
      requestKey: `smoke_${randomBytes(9).toString("base64url")}`,
      foodId: made.food.id,
      amount: { grams: 80 },
      date: today,
      status: "planned",
    });
    same("log_food of the new food", [logged.outcome, logged.entry.name], ["created", "Smoke leipä"]);
    same("the two record rows", (await s.recordRows()).slice(before + 1), [
      { action: "food.created", entityIds: [made.food.id] },
      { action: "entry.added", entityIds: [logged.entry.id] },
    ]);

    // The record as Settings reads it: the three changes, newest first, two
    // a page, the count on the connection, and nothing a replay reads.
    const id = created.connection.id as string;
    const first = await s.rest("GET", `/connections/${id}/changes?limit=2`);
    const second = await s.rest("GET", `/connections/${id}/changes?limit=2&cursor=${first.nextCursor}`);
    const lines = (page: Json) =>
      page.changes.map((c: Json) => [c.action, c.summary.entry?.name ?? c.summary.name, c.connectionName]);
    same(
      "GET /connections/:id/changes, newest first, by cursor",
      [...lines(first), ...lines(second)],
      [
        ["entry.added", "Smoke leipä", "MCP smoke, writing"],
        ["food.created", "Smoke leipä", "MCP smoke, writing"],
        ["entry.added", tool.entry.name, "MCP smoke, writing"],
      ],
    );
    same("the last page has no cursor", second.nextCursor, null);
    same("a change's fields", Object.keys(first.changes[0]).sort(), [
      "action",
      "at",
      "connectionName",
      "deletionStatus",
      "id",
      "summary",
    ]);
    const listed = (await s.rest("GET", "/connections")).connections.find((c: Json) => c.id === id);
    same("GET /connections counts the changes", listed?.changeCount, 3);

    await mealLeg(s, client);
    await planLeg(s, client, [foodId, made.food.id], today);
    await untrackedLeg(s, client, today);
    await groceryWrite(client, s.callOn, s.rest, s.recordRows);
  } finally {
    await client.close();
  }
  return created.connection.id as string;
}

/** A meal's description through create_saved_meal and update_saved_meal, against GET /saved-meals/:id and the record. */
async function mealLeg(s: SmokeSession, client: Client): Promise<void> {
  const requestKey = () => `smoke_${randomBytes(9).toString("base64url")}`;
  const meal = { name: "Smoke bowl", figures: { energyKcal: 640, proteinG: 42, carbsG: 60, fatG: 20 } };
  const description = "Rice.\nKimchi.";
  const before = (await s.recordRows()).length;
  const made = await s.callOn(client, "create_saved_meal", { requestKey: requestKey(), ...meal, description });
  const savedMealId = made.meal.id as string;
  same("create_saved_meal keeps the description", made.meal.description, description);
  same("create_saved_meal meal = GET /saved-meals/:id", made.meal, await s.rest("GET", `/saved-meals/${savedMealId}`));
  const args = { savedMealId, ...meal, name: "Smoke bowl 2" };
  const renamed = await s.callOn(client, "update_saved_meal", { requestKey: requestKey(), ...args });
  same("update_saved_meal without a description keeps it", renamed.meal.description, description);
  const old = await s.rest("PUT", `/saved-meals/${savedMealId}`, { ...meal, source: null });
  same("PUT /saved-meals/:id without a description keeps it", old.description, description);
  same("two record rows for the meal, none for the screen", (await s.recordRows()).slice(before), [
    { action: "saved_meal.created", entityIds: [savedMealId] },
    { action: "saved_meal.changed", entityIds: [savedMealId] },
  ]);
  await s.rest("DELETE", `/saved-meals/${savedMealId}`);
}

/** plan_entries against POST /entries/plan, the record and a retry. */
async function planLeg(s: SmokeSession, client: Client, foodIds: string[], today: string): Promise<void> {
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  const items = foodIds.map((foodId, i) => ({ kind: "food", date: tomorrow, foodId, amount: { grams: 60 + i * 20 } }));
  const before = (await s.recordRows()).length;
  const args = { requestKey: `smoke_${randomBytes(9).toString("base64url")}`, entries: items };
  const tool = await s.callOn(client, "plan_entries", args);
  same("plan_entries outcome", tool.outcome, "created");
  same("plan_entries days = GET /days/:date", tool.days, [await s.rest("GET", `/days/${tomorrow}`)]);

  const rest = await s.rest("POST", "/entries/plan", { entries: items.map((item) => ({ ...item, id: randomUUID() })) });
  const fields = (e: Json) => [e.kind, e.date, e.status, e.name, e.grams, e.figures];
  same("plan_entries entries = POST /entries/plan entries", tool.entries.map(fields), rest.entries.map(fields));
  same(
    "plan_entries keeps the order sent",
    tool.entries.map((e: Json) => e.grams),
    [60, 80],
  );
  same(
    "get_day after both = POST /entries/plan day",
    await s.callOn(client, "get_day", { date: tomorrow }),
    rest.days[0],
  );

  const ids = tool.entries.map((e: Json) => e.id);
  same("one record row for the plan", (await s.recordRows()).slice(before), [
    { action: "entries.planned", entityIds: ids },
  ]);
  const again = await s.callOn(client, "plan_entries", args);
  same("plan_entries retry replays", [again.outcome, again.entries.map((e: Json) => e.id)], ["replayed", ids]);
  same("a plan retry records nothing", (await s.recordRows()).length, before + 1);
}

/** set_days_untracked against GET /days, PUT /days/untracked, the record and a retry. */
async function untrackedLeg(s: SmokeSession, client: Client, today: string): Promise<void> {
  const range = async () => (await s.rest("GET", `/days?from=${today}&to=${today}`)) as Json;
  const tracked = (await range()).days;
  const user = await s.rest("GET", "/users/me");
  const before = (await s.recordRows()).length;
  const args = { requestKey: `smoke_${randomBytes(9).toString("base64url")}`, dates: ["today"], untracked: true };
  const tool = await s.callOn(client, "set_days_untracked", args);
  same("set_days_untracked outcome", [tool.outcome, tool.changedDates], ["changed", [today]]);
  const marked = await range();
  same("set_days_untracked days = GET /days", tool.days, marked.days);
  same("the day is untracked and in no average", [marked.days[0].untracked, marked.average.withPlan.dates], [true, []]);
  const day = await s.rest("GET", `/days/${today}`);
  same("get_day of an untracked day", await s.callOn(client, "get_day", { date: today }), day);

  const off = await s.rest("PUT", "/days/untracked", { dates: [today], untracked: false });
  same("PUT /days/untracked takes the mark off", off.changedDates, [today]);
  same("the day is as it was", (await range()).days, tracked);
  const again = await s.callOn(client, "set_days_untracked", args);
  same("set_days_untracked retry replays the day as it is now", [again.outcome, again.days], ["replayed", tracked]);
  same("one record row for the mark, none for the screen or the retry", (await s.recordRows()).slice(before), [
    { action: "days.untracked_set", entityIds: [user.id] },
  ]);
}
