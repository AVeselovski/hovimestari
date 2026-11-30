import {
  AddEntryBodySchema,
  CookBodySchema,
  OwnFoodBodySchema,
  PortionBodySchema,
  RecipeBodySchema,
  SavedMealBodySchema,
} from "@hovimestari/types";
import { randomUUID } from "node:crypto";
import pg from "pg";
import { insertFineliFood, insertUser, seedOneOfEach } from "../../../../db/__tests__/support/seedOneOfEach.js";
import { FIXED_NOW, TIME_ZONE, WEEK } from "./clock.js";

// Fills the source database the way weeks of use would: through the app's
// write services, plus the tests' seeding helpers for what no service makes
// (Fineli foods, an Open Food Facts product with its lookup, sessions, reset
// links, an assistant connection and its record, the undo buffer). Imported
// only in a child process whose DATABASE_URL names the source database.

/** What the seed made, for the later steps. */
export interface Seeded {
  /** The account that stays. It has a password. */
  email: string;
  password: string;
  recipeId: string;
  /** A second account, Google only, with one row in every user-owned table. */
  otherEmail: string;
}

const FIGURES = { energyKcal: 650, proteinG: 42, carbsG: 70, fatG: 20 };

export async function seedSource(databaseUrl: string, email: string, password: string): Promise<Seeded> {
  const { pool } = await import("../../../../db/index.js");
  const { contextForUser } = await import("../../../../lib/requestContext.js");
  const { hashPassword } = await import("../../../../lib/passwords.js");
  const { setTargets } = await import("../../../../services/writes/targets.js");
  const { createOwnFood, addPortion, setFavourite } = await import("../../../../services/writes/foods.js");
  const { createSavedMeal, deleteSavedMeal } = await import("../../../../services/writes/savedMeals.js");
  const { createRecipe } = await import("../../../../services/writes/recipes.js");
  const { createCook } = await import("../../../../services/writes/cooks.js");
  const { addEntry } = await import("../../../../services/writes/entries.js");
  const { updateSettings } = await import("../../../../services/writes/settings.js");

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    const { rows: existing } = await client.query("SELECT count(*)::int AS n FROM users");
    if (existing[0].n !== 0) throw new Error("The source database already has accounts. The proof seeds an empty one.");

    const { rows } = await client.query(
      "INSERT INTO users (email, password_hash, time_zone) VALUES ($1, $2, $3) RETURNING id",
      [email, await hashPassword(password), TIME_ZONE],
    );
    const userId = rows[0].id as string;
    const ctx = contextForUser({ id: userId, timeZone: TIME_ZONE }, FIXED_NOW);
    await updateSettings(ctx, { foodNameLanguage: "en" });

    // Two Fineli foods with their portions, one retired after a day used it.
    const rahka = await insertFineliFood(client, 11_049);
    const kaura = await insertFineliFood(client, 11_050, {
      name: "Kaurahiutale",
      nameEn: "Oat flakes",
      per100g: { energyKcal: 368, proteinG: 13, carbsG: 59, fatG: 7 },
      unit: "DL",
      grams: 35,
    });
    const retired = await insertFineliFood(client, 11_051, { name: "Vanha leipä", nameEn: "Old bread" });
    const rahkaPortion = (await client.query("SELECT id FROM food_portions WHERE food_id = $1", [rahka])).rows[0]
      .id as string;

    // Targets with a change in their history.
    const ranges = (kcal: number) => ({
      energyKcal: { lower: kcal, upper: kcal + 400 },
      proteinG: { lower: 120, upper: 160 },
    });
    await setTargets(ctx, "2026-11-01", ranges(1800));
    await setTargets(ctx, WEEK[3], ranges(2000));

    // An own food with a barcode and a portion, and a favourite Fineli food.
    const own = await createOwnFood(
      ctx,
      OwnFoodBodySchema.parse({
        name: "Proof protein bar",
        per100g: { energyKcal: 380, proteinG: 33, carbsG: 30, fatG: 12 },
        barcode: "6411300000128",
      }),
    );
    const bar = await addPortion(ctx, own.value.id, PortionBodySchema.parse({ name: "bar", grams: 55 }));
    await setFavourite(ctx, rahka, true);

    // Saved meals: one kept, one deleted after a past day used it.
    const meal = await createSavedMeal(
      ctx,
      SavedMealBodySchema.parse({ id: randomUUID(), name: "Proof lunch", source: "Wolt", figures: FIGURES }),
    );
    const gone = await createSavedMeal(
      ctx,
      SavedMealBodySchema.parse({ id: randomUUID(), name: "Proof old meal", source: null, figures: FIGURES }),
    );

    const add = (date: string, status: "planned" | "eaten", fields: object) =>
      addEntry(ctx, AddEntryBodySchema.parse({ id: randomUUID(), date, status, ...fields }));
    await add(WEEK[0], "eaten", { kind: "saved_meal", savedMealId: gone.value.id, count: 1 });
    await add(WEEK[0], "eaten", { kind: "food", foodId: retired, amount: { grams: 80 } });
    await deleteSavedMeal(ctx, gone.value.id);
    await client.query("UPDATE foods SET retired_at = $1 WHERE id = $2", [FIXED_NOW, retired]);

    // A recipe with a Fineli line by portion, an own-food line in grams and a line not counted.
    const recipeLines = [
      { id: randomUUID(), counted: true, foodId: rahka, amount: { portionId: rahkaPortion, count: 1 } },
      { id: randomUUID(), counted: true, foodId: kaura, amount: { grams: 70 }, written: { amount: 2, unit: "dl" } },
      { id: randomUUID(), counted: true, foodId: own.value.id, amount: { portionId: bar.value.id, count: 1 } },
      { id: randomUUID(), counted: false, name: "Cinnamon" },
    ];
    const recipe = await createRecipe(
      ctx,
      RecipeBodySchema.parse({
        id: randomUUID(),
        name: "Proof overnight oats",
        servings: 2,
        lines: recipeLines,
        tags: ["Breakfast"],
        steps: ["Mix everything.", "Leave overnight."],
      }),
    );

    // Every kind of entry, planned and eaten, across the week.
    for (const [i, date] of WEEK.entries()) {
      await add(date, "eaten", { kind: "food", foodId: rahka, amount: { grams: 150 + 10 * i } });
      await add(date, i % 2 ? "eaten" : "planned", {
        kind: "food",
        foodId: own.value.id,
        amount: { portionId: bar.value.id, count: 1 },
      });
      if (i % 3 === 0) await add(date, "eaten", { kind: "saved_meal", savedMealId: meal.value.id, count: 1.5 });
      if (i % 3 === 1) await add(date, "eaten", { kind: "estimate", name: "Proof cafe", figures: FIGURES });
      if (i % 3 === 2) await add(date, "planned", { kind: "recipe", recipeId: recipe.value.id, servings: 1 });
    }
    // A batch of the recipe, with more oats, and its servings on two days.
    await createCook(
      ctx,
      CookBodySchema.parse({
        id: randomUUID(),
        recipeId: recipe.value.id,
        date: WEEK[4],
        servings: 3,
        lines: recipeLines.map((line, i) => ({
          ...line,
          id: randomUUID(),
          fromLineId: line.id,
          ...(i === 1 ? { amount: { grams: 105 } } : {}),
        })),
        add: [
          { id: randomUUID(), date: WEEK[4], status: "eaten", servings: 1 },
          { id: randomUUID(), date: WEEK[5], status: "planned", servings: 2 },
        ],
      }),
    );

    // Sessions, a reset link, a connection with a recorded change, an Open
    // Food Facts product with its lookup, and an entry in the undo buffer.
    await seedOneOfEach(client, userId);

    // The account that goes: Google only, a row in every user-owned table.
    const otherId = await insertUser(client);
    await seedOneOfEach(client, otherId);
    const other = await client.query("SELECT email FROM users WHERE id = $1", [otherId]);

    return { email, password, recipeId: recipe.value.id, otherEmail: other.rows[0].email as string };
  } finally {
    await client.end();
    await pool.end();
  }
}
