import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

// The restore proof's plumbing: running psql and the runbook's files the way
// a person would, running this script's own steps in a child process with
// another DATABASE_URL, and booting the server.

export const BACKEND = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../../..");
export const ROOT = path.resolve(BACKEND, "../..");
export const GO_LIVE = path.join(ROOT, "scripts/go-live");
export const JOURNAL = path.join(BACKEND, "drizzle/migrations/meta/_journal.json");

let stepNo = 0;
/** Starts a numbered step in the log. */
export const step = (title: string) => console.log(`\n== ${++stepNo}. ${title}`);
/** One passed check, under its step. */
export const ok = (line: string) => console.log(`   OK    ${line}`);

export class ProofFailure extends Error {}
export function expect(condition: unknown, failure: string): asserts condition {
  if (!condition) throw new ProofFailure(failure);
}

const indent = (text: string) =>
  text
    .trimEnd()
    .split("\n")
    .filter((l) => l !== "")
    .map((l) => `   | ${l}`)
    .join("\n");

export interface Run {
  status: number | null;
  stdout: string;
  stderr: string;
}

/** Runs a command, prints what it printed, and answers it. */
export function run(command: string, args: string[], env: NodeJS.ProcessEnv = process.env, cwd = ROOT): Run {
  const r = spawnSync(command, args, { env, cwd, encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  if (r.error) throw r.error;
  const out = { status: r.status, stdout: r.stdout, stderr: r.stderr };
  if (out.stdout.trim()) console.log(indent(out.stdout));
  if (out.stderr.trim()) console.log(indent(out.stderr));
  return out;
}

/**
 * A run that must succeed: exit 0, no line holding "error" in any case, as
 * the runbooks judge a step (the server's errors read ERROR:, psql's own
 * read error:), and no WARNING or FATAL line.
 */
export function mustPass(what: string, r: Run): Run {
  expect(r.status === 0, `${what} exited ${r.status}`);
  const noise = `${r.stdout}\n${r.stderr}`.split("\n").filter((l) => /error/i.test(l) || /\b(WARNING|FATAL):/.test(l));
  expect(noise.length === 0, `${what} printed: ${noise.join(" / ")}`);
  ok(`${what}: exit 0, no line with error in any case, no WARNING or FATAL line`);
  return r;
}

/** A run that must refuse: a non-zero exit, and `message` in what it printed. */
export function mustRefuse(what: string, r: Run, message: string): Run {
  expect(r.status !== 0, `${what} exited 0, and it must refuse`);
  expect(r.stderr.includes(message), `${what} did not say "${message}"`);
  ok(`${what}: refused with exit ${r.status}, "${message}"`);
  return r;
}

/** `url` with another user and database, and no password. */
export function urlFor(base: string, user: string, database: string): string {
  const url = new URL(base);
  url.username = user;
  url.password = "";
  url.pathname = `/${database}`;
  return url.toString();
}

/** A value made at run time. Nothing in the proof is a stored credential. */
export const secret = () => randomBytes(32).toString("hex");

/** What every child process and the booted server need beyond DATABASE_URL. */
export const appEnv: NodeJS.ProcessEnv = {
  ...process.env,
  JWT_ACCESS_SECRET: secret(),
  JWT_REFRESH_SECRET: secret(),
  BFF_SECRET: secret(),
  CORS_ORIGIN: "http://localhost:3000",
  FRONTEND_URL: "http://localhost:3000",
  // The backend's index.ts loads a .env file. None is read here.
  DOTENV_CONFIG_PATH: path.join(BACKEND, "no-such-env-file"),
};

/** Runs one of this script's own steps in a child process, on `databaseUrl`. */
export function child(script: string, args: string[], databaseUrl: string, extra: NodeJS.ProcessEnv = {}): Run {
  return run(process.execPath, [...process.execArgv, script, ...args], {
    ...appEnv,
    NODE_ENV: "development",
    DATABASE_URL: databaseUrl,
    ...extra,
  });
}

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once("error", reject);
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address() as { port: number };
      s.close(() => resolve(port));
    });
  });
}

/** Boots the backend from source in production mode on `databaseUrl`. Answers its origin and a stop function. */
export async function bootServer(
  databaseUrl: string,
  extra: NodeJS.ProcessEnv,
): Promise<{ origin: string; stop: () => void; log: () => string }> {
  const port = await freePort();
  let log = "";
  const server: ChildProcess = spawn(process.execPath, [...process.execArgv, path.join(BACKEND, "src/index.ts")], {
    cwd: BACKEND,
    env: { ...appEnv, NODE_ENV: "production", PORT: String(port), DATABASE_URL: databaseUrl, ...extra },
    stdio: ["ignore", "pipe", "pipe"],
  });
  server.stdout?.on("data", (d) => (log += d));
  server.stderr?.on("data", (d) => (log += d));
  const origin = `http://127.0.0.1:${port}`;
  const stop = () => {
    server.kill("SIGTERM");
  };
  const deadline = Date.now() + 30_000;
  while (Date.now() < deadline) {
    if (server.exitCode !== null) break;
    try {
      const res = await fetch(`${origin}/health`);
      if (res.status === 200) return { origin, stop, log: () => log };
    } catch {
      // not listening yet
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  stop();
  throw new ProofFailure(`The server did not answer /health within 30 s. Its log:\n${log}`);
}
