import type { ProvidersAnswer } from "@/lib/api/auth";
import { BackendConfigError, backendUrl } from "@/lib/backend";
import { AuthProvidersSchema } from "@hovimestari/types";
import { connection } from "next/server";

/** How long the guest pages wait for the backend before they render without Google. */
const PROVIDERS_TIMEOUT_MS = 3_000;

/** What the guest pages offer, with every switch settled. */
export interface OfferedProviders {
  google: boolean;
  passwordReset: boolean;
}

/**
 * Without an answer the pages offer no Google, whose button would lead
 * nowhere, and keep the reset link, whose page says so itself when the
 * server turns it away.
 */
const WITHOUT_ANSWER: OfferedProviders = { google: false, passwordReset: true };

/** Only Google is checked by the shared schema, so the answer of a server older or newer than this app still reads. */
const GoogleSchema = AuthProvidersSchema.pick({ google: true });

/**
 * Which sign-in providers the backend offers, read on the server at request
 * time. When the backend cannot be reached, or answers something else, the
 * page renders without Google rather than failing. An answer without
 * `passwordReset` comes from an older server, which always had reset on.
 */
export async function readProviders(): Promise<OfferedProviders> {
  // At request time, never at build time, when no backend is running.
  await connection();
  try {
    const backend = backendUrl();
    const res = await fetch(`${backend}/api/v1/auth/providers`, {
      cache: "no-store",
      signal: AbortSignal.timeout(PROVIDERS_TIMEOUT_MS),
    });
    if (!res.ok) return WITHOUT_ANSWER;
    const body = (await res.json()) as unknown;
    const parsed = GoogleSchema.safeParse(body);
    if (!parsed.success) return WITHOUT_ANSWER;
    const { passwordReset } = body as ProvidersAnswer;
    return { google: parsed.data.google, passwordReset: passwordReset !== false };
  } catch (err) {
    if (err instanceof BackendConfigError) console.error("[providers] BACKEND_URL is not set");
    return WITHOUT_ANSWER;
  }
}
