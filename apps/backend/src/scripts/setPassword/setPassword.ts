import { ChangePasswordBodySchema, ForgotPasswordBodySchema, type ErrorCode } from "@hovimestari/types";
import { eq } from "drizzle-orm";
import { users } from "../../db/schema/index.js";
import type { Db } from "../../db/types.js";
import { ERROR_MESSAGES } from "../../lib/errors.js";
import { hashPassword } from "../../lib/passwords.js";
import { replacePassword } from "../../services/writes/password.js";

// The operator's way back into an account when reset by mail is off: sets a
// password by hand, through the service a reset by mail uses, so every
// session ends and every connection key is revoked. index.ts runs it.

export const USAGE = "Usage: user:set-password <email>";

/** The terminal the command talks to. */
export interface SetPasswordIo {
  /** Whether the input is a terminal. A piped password could land in shell history or a process list. */
  interactive: boolean;
  /** Reads one line without echoing it. */
  readPassword(prompt: string): Promise<string>;
  out(line: string): void;
  err(line: string): void;
}

const Email = ForgotPasswordBodySchema.shape.email;
const Password = ChangePasswordBodySchema.shape.newPassword;

/** Sets the password of the account `args` names. Answers the exit status: 0 when it was set, 1 when nothing changed. */
export async function setPasswordByHand(db: Db, args: string[], io: SetPasswordIo): Promise<number> {
  const refuse = (sentence: string) => {
    io.err(`${sentence} Nothing changed.`);
    return 1;
  };
  if (args.length !== 1) {
    io.err(USAGE);
    return 1;
  }
  const email = Email.safeParse(args[0]);
  if (!email.success) return refuse(`${args[0]} is not an email address.`);
  if (!io.interactive) return refuse("Run this in a terminal, so the password is typed and never piped.");

  const address = email.data;
  const [user] = await db.select({ id: users.id }).from(users).where(eq(users.email, address)).limit(1);
  if (!user) return refuse(`No account has the address ${address}.`);

  const first = await io.readPassword("New password: ");
  const second = await io.readPassword("Type it again: ");
  if (first !== second) return refuse("The two passwords differ.");
  const password = Password.safeParse(first);
  if (!password.success) {
    return refuse(ERROR_MESSAGES[password.error.issues[0].message as ErrorCode] ?? "The password breaks the rules.");
  }

  const passwordHash = await hashPassword(password.data);
  const set = await db.transaction(async (tx) => {
    // The user row first, as a reset and an account deletion take it, so a deletion in between is seen here.
    const [owner] = await tx.select({ id: users.id }).from(users).where(eq(users.id, user.id)).for("no key update");
    if (!owner) return false;
    await replacePassword(tx, owner.id, passwordHash);
    return true;
  });
  if (!set) return refuse(`No account has the address ${address}.`);

  io.out(
    `Set the password of ${address}. Every session and assistant connection has ended, so sign in again with the new password.`,
  );
  return 0;
}
