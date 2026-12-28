import type { DbSuite } from "../../db/__tests__/support/throwawayDb.js";
import type { ApiUser } from "./apiUser.js";
import { asMade, cookBody, cooksApi, editBodyOf } from "./cooksApi.js";
import { addDays, daysApi, helsinkiToday } from "./daysApi.js";
import { counted, notCounted, recipeBody, recipesApi } from "./recipesApi.js";

// The Shakshuka batch the edit suites change, and the rows they read back.
// Dates are relative to the suite's Helsinki today.

export const EGG = { energyKcal: 143, proteinG: 12.6, carbsG: 0.7, fatG: 9.5 };
export const TOMATOES = { energyKcal: 24, proteinG: 1.2, carbsG: 3.9, fatG: 0.2 };
export const FETA = { energyKcal: 264, proteinG: 14.2, carbsG: 4.1, fatG: 21.3 };
export const OIL = { energyKcal: 884, proteinG: 0, carbsG: 0, fatG: 100 };
export const OWN = { energyKcal: 100, proteinG: 10, carbsG: 0, fatG: 0 };

export type Figures = { energyKcal: number; proteinG: number; carbsG: number; fatG: number };
export type EditBody = ReturnType<typeof editBodyOf>;

export function cookEditFixture(suite: DbSuite) {
  const d = daysApi(suite);
  const r = recipesApi(d);
  const c = cooksApi(d);
  const today = () => helsinkiToday();
  const yesterday = () => addDays(today(), -1);

  /**
   * The worked example's shakshuka serving 2 on the user's own foods: four
   * 60 g eggs by portion, tomatoes written as one can, feta at 60 g with a
   * note, oil, and salt not counted. The eggs have a 120 g portion too.
   */
  async function shakshuka(user: ApiUser) {
    const foods = {
      egg: await d.ownFood(user, EGG, "Kananmuna"),
      tomatoes: await d.ownFood(user, TOMATOES, "Tomaattimurska"),
      feta: await d.ownFood(user, FETA, "Fetajuusto"),
      oil: await d.ownFood(user, OIL, "Oliiviöljy"),
    };
    const portions = {
      piece: await d.ownPortion(user, foods.egg, 60, "egg"),
      pair: await d.ownPortion(user, foods.egg, 120, "pair"),
    };
    const body = recipeBody([
      counted(foods.egg, { portionId: portions.piece, count: 4 }),
      counted(foods.tomatoes, { grams: 400 }, { written: { amount: 1, unit: "can" } }),
      counted(foods.feta, { grams: 60 }, { note: "crumbled" }),
      counted(foods.oil, { grams: 15 }),
      notCounted("Salt"),
    ]);
    await r.created(user, body);
    return { foods, portions, body };
  }

  /**
   * The Shakshuka fixture: a batch of 2 as written, one serving eaten
   * yesterday and one planned today, and a plain food entry on each day.
   * `add` puts other servings of it on days instead.
   */
  async function batch(
    user: ApiUser,
    add: { date: string; status: "planned" | "eaten" }[] = [
      { date: yesterday(), status: "eaten" },
      { date: today(), status: "planned" },
    ],
  ) {
    const { foods, portions, body } = await shakshuka(user);
    const plain = [
      await d.added(user, d.foodBody(foods.egg, { grams: 50 }, { date: yesterday(), status: "eaten" })),
      await d.added(user, d.foodBody(foods.egg, { grams: 50 }, { date: today(), status: "planned" })),
    ];
    const logged = await c.created(user, cookBody(body.id, yesterday(), asMade(body.lines), { add }));
    const cook = (await c.get(user, logged.cook.id)).body;
    const entryIds = logged.entries.map((e: { id: string }) => e.id) as string[];
    return { foods, portions, recipe: body, cook, plain, entryIds };
  }

  /** `body` with the line that started as recipe line `fromLineId` changed by `over`. */
  const withLine = (body: EditBody, fromLineId: string, over: object): EditBody => ({
    ...body,
    lines: body.lines.map((l) => (l.fromLineId === fromLineId ? { ...l, ...over } : l)),
  });

  const rowsOf = async (table: string, where: string, values: unknown[], order = "id") =>
    (await suite.client.query(`SELECT * FROM ${table} WHERE ${where} ORDER BY ${order}`, values)).rows;
  const entryRows = (ids: string[]) => rowsOf("entries", "id = ANY($1::uuid[])", [ids]);
  const lineRows = (cookId: string) => rowsOf("cook_ingredients", "cook_id = $1", [cookId], "position");
  const cookRow = async (id: string) =>
    (await suite.client.query("SELECT *, date::text AS day FROM cooks WHERE id = $1", [id])).rows[0];
  const basisOfRow = (row: Record<string, unknown>): Figures => ({
    energyKcal: Number(row.basis_energy_kcal),
    proteinG: Number(row.basis_protein_g),
    carbsG: Number(row.basis_carbs_g),
    fatG: Number(row.basis_fat_g),
  });

  return { d, r, c, today, yesterday, shakshuka, batch, withLine, rowsOf, entryRows, lineRows, cookRow, basisOfRow };
}
