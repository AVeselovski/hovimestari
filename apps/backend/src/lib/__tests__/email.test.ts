import { afterEach, describe, expect, it, jest } from "@jest/globals";
import { randomBytes } from "node:crypto";
import { consoleMailer, currentMailer, passwordResetMailLine, sendPasswordResetEmail } from "../email.js";
import { env, EnvSchema } from "../env.js";

const secret = () => randomBytes(32).toString("hex");

const BASE = {
  DATABASE_URL: "postgresql://postgres@localhost:5432/x",
  JWT_ACCESS_SECRET: secret(),
  JWT_REFRESH_SECRET: secret(),
  BFF_SECRET: secret(),
  CORS_ORIGIN: "http://localhost:3000",
  FRONTEND_URL: "http://localhost:3000",
  SIGNUP_ALLOWED_EMAILS: "*",
};

describe("the reset mail", () => {
  it("goes to the console when no mail service is configured, with the link in it", async () => {
    const log = jest.fn<(line: string) => void>();
    const link = "http://localhost:3000/auth/reset-password?token=abc123";

    await sendPasswordResetEmail("anna@example.com", link, consoleMailer(log));

    expect(log).toHaveBeenCalledTimes(1);
    expect(log.mock.calls[0][0]).toContain("to anna@example.com: Reset your Hovimestari password");
    expect(log.mock.calls[0][0]).toContain(link);
  });

  it("escapes the link in the HTML part", async () => {
    const send = jest.fn<(mail: { html: string; text: string }) => Promise<void>>(async () => undefined);
    await sendPasswordResetEmail("anna@example.com", 'http://x/"><b>', { send });
    expect(send.mock.calls[0][0].html).toContain("http://x/&quot;&gt;&lt;b&gt;");
  });
});

// A reset link in the server's log is a secret in a log. A production server
// without a mail service has no mailer at all, and the console mailer refuses
// to exist in a production process whoever asks for it.
describe("a production server without a mail service", () => {
  const was = { NODE_ENV: env.NODE_ENV, RESEND_API_KEY: env.RESEND_API_KEY };
  afterEach(() => {
    Object.assign(env, was);
    jest.restoreAllMocks();
  });

  function production() {
    env.NODE_ENV = "production";
    env.RESEND_API_KEY = undefined;
    return jest.spyOn(console, "log").mockImplementation(() => undefined);
  }

  it("has no mailer, so a reset mail fails rather than reaching the log", async () => {
    const logged = production();

    expect(() => currentMailer()).toThrow("Password reset mail is off");
    await expect(
      sendPasswordResetEmail("anna@example.com", "https://x.example.com/auth/reset-password?token=abc"),
    ).rejects.toThrow("Password reset mail is off");
    expect(logged).not.toHaveBeenCalled();
  });

  it("refuses to build the console mailer", () => {
    production();
    const log = jest.fn<(line: string) => void>();

    expect(() => consoleMailer(log)).toThrow("never runs in production");
    expect(log).not.toHaveBeenCalled();
  });
});

describe("passwordResetMailLine", () => {
  const key = `re_${secret()}`;
  const sender = "Hovimestari <sender@example.com>";

  it("says mail is on in production with the key, and never prints the key or the sender", () => {
    const line = passwordResetMailLine(
      EnvSchema.parse({ ...BASE, NODE_ENV: "production", RESEND_API_KEY: key, EMAIL_FROM: sender }),
    );
    expect(line).toBe("password reset mail: on");
    expect(line).not.toContain(key);
    expect(line).not.toContain("sender@example.com");
  });

  it("says mail is off in production without the key", () => {
    expect(passwordResetMailLine(EnvSchema.parse({ ...BASE, NODE_ENV: "production" }))).toBe(
      "password reset mail: off",
    );
  });

  it("says mail goes to the console in development without the key", () => {
    expect(passwordResetMailLine(EnvSchema.parse({ ...BASE, NODE_ENV: "development" }))).toBe(
      "password reset mail: on, written to the console",
    );
  });
});
