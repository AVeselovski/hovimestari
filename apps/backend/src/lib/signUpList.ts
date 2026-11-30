import { env, type SignUpList } from "./env.js";

// Who may make an account. The operator sets SIGNUP_ALLOWED_EMAILS on the
// server, and env.ts parses it once at boot. Only making an account reads the
// list: signing in, a password reset and everything else never do, so an
// account whose address is not listed keeps working.

/** Whether `email`, already trimmed and lower-cased by the sign-up schema, may make an account. */
export function mayCreateAccount(email: string, list: SignUpList = env.SIGNUP_ALLOWED_EMAILS): boolean {
  return "anyone" in list || list.addresses.has(email);
}

/** The boot log line. It gives the count of listed addresses and never an address. */
export function signUpListLine(list: SignUpList = env.SIGNUP_ALLOWED_EMAILS): string {
  if ("anyone" in list) return "sign-up: open to anyone";
  const n = list.addresses.size;
  return `sign-up: ${n} ${n === 1 ? "address" : "addresses"} listed`;
}
