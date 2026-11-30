import { FIXED_NOW, WEEK } from "./clock.js";

// What the screens read for the account, through the read services the REST
// routes call, at the proof's fixed clock: one day with its entries, the
// week as GET /days answers it, every day of the week with its entries, the
// recipe as GET /recipes/:id answers it, the targets' history and the saved
// meals. Imported only in a child process whose DATABASE_URL names the
// database to read.

export async function readBack(email: string, recipeId: string) {
  const { pool } = await import("../../../../db/index.js");
  const { contextForUser } = await import("../../../../lib/requestContext.js");
  const { getDay, getDayRange, getDays } = await import("../../../../services/reads/days.js");
  const { getRecipe } = await import("../../../../services/reads/recipes.js");
  const { listTargetChanges } = await import("../../../../services/reads/targets.js");
  const { listSavedMeals } = await import("../../../../services/reads/savedMeals.js");
  const { listFavouriteFoods, listOwnFoods } = await import("../../../../services/reads/foods.js");
  try {
    const { rows } = await pool.query<{ id: string; time_zone: string }>(
      "SELECT id, time_zone FROM users WHERE email = $1",
      [email],
    );
    if (!rows[0]) throw new Error(`No account has the address ${email}.`);
    const ctx = contextForUser({ id: rows[0].id, timeZone: rows[0].time_zone }, FIXED_NOW);
    return {
      day: await getDay(ctx, WEEK[4]),
      week: await getDayRange(ctx, { from: WEEK[0], to: WEEK[6] }),
      days: await getDays(ctx, WEEK),
      recipe: await getRecipe(ctx, recipeId, { servings: 3 }),
      targets: await listTargetChanges(ctx),
      savedMeals: {
        active: await listSavedMeals(ctx, { archived: false }),
        archived: await listSavedMeals(ctx, { archived: true }),
      },
      favourites: await listFavouriteFoods(ctx, { limit: 50 }),
      ownFoods: await listOwnFoods(ctx, { limit: 50 }),
    };
  } finally {
    await pool.end();
  }
}

export type Snapshot = Awaited<ReturnType<typeof readBack>>;
