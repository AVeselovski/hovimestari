import { RegisterBodySchema } from "@hovimestari/types";
import { z } from "zod";

/** An optional value, where an empty one (`KEY=` in a .env file) counts as unset. */
const optional = <T extends z.ZodType>(schema: T) => z.preprocess((v) => (v === "" ? undefined : v), schema.optional());

/**
 * An operator switch, "true" or "false". Unset or empty (`KEY=` in a .env
 * file) takes `fallback`. Anything else fails at boot, so a typo never turns a
 * switch the wrong way.
 */
const switchFlag = (fallback: "true" | "false") =>
  z.preprocess(
    (v) => (v === "" ? undefined : v),
    z
      .enum(["true", "false"])
      .default(fallback)
      .transform((v) => v === "true"),
  );

/** The Google values sign-in with Google needs. All four or none: Google is off when none is set. */
export const GOOGLE_KEYS = [
  "GOOGLE_CLIENT_ID",
  "GOOGLE_CLIENT_SECRET",
  "GOOGLE_CALLBACK_URL",
  "GOOGLE_LINK_CALLBACK_URL",
] as const;

/** Who may make an account: anyone, or only the listed addresses, trimmed and lower-cased. */
export type SignUpList = { anyone: true } | { addresses: ReadonlySet<string> };

/** The address check sign-up itself runs, so a listed address is one sign-up accepts. */
const SignUpEmail = RegisterBodySchema.shape.email;

/**
 * SIGNUP_ALLOWED_EMAILS: addresses separated by commas, or `*` alone for
 * anyone. Case and the spaces around each entry are ignored, and empty entries
 * are dropped. Unset or blank reads as undefined, which production refuses.
 * An issue names the entry by its position only, so a boot failure never
 * prints an address into the logs.
 */
const signUpList = z.preprocess(
  (v) => (v === "" ? undefined : v),
  z
    .string()
    .optional()
    .transform((raw, ctx): SignUpList | undefined => {
      const entries = (raw ?? "")
        .split(",")
        .map((e) => e.trim().toLowerCase())
        .filter((e) => e !== "");
      if (entries.length === 0) return undefined;
      if (entries.includes("*")) {
        if (entries.length === 1) return { anyone: true };
        ctx.addIssue({
          code: "custom",
          message: "SIGNUP_ALLOWED_EMAILS is either * alone, for anyone, or a list of addresses.",
        });
        return z.NEVER;
      }
      entries.forEach((entry, i) => {
        if (!SignUpEmail.safeParse(entry).success) {
          ctx.addIssue({
            code: "custom",
            message: `SIGNUP_ALLOWED_EMAILS entry ${i + 1} of ${entries.length} is not an email address.`,
          });
        }
      });
      return { addresses: new Set(entries) };
    }),
);

const ANYONE: SignUpList = { anyone: true };

export const EnvSchema = z
  .object({
    NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
    PORT: z.coerce.number().default(3001),
    DATABASE_URL: z.url(),
    // Pool size. Fly Managed Postgres Developer allows 20 connections in all,
    // shared with the release command and an operator's psql, so 5 by default.
    DB_POOL_MAX: z.coerce.number().int().min(1).max(50).default(5),
    JWT_ACCESS_SECRET: z.string().min(32),
    JWT_REFRESH_SECRET: z.string().min(32),
    CORS_ORIGIN: z.string().min(1),
    JWT_ACCESS_EXPIRES_IN: z.string().default("15m"),
    JWT_REFRESH_EXPIRES_IN: z.string().default("7d"),
    FRONTEND_URL: z.url(),
    /** What the web server presents on every relayed call. Authenticates the client address it forwards. */
    BFF_SECRET: z.string().min(32),
    /** The value BFF_SECRET replaced, set only during a rotation, so the web app keeps working until it changes. */
    BFF_SECRET_PREVIOUS: optional(z.string().min(32)),
    GOOGLE_CLIENT_ID: optional(z.string()),
    GOOGLE_CLIENT_SECRET: optional(z.string()),
    GOOGLE_CALLBACK_URL: optional(z.url()),
    GOOGLE_LINK_CALLBACK_URL: optional(z.url()),
    /**
     * Sends mail through Resend. Optional. Without it, development and test
     * write mail to the console, and production has no password reset by mail.
     */
    RESEND_API_KEY: optional(z.string()),
    /** The sender of every mail. Required with RESEND_API_KEY. */
    EMAIL_FROM: optional(z.string()),
    /** Where barcode lookups go. Defaults to https://world.openfoodfacts.org. */
    OFF_BASE_URL: optional(z.url()),
    /** The User-Agent of barcode lookups. Defaults to `Hovimestari/<version>`. Not a secret. */
    OFF_USER_AGENT: optional(z.string().trim().min(1).max(200)),
    /** Connected AI: users may make connection keys. Off refuses every new key. */
    MCP_ENABLED: switchFlag("true"),
    /** Keys that can make changes. Off refuses a new writing key. Needs MCP_ENABLED too. */
    MCP_WRITES_ENABLED: switchFlag("false"),
    /** Who may make an account: addresses, comma separated, or "*" for anyone. Required in production. */
    SIGNUP_ALLOWED_EMAILS: signUpList,
  })
  .superRefine((env, ctx) => {
    const setGoogle = GOOGLE_KEYS.filter((key) => env[key] !== undefined);
    if (setGoogle.length > 0 && setGoogle.length < GOOGLE_KEYS.length) {
      for (const key of GOOGLE_KEYS.filter((k) => env[k] === undefined)) {
        ctx.addIssue({ code: "custom", path: [key], message: `${key} is required when any Google value is set.` });
      }
    }
    if (env.RESEND_API_KEY && !env.EMAIL_FROM) {
      ctx.addIssue({ code: "custom", path: ["EMAIL_FROM"], message: "EMAIL_FROM is required with RESEND_API_KEY." });
    }
    if (env.NODE_ENV === "production" && !env.SIGNUP_ALLOWED_EMAILS) {
      ctx.addIssue({
        code: "custom",
        path: ["SIGNUP_ALLOWED_EMAILS"],
        message:
          "SIGNUP_ALLOWED_EMAILS is required in production. List the addresses that may sign up, or set it to *.",
      });
    }
  })
  // Development and test sign anyone up when the list is unset.
  .transform((env) => ({ ...env, SIGNUP_ALLOWED_EMAILS: env.SIGNUP_ALLOWED_EMAILS ?? ANYONE }));

export const env = EnvSchema.parse(process.env);

export type Env = z.infer<typeof EnvSchema>;

/**
 * Whether this deployment mails password reset links: with a Resend key, or
 * outside production, where the mail goes to the console. Production without
 * a key has no reset by mail, because a reset link in the server's log is a
 * secret in a log.
 */
export function passwordResetEnabled(values: Env = env): boolean {
  return values.RESEND_API_KEY !== undefined || values.NODE_ENV !== "production";
}
