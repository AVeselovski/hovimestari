import { eq } from "drizzle-orm";
import { passwordResetTokens, users } from "../../db/schema/index.js";
import type { Tx } from "../../db/types.js";
import { endAllSessions } from "../../lib/sessions.js";
import { revokeAllConnections } from "./connections.js";

/**
 * Sets a user's password, ends every session, revokes every connection key and
 * deletes every reset link, in the caller's transaction. No refresh token,
 * connection key or reset link outlives the password it was issued under.
 * Changing a password, resetting one by mail and the operator's set-password
 * command all call it.
 */
export async function replacePassword(tx: Tx, userId: string, passwordHash: string): Promise<void> {
  // The user row first, as an account deletion takes it before it cascades to the links, so the two never deadlock.
  await tx.update(users).set({ passwordHash, updatedAt: new Date() }).where(eq(users.id, userId));
  await tx.delete(passwordResetTokens).where(eq(passwordResetTokens.userId, userId));
  await endAllSessions(tx, userId);
  await revokeAllConnections(tx, userId);
}
