import type { ListLeftOut } from "@hovimestari/types";
import type { users } from "../../db/schema/index.js";

type UserRow = typeof users.$inferSelect;

/**
 * The choice of what the gap's list leaves out, as a user's row stores it.
 * A CHECK keeps the kinds to the three, and setListLeftOut stores both lists
 * normalised. A read module, so the recorded writes import it without it
 * counting as a write service.
 */
export const leftOutOf = (row: Pick<UserRow, "listLeftOutKinds" | "listLeftOutSources">): ListLeftOut => ({
  kinds: row.listLeftOutKinds,
  sources: row.listLeftOutSources,
});
