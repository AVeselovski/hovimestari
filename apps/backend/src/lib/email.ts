import { Resend } from "resend";
import { env, passwordResetEnabled, type Env } from "./env.js";

/** One mail. */
export interface Mail {
  to: string;
  subject: string;
  html: string;
  text: string;
}

/** Where mail goes. */
export interface Mailer {
  send(mail: Mail): Promise<void>;
}

/** Sends through Resend. The client is made on the first send, so a server that never mails never builds one. */
export function resendMailer(apiKey: string, from: string): Mailer {
  let client: Resend | undefined;
  return {
    async send({ to, subject, html, text }) {
      client ??= new Resend(apiKey);
      const { error } = await client.emails.send({ from, to, subject, html, text });
      // The Resend SDK resolves normally on API errors instead of throwing.
      if (error) throw new Error(`Resend error: ${error.message}`);
    },
  };
}

/**
 * Writes the mail to the console instead of sending it. Development and test
 * only: it refuses to exist in a production process, because a reset link in
 * the server's log is a secret in a log.
 */
export function consoleMailer(log: (line: string) => void = (line) => console.log(line)): Mailer {
  if (env.NODE_ENV === "production") throw new Error("The console mailer never runs in production.");
  return {
    async send({ to, subject, text }) {
      log(`[mail] to ${to}: ${subject}\n${text}`);
    },
  };
}

/** The mailer for these values: Resend with a key, the console outside production, and none in production without a key. */
function mailerFor(values: Env): Mailer | null {
  if (values.RESEND_API_KEY) return resendMailer(values.RESEND_API_KEY, values.EMAIL_FROM!);
  return passwordResetEnabled(values) ? consoleMailer() : null;
}

let mailer: Mailer | undefined;

/** The mailer this process uses. It throws on a deployment where password reset mail is off. */
export function currentMailer(): Mailer {
  mailer ??= mailerFor(env) ?? undefined;
  if (!mailer) throw new Error("Password reset mail is off on this server.");
  return mailer;
}

/** The boot log line. It says whether reset mail is on and never prints the key or the sender. */
export function passwordResetMailLine(values: Env = env): string {
  if (values.RESEND_API_KEY) return "password reset mail: on";
  return passwordResetEnabled(values) ? "password reset mail: on, written to the console" : "password reset mail: off";
}

function escapeHtml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function sendPasswordResetEmail(
  to: string,
  resetLink: string,
  via: Mailer = currentMailer(),
): Promise<void> {
  const link = escapeHtml(resetLink);
  await via.send({
    to,
    subject: "Reset your Hovimestari password",
    html: `<p>Someone asked to reset the password of your Hovimestari account. Open the link below to choose a new one. It works once, for one hour.</p>
<p><a href="${link}">${link}</a></p>
<p>If it was not you, ignore this email. Your password stays as it is.</p>`,
    text: `Someone asked to reset the password of your Hovimestari account. Open the link below to choose a new one. It works once, for one hour.

${resetLink}

If it was not you, ignore this email. Your password stays as it is.`,
  });
}
