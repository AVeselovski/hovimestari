import { eq } from "drizzle-orm";
import { users } from "../../db/schema/index.js";
import type { Tx } from "../../db/types.js";
import { endAllSessions } from "../../lib/sessions.js";
import { revokeAllConnections } from "./connections.js";

/**
 * Sets a user's password, ends every session and revokes every connection key,
 * in the caller's transaction. A refresh token or a connection key never
 * outlives the password it was issued under. Changing a password, resetting
 * one by mail and the operator's set-password command all call it.
 */
export async function replacePassword(tx: Tx, userId: string, passwordHash: string): Promise<void> {
  await tx.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
  await endAllSessions(tx, userId);
  await revokeAllConnections(tx, userId);
}
