import { describe, expect, it } from "@jest/globals";
import { randomBytes } from "node:crypto";
import { EnvSchema, GOOGLE_KEYS, passwordResetEnabled } from "../env.js";
import { googleConfig, googleEnabled } from "../google.js";

// Google and Resend are optional per deployment. Google needs all four of its
// values or none, and the Resend key needs its sender, so a half-configured
// server fails at boot rather than on the first sign-in or the first reset mail.

const secret = () => randomBytes(32).toString("hex");

const BASE = {
  DATABASE_URL: "postgresql://postgres@localhost:5432/x",
  JWT_ACCESS_SECRET: secret(),
  JWT_REFRESH_SECRET: secret(),
  BFF_SECRET: secret(),
  CORS_ORIGIN: "http://localhost:3000",
  FRONTEND_URL: "http://localhost:3000",
};

const GOOGLE = {
  GOOGLE_CLIENT_ID: "client-id",
  GOOGLE_CLIENT_SECRET: secret(),
  GOOGLE_CALLBACK_URL: "http://localhost:3001/api/v1/auth/google/callback",
  GOOGLE_LINK_CALLBACK_URL: "http://localhost:3001/api/v1/auth/link/google/callback",
};

describe("EnvSchema", () => {
  it("parses the required values alone, with Google off and no mail service", () => {
    const env = EnvSchema.parse(BASE);
    expect(env.NODE_ENV).toBe("development");
    expect(googleEnabled(env)).toBe(false);
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it.each(["JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET", "BFF_SECRET"])("refuses a %s under 32 characters", (key) => {
    const result = EnvSchema.safeParse({ ...BASE, [key]: "x".repeat(31) });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].path).toEqual([key]);
  });

  it("takes a previous relay secret for a rotation, and reads an empty one as unset", () => {
    const previous = secret();
    expect(EnvSchema.parse({ ...BASE, BFF_SECRET_PREVIOUS: previous }).BFF_SECRET_PREVIOUS).toBe(previous);
    expect(EnvSchema.parse({ ...BASE, BFF_SECRET_PREVIOUS: "" }).BFF_SECRET_PREVIOUS).toBeUndefined();
  });
});

describe("EnvSchema, the Google values", () => {
  it("parses all four and turns Google on", () => {
    const env = EnvSchema.parse({ ...BASE, ...GOOGLE });
    expect(googleConfig(env)).toEqual({
      clientID: "client-id",
      clientSecret: GOOGLE.GOOGLE_CLIENT_SECRET,
      callbackURL: GOOGLE.GOOGLE_CALLBACK_URL,
      linkCallbackURL: GOOGLE.GOOGLE_LINK_CALLBACK_URL,
    });
  });

  it("reads the four left empty, as .env.example has them, as Google off", () => {
    const env = EnvSchema.parse({ ...BASE, ...Object.fromEntries(GOOGLE_KEYS.map((k) => [k, ""])) });
    expect(googleEnabled(env)).toBe(false);
  });

  it.each(GOOGLE_KEYS)("refuses the others without %s", (missing) => {
    const values: Record<string, string> = { ...BASE, ...GOOGLE };
    delete values[missing];
    const result = EnvSchema.safeParse(values);
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toEqual([missing]);
  });
});

describe("EnvSchema, mail", () => {
  it("boots in production without a mail service", () => {
    const env = EnvSchema.parse({ ...BASE, NODE_ENV: "production", SIGNUP_ALLOWED_EMAILS: "*" });
    expect(env.RESEND_API_KEY).toBeUndefined();
  });

  it("requires EMAIL_FROM with the key", () => {
    const result = EnvSchema.safeParse({ ...BASE, RESEND_API_KEY: secret() });
    expect(result.error?.issues[0].path).toEqual(["EMAIL_FROM"]);
  });

  it("requires EMAIL_FROM with the key in production too", () => {
    const result = EnvSchema.safeParse({
      ...BASE,
      NODE_ENV: "production",
      RESEND_API_KEY: secret(),
      SIGNUP_ALLOWED_EMAILS: "*",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path.join("."))).toEqual(["EMAIL_FROM"]);
  });

  it("parses production with the key and the sender", () => {
    const env = EnvSchema.parse({
      ...BASE,
      NODE_ENV: "production",
      RESEND_API_KEY: secret(),
      EMAIL_FROM: "Hovimestari <mail@example.com>",
      SIGNUP_ALLOWED_EMAILS: "*",
    });
    expect(env.EMAIL_FROM).toBe("Hovimestari <mail@example.com>");
  });
});

describe("passwordResetEnabled", () => {
  const MAIL = { RESEND_API_KEY: secret(), EMAIL_FROM: "Hovimestari <mail@example.com>" };
  const PRODUCTION = { ...BASE, NODE_ENV: "production", SIGNUP_ALLOWED_EMAILS: "*" };

  it("is on in production with the key", () => {
    expect(passwordResetEnabled(EnvSchema.parse({ ...PRODUCTION, ...MAIL }))).toBe(true);
  });

  it("is off in production without the key, and an empty key counts as none", () => {
    expect(passwordResetEnabled(EnvSchema.parse(PRODUCTION))).toBe(false);
    expect(passwordResetEnabled(EnvSchema.parse({ ...PRODUCTION, RESEND_API_KEY: "", EMAIL_FROM: "" }))).toBe(false);
  });

  it.each(["development", "test"])("is on in %s without the key, where mail goes to the console", (NODE_ENV) => {
    expect(passwordResetEnabled(EnvSchema.parse({ ...BASE, NODE_ENV }))).toBe(true);
  });
});

describe("EnvSchema, the connected AI switches", () => {
  it("has connected AI on and writing off when neither is set", () => {
    const env = EnvSchema.parse(BASE);
    expect(env.MCP_ENABLED).toBe(true);
    expect(env.MCP_WRITES_ENABLED).toBe(false);
  });

  it("reads an empty value, as a .env file may have it, as unset", () => {
    const env = EnvSchema.parse({ ...BASE, MCP_ENABLED: "", MCP_WRITES_ENABLED: "" });
    expect(env.MCP_ENABLED).toBe(true);
    expect(env.MCP_WRITES_ENABLED).toBe(false);
  });

  it("reads the strings true and false both ways", () => {
    expect(EnvSchema.parse({ ...BASE, MCP_ENABLED: "false", MCP_WRITES_ENABLED: "true" })).toMatchObject({
      MCP_ENABLED: false,
      MCP_WRITES_ENABLED: true,
    });
    expect(EnvSchema.parse({ ...BASE, MCP_ENABLED: "true", MCP_WRITES_ENABLED: "false" })).toMatchObject({
      MCP_ENABLED: true,
      MCP_WRITES_ENABLED: false,
    });
  });

  it.each(["MCP_ENABLED", "MCP_WRITES_ENABLED"])("refuses any other value of %s at boot", (key) => {
    for (const value of ["yes", "1", "TRUE", "off"]) {
      const result = EnvSchema.safeParse({ ...BASE, [key]: value });
      expect(result.success).toBe(false);
      expect(result.error?.issues[0].path).toEqual([key]);
    }
  });
});

describe("EnvSchema, the sign-up list", () => {
  const PRODUCTION = { ...BASE, NODE_ENV: "production", RESEND_API_KEY: secret(), EMAIL_FROM: "Hovimestari <m@x.fi>" };

  it("lets anyone sign up in development and test when the list is unset or empty", () => {
    expect(EnvSchema.parse(BASE).SIGNUP_ALLOWED_EMAILS).toEqual({ anyone: true });
    expect(EnvSchema.parse({ ...BASE, NODE_ENV: "test", SIGNUP_ALLOWED_EMAILS: "" }).SIGNUP_ALLOWED_EMAILS).toEqual({
      anyone: true,
    });
  });

  it.each([undefined, "", " , "])("refuses production with the list %p, naming the variable", (value) => {
    const result = EnvSchema.safeParse({ ...PRODUCTION, SIGNUP_ALLOWED_EMAILS: value });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toEqual([
      expect.objectContaining({
        path: ["SIGNUP_ALLOWED_EMAILS"],
        message:
          "SIGNUP_ALLOWED_EMAILS is required in production. List the addresses that may sign up, or set it to *.",
      }),
    ]);
  });

  it("parses * as anyone, in production too", () => {
    expect(EnvSchema.parse({ ...PRODUCTION, SIGNUP_ALLOWED_EMAILS: " * " }).SIGNUP_ALLOWED_EMAILS).toEqual({
      anyone: true,
    });
  });

  it("ignores case, the spaces around each entry and empty entries", () => {
    const list = EnvSchema.parse({
      ...PRODUCTION,
      SIGNUP_ALLOWED_EMAILS: " Artur@Example.COM ,, second@example.com,",
    }).SIGNUP_ALLOWED_EMAILS;
    expect(list).toEqual({ addresses: new Set(["artur@example.com", "second@example.com"]) });
  });

  it.each(["first@example.com, not-an-address", "first@example.com; second@example.com", "*, first@example.com"])(
    "refuses to boot on the malformed list %p, never printing an address",
    (value) => {
      const result = EnvSchema.safeParse({ ...BASE, SIGNUP_ALLOWED_EMAILS: value });
      expect(result.success).toBe(false);
      const issue = result.error!.issues[0];
      expect(issue.path).toEqual(["SIGNUP_ALLOWED_EMAILS"]);
      expect(issue.message).toMatch(/^SIGNUP_ALLOWED_EMAILS /);
      // What a failed boot prints: the thrown error and its issues.
      const printed = `${String(result.error)} ${JSON.stringify(result.error!.issues)}`;
      for (const part of ["first@example.com", "second@example.com", "not-an-address"]) {
        expect(printed).not.toContain(part);
      }
    },
  );
});
