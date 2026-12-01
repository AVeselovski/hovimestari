import { beforeAll, beforeEach, describe, expect, it, jest } from "@jest/globals";
import { testPassword } from "../../../__tests__/support/credentials.js";
import { sessionApi, type Grant } from "../../../__tests__/support/sessionApi.js";
import { describeWithDb } from "../../../db/__tests__/support/throwawayDb.js";

// The operator's password command on a real database: the password works
// after, every session has ended, every connection key is revoked, and a
// refusal changes nothing.

await describeWithDb("setPassword", (suite) => {
  const s = sessionApi(suite);
  let setPasswordByHand: typeof import("../setPassword.js").setPasswordByHand;

  beforeAll(async () => {
    ({ setPasswordByHand } = await import("../setPassword.js"));
    const { env } = await import("../../../lib/env.js");
    env.MCP_ENABLED = true;
  });

  beforeEach(async () => {
    const { resetAuthRateLimits } = await import("../../../middleware/authRateLimits.js");
    await resetAuthRateLimits();
  });

  /** A terminal that answers `answers` in turn to the password prompts, and records what the command prints. */
  function terminal(answers: string[], interactive = true) {
    const queue = [...answers];
    const io = {
      interactive,
      readPassword: jest.fn(async (_prompt: string) => queue.shift() ?? ""),
      out: jest.fn<(line: string) => void>(),
      err: jest.fn<(line: string) => void>(),
    };
    const printed = () => [...io.out.mock.calls, ...io.err.mock.calls].map((c) => c[0]);
    return { io, printed };
  }

  /** A signed-up user with two connection keys. */
  async function withKeys(): Promise<Grant & { email: string; password: string }> {
    const user = await s.signedUp();
    for (const name of ["Reader", "Another"]) {
      const res = await s.api().post("/api/v1/connections").set(s.bearer(user.accessToken)).send({ name });
      if (res.status !== 201) throw new Error(`create answered ${res.status}`);
    }
    return user;
  }

  async function unrevoked(userId: string): Promise<number> {
    const { rows } = await suite.client.query(
      "SELECT count(*)::int AS n FROM assistant_connections WHERE user_id = $1 AND revoked_at IS NULL",
      [userId],
    );
    return rows[0].n as number;
  }

  /** What a refusal must leave as it was: the old password signs in, the session renews, the keys live. */
  async function expectUnchanged(user: Grant & { email: string; password: string }) {
    expect(await unrevoked(user.user.id)).toBe(2);
    expect((await s.refresh(user.refreshToken)).status).toBe(200);
    expect((await s.login(user.email, user.password)).status).toBe(200);
  }

  it("sets the password, ends every session and revokes every connection key", async () => {
    const user = await withKeys();
    const next = testPassword();
    const { io, printed } = terminal([next, next]);

    expect(await setPasswordByHand(suite.db, [user.email.toUpperCase()], io)).toBe(0);

    expect(io.readPassword).toHaveBeenCalledTimes(2);
    expect(printed()).toEqual([
      `Set the password of ${user.email}. Every session and assistant connection has ended, so sign in again with the new password.`,
    ]);
    expect((await s.rowsOf(user.user.id)).total).toBe(0);
    expect(await unrevoked(user.user.id)).toBe(0);
    expect((await s.refresh(user.refreshToken)).status).toBe(401);
    expect((await s.login(user.email, user.password)).status).toBe(401);
    expect((await s.login(user.email, next)).status).toBe(200);
  });

  it("ends a reset link mailed before, so it cannot undo the password set by hand", async () => {
    const user = await withKeys();
    const token = await s.mailedResetToken(user.email);
    const next = testPassword();
    const { io } = terminal([next, next]);

    expect(await setPasswordByHand(suite.db, [user.email], io)).toBe(0);

    const { rows } = await suite.client.query(
      "SELECT count(*)::int AS n FROM password_reset_tokens WHERE user_id = $1",
      [user.user.id],
    );
    expect(rows[0].n).toBe(0);
    const reset = await s.api().post("/api/v1/auth/reset-password").send({ token, newPassword: testPassword() });
    expect(reset.status).toBe(400);
    expect(reset.body.code).toBe("reset_link_invalid");
    expect((await s.login(user.email, next)).status).toBe(200);
  });

  it("gives a Google-only account a password, as a second way in", async () => {
    const { rows } = await suite.client.query(
      "INSERT INTO users (email, google_id) VALUES ($1, $2) RETURNING id, email",
      [`google-only-${Date.now()}@example.com`, `google-${Date.now()}`],
    );
    const next = testPassword();
    const { io } = terminal([next, next]);

    expect(await setPasswordByHand(suite.db, [rows[0].email as string], io)).toBe(0);

    expect((await s.login(rows[0].email as string, next)).status).toBe(200);
    const after = await suite.client.query("SELECT google_id FROM users WHERE id = $1", [rows[0].id]);
    expect(after.rows[0].google_id).not.toBeNull();
  });

  it("refuses an address no account has, before it asks for a password", async () => {
    const { io, printed } = terminal([]);

    expect(await setPasswordByHand(suite.db, ["nobody@example.com"], io)).toBe(1);

    expect(io.readPassword).not.toHaveBeenCalled();
    expect(printed()).toEqual(["No account has the address nobody@example.com. Nothing changed."]);
  });

  it("refuses a password the rules refuse, and changes nothing", async () => {
    const user = await withKeys();
    const short = testPassword().slice(0, 7);
    const { io, printed } = terminal([short, short]);

    expect(await setPasswordByHand(suite.db, [user.email], io)).toBe(1);

    expect(printed()).toEqual(["The password must be at least 8 characters. Nothing changed."]);
    await expectUnchanged(user);
  });

  it("refuses two passwords that differ, and changes nothing", async () => {
    const user = await withKeys();
    const { io, printed } = terminal([testPassword(), testPassword()]);

    expect(await setPasswordByHand(suite.db, [user.email], io)).toBe(1);

    expect(printed()).toEqual(["The two passwords differ. Nothing changed."]);
    await expectUnchanged(user);
  });

  it("refuses to run when its input is not a terminal, before it reads anything", async () => {
    const user = await withKeys();
    const { io, printed } = terminal([testPassword(), testPassword()], false);

    expect(await setPasswordByHand(suite.db, [user.email], io)).toBe(1);

    expect(io.readPassword).not.toHaveBeenCalled();
    expect(printed()).toEqual(["Run this in a terminal, so the password is typed and never piped. Nothing changed."]);
    await expectUnchanged(user);
  });

  describe("its arguments", () => {
    it.each([[[]], [["a@example.com", "b@example.com"]]])("refuses %j with its usage", async (args) => {
      const { io, printed } = terminal([]);
      expect(await setPasswordByHand(suite.db, args, io)).toBe(1);
      expect(printed()).toEqual(["Usage: user:set-password <email>"]);
    });

    it("refuses an argument that is not an email address", async () => {
      const { io, printed } = terminal([]);
      expect(await setPasswordByHand(suite.db, ["not-an-address"], io)).toBe(1);
      expect(printed()).toEqual(["not-an-address is not an email address. Nothing changed."]);
    });
  });
});
