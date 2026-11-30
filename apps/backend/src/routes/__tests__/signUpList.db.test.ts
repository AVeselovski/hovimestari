import { beforeEach, expect, it, jest } from "@jest/globals";
import request from "supertest";
import { testPassword } from "../../__tests__/support/credentials.js";
import { relayHeaders } from "../../__tests__/support/relay.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// The sign-up list on a real Postgres. Only making an account reads it:
// password sign-up and a first Google sign-in are refused for an address the
// list does not name, and nothing is written. Signing in and a password reset
// never read it, so an account whose address is not listed keeps working.

// Parsed when the suite imports the app, after this line. Case and spaces are ignored.
process.env.SIGNUP_ALLOWED_EMAILS = " Listed-One@Example.com , listed-two@example.com,listed-google@example.com";

let n = 0;
/** An address the list does not name, and no other test uses. */
const unlisted = () => `stranger${++n}-${process.pid}@example.com`;

await describeWithDb("signUpList", (suite) => {
  beforeEach(async () => {
    const { resetAuthRateLimits } = await import("../../middleware/authRateLimits.js");
    await resetAuthRateLimits();
  });

  const api = () => request(suite.app);
  const register = (email: string, password: string) =>
    api().post("/api/v1/auth/register").set(relayHeaders()).send({ email, password });
  const login = (email: string, password: string) =>
    api().post("/api/v1/auth/login").set(relayHeaders()).send({ email, password });

  async function usersWith(email: string): Promise<number> {
    const { rows } = await suite.client.query("SELECT count(*)::int AS n FROM users WHERE email = $1", [email]);
    return rows[0].n as number;
  }

  /** An account made outside sign-up, as the restore brings one, for an address the list does not name. */
  async function unlistedAccount(): Promise<{ id: string; email: string; password: string }> {
    const { hashPassword } = await import("../../lib/passwords.js");
    const email = unlisted();
    const password = testPassword();
    const { rows } = await suite.client.query("INSERT INTO users (email, password_hash) VALUES ($1, $2) RETURNING id", [
      email,
      await hashPassword(password),
    ]);
    return { id: rows[0].id as string, email, password };
  }

  it("signs up a listed address", async () => {
    const res = await register("listed-one@example.com", testPassword());
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("listed-one@example.com");
  });

  it("signs up a listed address typed in another case", async () => {
    const res = await register("  LISTED-TWO@example.COM ", testPassword());
    expect(res.status).toBe(201);
    expect(await usersWith("listed-two@example.com")).toBe(1);
  });

  it("refuses an unlisted address with 403 sign_up_closed and writes no row", async () => {
    const email = unlisted();
    const res = await register(email, testPassword());
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ message: "This address cannot sign up here.", code: "sign_up_closed" });
    expect(await usersWith(email)).toBe(0);
  });

  it("refuses an unlisted address that has an account the same way, so the answer tells nothing", async () => {
    const { email } = await unlistedAccount();
    const res = await register(email, testPassword());
    expect(res.status).toBe(403);
    expect(res.body.code).toBe("sign_up_closed");
    expect(await usersWith(email)).toBe(1);
  });

  it("signs in an account whose address is not listed", async () => {
    const { email, password } = await unlistedAccount();
    const res = await login(email, password);
    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe(email);
  });

  it("resets the password of an account whose address is not listed", async () => {
    const { email } = await unlistedAccount();
    const log = jest.spyOn(console, "log").mockImplementation(() => undefined);
    expect((await api().post("/api/v1/auth/forgot-password").send({ email })).status).toBe(200);
    let token: string | undefined;
    for (let i = 0; i < 200 && !token; i++) {
      token = /reset-password\?token=([0-9a-f]+)/.exec(log.mock.calls.map((c) => String(c[0])).join("\n"))?.[1];
      if (!token) await new Promise((resolve) => setTimeout(resolve, 10));
    }
    log.mockRestore();
    expect(token).toBeDefined();

    const newPassword = testPassword();
    expect((await api().post("/api/v1/auth/reset-password").send({ token, newPassword })).status).toBe(204);
    expect((await login(email, newPassword)).status).toBe(200);
  });

  it("refuses a first Google sign-in of an unlisted address, creates nothing, and still signs in an existing account", async () => {
    const { signInWithGoogle } = await import("../../lib/passport.js");
    const profile = (id: string, email: string) => ({ id, emails: [{ value: email, verified: true }] }) as never;

    const stranger = unlisted();
    expect(await signInWithGoogle(profile(`google-stranger-${n}`, stranger))).toEqual({
      id: "",
      error: "sign_up_closed",
    });
    expect(await usersWith(stranger)).toBe(0);

    // An unlisted address that has a password account: the list answers first, so the refusal tells nothing about accounts.
    const { email: taken } = await unlistedAccount();
    expect(await signInWithGoogle(profile(`google-taken-${n}`, taken))).toEqual({ id: "", error: "sign_up_closed" });

    // An address Google has not verified is refused as unverified before the list is read.
    const unverified = { id: `google-unverified-${n}`, emails: [{ value: unlisted(), verified: false }] } as never;
    expect(await signInWithGoogle(unverified)).toEqual({ id: "", error: "email_unverified" });

    // An account linked to Google, whose address is not listed, signs in as before.
    const linkedEmail = unlisted();
    const googleId = `google-linked-${n}`;
    const { rows } = await suite.client.query("INSERT INTO users (email, google_id) VALUES ($1, $2) RETURNING id", [
      linkedEmail,
      googleId,
    ]);
    expect(await signInWithGoogle(profile(googleId, linkedEmail))).toEqual({ id: rows[0].id, googleId });

    // A listed address makes its account.
    const created = await signInWithGoogle(profile("google-listed", "Listed-Google@example.com"));
    expect(created).toEqual({ id: expect.any(String), googleId: "google-listed" });
    expect(await usersWith("listed-google@example.com")).toBe(1);
  });
});
