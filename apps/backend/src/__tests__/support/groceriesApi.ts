import { randomUUID } from "node:crypto";
import type { ApiUser } from "./apiUser.js";
import { addDays, helsinkiToday, type daysApi } from "./daysApi.js";
import { counted, notCounted, recipeBody, recipeEntryBody, type recipesApi } from "./recipesApi.js";

// The grocery list routes as the real-database suites drive them. The list's
// days start today in Helsinki, the zone of every test user.

type Days = ReturnType<typeof daysApi>;
type Recipes = ReturnType<typeof recipesApi>;
type Line = { key: string; ticked: boolean; sources: { id: string; amounts: unknown[] }[]; name: string };
type List = {
  list: { id: string; from: string; to: string } | null;
  aisles: { aisle: string; lines: Line[] }[];
  leftOff: Line[];
  recipes: { recipe: { id: string }; planned: number; planBatches: number; batches: number }[];
};

export function groceriesApi(d: Days, r: Recipes) {
  const path = (rest = "") => d.v1(`/groceries${rest}`);
  const get = (user: ApiUser) => d.api().get(path()).set(user.auth);
  const days = (user: ApiUser, body: object) => d.api().put(path("/list")).set(user.auth).send(body);
  const clear = (user: ApiUser, id: string) =>
    d
      .api()
      .delete(path(`/list/${id}`))
      .set(user.auth);
  const write = (method: "put" | "post" | "patch", rest: string) => (user: ApiUser, id: string, body: object) =>
    d
      .api()
      [method](path(`/list/${id}${rest}`))
      .set(user.auth)
      .send(body);
  const batches = write("put", "/batches");
  const ticks = write("put", "/ticks");
  const removals = write("put", "/removals");
  const item = write("post", "/items");
  const line = write("patch", "/lines");

  /** The week from today: today and the six days after it. */
  const week = () => ({ from: helsinkiToday(), to: addDays(helsinkiToday(), 6) });

  /** Starts the user's list over `from` to `to` (the week by default). Answers its id. */
  async function started(user: ApiUser, span = week()): Promise<string> {
    const id = randomUUID();
    const res = await days(user, { id, ifList: null, ...span });
    if (res.status !== 201) throw new Error(`list start answered ${res.status} ${JSON.stringify(res.body)}`);
    return id;
  }

  /** The list as GET answers it. */
  async function read(user: ApiUser): Promise<List> {
    const res = await get(user);
    if (res.status !== 200) throw new Error(`list read answered ${res.status}`);
    return res.body as List;
  }

  const linesOf = (list: List) => list.aisles.flatMap((a) => a.lines);
  const lineIn = (list: List, key: string) => linesOf(list).find((l) => l.key === key);
  /** A line's `seen`, as the device sends it with a tick or a removal. */
  const seenOf = (list: List, l: Line) => ({
    from: list.list!.from,
    to: list.list!.to,
    recipes: l.sources.map((s) => ({ recipeId: s.id, amounts: s.amounts })),
  });

  /** A recipe of `servings` with `grams` of `foodId` and a line of salt, planned `planned` servings on `date`. */
  async function planned(
    user: ApiUser,
    foodId: string,
    opts: { grams?: number; servings?: number; date?: string; planned?: number; name?: string } = {},
  ) {
    const body = recipeBody([counted(foodId, { grams: opts.grams ?? 300 }), notCounted("Salt")], {
      servings: opts.servings ?? 4,
      name: opts.name ?? "Chili con carne",
    });
    await r.created(user, body);
    if (opts.planned !== 0) {
      await d.added(user, recipeEntryBody(body.id, opts.date ?? helsinkiToday(), { servings: opts.planned ?? 4 }));
    }
    return body;
  }

  return {
    get,
    days,
    clear,
    batches,
    ticks,
    removals,
    item,
    line,
    week,
    started,
    read,
    linesOf,
    lineIn,
    seenOf,
    planned,
  };
}
