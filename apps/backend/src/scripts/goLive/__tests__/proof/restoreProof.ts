// ---------------------------------------------------------------------------
// The restore proof: the move of a local database to production, run with
// the runbook's own files, short of Fly itself.
//
//   pnpm --filter @hovimestari/backend go-live:proof
//
// It seeds an empty, migrated source database through the app's write
// services, reads a day, a week and a recipe through the read services into
// before.json, dumps with scripts/go-live/dump-local.sh, and restores with
// psql into a new database, connected as a login role that acts as another
// role, as Fly's fly-user acts as schema_admin. Neither is a superuser, and
// the superuser owns the database, as on Fly. Then checks.sql, the
// clean-up's refusals, after-restore.sql, counts.sql, the migrate command,
// the same reads into
// after.json (which must equal before.json), a production boot with a
// sign-in at the new address, and start-over.sql followed by a second
// restore. Before the checks it installs pg_stat_statements in the target
// as the superuser, standing in for the extensions Fly's Managed Postgres
// keeps in every database, and requires it untouched at the end. Exits 1 at
// the first failure, naming it.
//
// It lives under __tests__ because it uses the tests' seeding helpers, and
// the backend image leaves every __tests__ folder out of its build.
//
// Environment:
//   GO_LIVE_PROOF_SOURCE_URL  the source database: migrated here, and it must
//                             hold no account (the proof refuses real data)
//   GO_LIVE_PROOF_TARGET_URL  a superuser on the target server, to make the
//                             restoring roles and their database
//   GO_LIVE_PROOF_PSQL        the psql that restores (default: psql on PATH)
//   GO_LIVE_PROOF_PREFIX      names of the roles and database (default golive_proof_)
//   GO_LIVE_PROOF_KEEP_WORK   "true" keeps the work folder (the dump, the reads
//                             and the seeded password). Removed otherwise.
//   GO_LIVE_SOURCE_URL, GO_LIVE_PG_DUMP, GO_LIVE_PSQL pass to dump-local.sh
//   unchanged. Without them it dumps the compose database, as the runbook does.
// ---------------------------------------------------------------------------

import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { WEEK } from "./clock.js";
import {
  appEnv,
  BACKEND,
  bootServer,
  child,
  expect,
  GO_LIVE,
  JOURNAL,
  mustPass,
  mustRefuse,
  ok,
  ProofFailure,
  run,
  secret,
  step,
  urlFor,
} from "./tools.js";

const SELF = fileURLToPath(import.meta.url);
const [command, ...args] = process.argv.slice(2);

/** counts.sql's output as lines `name: value`. */
const countLines = (stdout: string) => stdout.trim().split("\n");
/** Strips the one field that names the reader's own today, which a server with a real clock reads differently. */
const withoutToday = (value: unknown): unknown =>
  JSON.parse(JSON.stringify(value), (key, v) => (key === "today" ? undefined : v));

/** The extension the proof installs as the superuser, as Fly installs its own in every database. */
const STAND_IN_EXTENSION = "pg_stat_statements";

async function prove(): Promise<void> {
  const work = mkdtempSync(path.join(tmpdir(), "go-live-proof-"));
  try {
    await proveIn(work);
  } finally {
    // The folder holds a dump with password hashes and the seeded password.
    if (process.env.GO_LIVE_PROOF_KEEP_WORK === "true") console.log(`\nThe work folder stays at ${work}.`);
    else rmSync(work, { recursive: true, force: true });
  }
}

/**
 * Refuses a run that would seed one database and dump another. Without
 * GO_LIVE_SOURCE_URL, dump-local.sh dumps the compose database, so the
 * source must be that database. With it, the two must be the same.
 */
function sameSource(sourceUrl: string): void {
  const dumped = process.env.GO_LIVE_SOURCE_URL;
  if (dumped) {
    expect(dumped === sourceUrl, "GO_LIVE_SOURCE_URL and GO_LIVE_PROOF_SOURCE_URL name different databases.");
    return;
  }
  const url = new URL(sourceUrl);
  expect(
    ["localhost", "127.0.0.1"].includes(url.hostname) && url.port === "5433" && url.pathname === "/hovimestari",
    "Without GO_LIVE_SOURCE_URL the dump reads the compose database, so GO_LIVE_PROOF_SOURCE_URL must name it: postgresql://postgres@localhost:5433/hovimestari. Or set GO_LIVE_SOURCE_URL to the source.",
  );
}

async function proveIn(work: string): Promise<void> {
  const sourceUrl = process.env.GO_LIVE_PROOF_SOURCE_URL;
  const adminUrl = process.env.GO_LIVE_PROOF_TARGET_URL;
  expect(sourceUrl && adminUrl, "Set GO_LIVE_PROOF_SOURCE_URL and GO_LIVE_PROOF_TARGET_URL.");
  const psql = process.env.GO_LIVE_PROOF_PSQL || "psql";
  const prefix = process.env.GO_LIVE_PROOF_PREFIX || "golive_proof_";
  const role = `${prefix}app`;
  const acting = `${prefix}admin`;
  const database = `${prefix}target`;
  const targetUrl = urlFor(adminUrl, role, database);
  const file = (name: string) => path.join(work, name);
  const sql = (name: string) => path.join(GO_LIVE, name);
  const asTarget = (fileArgs: string[]) => run(psql, ["-X", "--dbname", targetUrl, ...fileArgs]);
  const counts = (url: string, email: string) =>
    mustPass("counts.sql", run(psql, ["-X", "--dbname", url, "-v", `email=${email}`, "-f", sql("counts.sql")]));
  const email = "artur.proof@example.com";
  const newEmail = "artur.live@example.com";
  const password = secret();
  sameSource(sourceUrl);

  step("Tools");
  run(psql, ["--version"]);
  run(process.execPath, ["--version"]);

  step("The source database: migrated, and empty of accounts");
  mustPass(
    "db:migrate on the source",
    run("pnpm", ["run", "db:migrate"], { ...process.env, DATABASE_URL: sourceUrl }, BACKEND),
  );

  step("Seed the source through the app's write services and the tests' seeding helpers");
  mustPass("seed", child(SELF, ["seed", email, file("seeded.json")], sourceUrl, { GO_LIVE_PROOF_PASSWORD: password }));
  const seeded = JSON.parse(readFileSync(file("seeded.json"), "utf8")) as { recipeId: string; otherEmail: string };

  step("Read the day, the week and the recipe before the move");
  mustPass("read", child(SELF, ["read", email, seeded.recipeId, file("before.json")], sourceUrl));
  const before = JSON.parse(readFileSync(file("before.json"), "utf8"));
  expect(
    before.days.every((d: { entries: unknown[] }) => d.entries.length >= 2),
    "a seeded day has under two entries",
  );
  expect(
    before.week.days.length === 7 && before.week.days.every((d: { entryCount: number }) => d.entryCount >= 2),
    "the seeded week is not whole",
  );
  expect(
    before.day.entries.some((e: { status: string }) => e.status === "planned"),
    "the day has no planned entry",
  );
  expect(
    before.day.entries.some((e: { status: string }) => e.status === "eaten"),
    "the day has no eaten entry",
  );
  expect(before.recipe.lines.length === 4 && before.recipe.scaled, "the recipe is not as seeded");
  expect(before.targets.length === 3, `the targets have ${before.targets.length} changes, not 3`);
  expect(before.savedMeals.active.length === 2, "the saved meals are not as seeded");
  ok(
    `before.json holds ${before.days.reduce((n: number, d: { entries: unknown[] }) => n + d.entries.length, 0)} entries over 7 days, a recipe of 4 lines, 3 target changes`,
  );
  const sourceCounts = countLines(counts(sourceUrl, email).stdout);

  step("Dump with scripts/go-live/dump-local.sh");
  mustPass("dump-local.sh", run("bash", [path.join(GO_LIVE, "dump-local.sh"), file("dump.sql")]));
  const dump = readFileSync(file("dump.sql"), "utf8");
  expect(!/^SET transaction_timeout/m.test(dump), "the dump sets transaction_timeout, which Postgres 16 refuses");
  expect(!/\bOWNER TO\b|^GRANT |^COMMENT ON /m.test(dump), "the dump names owners, grants or comments");
  ok("the dump names no owner, grant, comment or transaction_timeout");
  expect(dump.includes(email), "the dump does not hold the seeded account: it read another database");
  ok("the dump holds the seeded account");

  let standIn = "";
  step(`The target: database ${database}, and role ${role} that logs in and acts as role ${acting}`);
  const admin = new pg.Client({ connectionString: adminUrl });
  await admin.connect();
  const dropAll = async () => {
    await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
    await admin.query(`DROP ROLE IF EXISTS "${role}"`);
    await admin.query(`DROP ROLE IF EXISTS "${acting}"`);
  };
  try {
    await dropAll();
    // Fly's setup: fly-user logs in, is a member of schema_admin, which
    // cannot log in and reads and writes all data, and every fly-user session
    // acts as schema_admin. The superuser owns the database.
    await admin.query(`CREATE ROLE "${acting}" NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE`);
    await admin.query(`GRANT pg_read_all_data, pg_write_all_data TO "${acting}"`);
    await admin.query(`CREATE ROLE "${role}" LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE IN ROLE "${acting}"`);
    await admin.query(`ALTER ROLE "${role}" SET role = "${acting}"`);
    await admin.query(`CREATE DATABASE "${database}" TEMPLATE template0 ENCODING 'UTF8' LOCALE 'C.UTF-8'`);
    await admin.query(`GRANT CREATE ON DATABASE "${database}" TO "${acting}"`);
    // Ended before anything can fail, so the drop in `finally` never ends
    // an open session, which pg would throw with no one to catch it.
    const asAdmin = new pg.Client({ connectionString: urlFor(adminUrl, new URL(adminUrl).username, database) });
    await asAdmin.connect();
    try {
      await asAdmin.query(`GRANT CREATE ON SCHEMA public TO "${acting}"`);
      // Fly's Managed Postgres enables extensions of its own in every
      // database, owned by another role (docs.fly.io/mpg/extensions). This one
      // stands in for them: views and functions in public, owned by the superuser.
      await asAdmin.query(`CREATE EXTENSION ${STAND_IN_EXTENSION} SCHEMA public`);
    } finally {
      await asAdmin.end().catch(() => {});
    }
    const who = new pg.Client({ connectionString: targetUrl });
    await who.connect();
    const me = await who
      .query(
        "SELECT session_user, current_user, bool_or(rolsuper) AS super FROM pg_roles WHERE rolname IN (session_user, current_user)",
      )
      .finally(() => who.end().catch(() => {}));
    expect(
      me.rows[0].session_user === role && me.rows[0].current_user === acting,
      `the target connection is ${me.rows[0].session_user} acting as ${me.rows[0].current_user}`,
    );
    expect(me.rows[0].super === false, "the target connection is a superuser");
    ok(`connected as ${role}, acting as ${acting}, neither a superuser`);
    standIn = await standInExtension(targetUrl);
    ok(`stand-in for Fly's extensions: ${standIn}`);

    await proveTarget();
  } finally {
    await dropAll().catch(() => {});
    await admin.end();
  }

  async function proveTarget(): Promise<void> {
    const restore = () => asTarget(["-v", "ON_ERROR_STOP=1", "-q", "--single-transaction", "-f", file("dump.sql")]);
    const cleanUp = (keep: string, next: string) =>
      asTarget(["-f", sql("after-restore.sql"), "-v", `keep_email=${keep}`, "-v", `new_email=${next}`]);

    step("checks.sql on the empty target");
    mustPass("checks.sql", asTarget(["-f", sql("checks.sql")]));

    step("Restore: psql -X -v ON_ERROR_STOP=1 -q --single-transaction -f dump.sql");
    mustPass("restore", restore());
    const owners = await restoredOwners(targetUrl);
    expect(owners === acting, `the restored objects are owned by ${owners}, not ${acting}`);
    ok(`every restored schema, table, sequence, function, type and extension is owned by ${acting}`);

    step("checks.sql on the restored target reads STOP");
    mustRefuse("checks.sql", asTarget(["-f", sql("checks.sql")]), "A check above reads STOP");

    step("The clean-up's refusals change nothing");
    const restored = countLines(counts(targetUrl, email).stdout);
    mustRefuse("an address no account has", cleanUp("nobody@example.com", newEmail), "No account has the address");
    mustRefuse("an account without a password", cleanUp(seeded.otherEmail, newEmail), "has no password");
    mustRefuse("a malformed new address", cleanUp(email, "artur at example"), "is not an email address");
    mustRefuse(
      "no new address",
      asTarget(["-f", sql("after-restore.sql"), "-v", `keep_email=${email}`]),
      "Give the address for the live app",
    );
    expect(
      JSON.stringify(countLines(counts(targetUrl, email).stdout)) === JSON.stringify(restored),
      "a refusal changed the counts",
    );
    ok("the counts after the four refusals equal the counts after the restore");

    step("after-restore.sql keeps the account and gives it the new address");
    mustPass("after-restore.sql", cleanUp(email, `  ${newEmail.toUpperCase()} `));
    const cleaned = countLines(counts(targetUrl, newEmail).stdout);
    compareCounts(sourceCounts, cleaned);
    mustPass("after-restore.sql a second time", cleanUp(newEmail, newEmail));
    expect(
      JSON.stringify(countLines(counts(targetUrl, newEmail).stdout)) === JSON.stringify(cleaned),
      "a second run changed the counts",
    );
    ok("a second run changed nothing");

    step("The migrate command finds nothing to apply");
    const journal = JSON.parse(readFileSync(JOURNAL, "utf8")).entries as { when: number }[];
    const applied = async () => {
      const c = new pg.Client({ connectionString: targetUrl });
      await c.connect();
      const { rows } = await c.query(
        "SELECT count(*)::int AS n, max(created_at)::text AS latest FROM drizzle.__drizzle_migrations",
      );
      await c.end();
      return rows[0] as { n: number; latest: string };
    };
    const migratedBefore = await applied();
    mustPass(
      "db:migrate as the role",
      run("pnpm", ["run", "db:migrate"], { ...process.env, DATABASE_URL: targetUrl }, BACKEND),
    );
    const migratedAfter = await applied();
    expect(JSON.stringify(migratedBefore) === JSON.stringify(migratedAfter), "the migrate command applied something");
    expect(
      migratedAfter.n === journal.length && migratedAfter.latest === String(journal.at(-1)!.when),
      "the migrations table differs from the journal",
    );
    ok(`${migratedAfter.n} migrations, as many as the journal, and nothing applied`);

    step("Read the same day, week and recipe after the move");
    mustPass("read", child(SELF, ["read", newEmail, seeded.recipeId, file("after.json")], targetUrl));
    const afterText = readFileSync(file("after.json"), "utf8");
    expect(afterText === readFileSync(file("before.json"), "utf8"), "after.json differs from before.json");
    ok(`after.json equals before.json byte for byte (${afterText.length} bytes)`);

    step("Boot the backend in production mode on the restored database and sign in at the new address");
    await signIn(targetUrl, newEmail, email, password, before);

    step("Start over: start-over.sql, checks.sql, the restore and the clean-up again");
    mustRefuse(
      "start-over.sql naming another database",
      asTarget(["-f", sql("start-over.sql"), "-v", "confirm=hovimestari"]),
      "Nothing was changed",
    );
    mustPass("start-over.sql", asTarget(["-f", sql("start-over.sql"), "-v", `confirm=${database}`]));
    mustPass("checks.sql", asTarget(["-f", sql("checks.sql")]));
    mustPass("restore again", restore());
    mustPass("after-restore.sql again", cleanUp(email, newEmail));
    expect(
      JSON.stringify(countLines(counts(targetUrl, newEmail).stdout)) === JSON.stringify(cleaned),
      "the second restore's counts differ",
    );
    ok("the second restore and clean-up give the same counts");
    const still = await standInExtension(targetUrl);
    expect(still === standIn, `the stand-in extension changed: ${still}`);
    ok(`the stand-in extension is untouched after the start-over and the second restore: ${still}`);
  }
}

/** The owners of what the restore made, as a sorted list: schema drizzle and what is in it and in public, and pg_trgm and unaccent. */
async function restoredOwners(url: string): Promise<string> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const { rows } = await c.query(
      `SELECT string_agg(DISTINCT pg_get_userbyid(owner), ', ' ORDER BY pg_get_userbyid(owner)) AS owners FROM (
         SELECT nspowner AS owner FROM pg_namespace WHERE nspname = 'drizzle'
         UNION ALL
         SELECT c.relowner FROM pg_class c WHERE c.relnamespace IN ('public'::regnamespace, 'drizzle'::regnamespace)
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_class'::regclass AND d.objid = c.oid AND d.deptype = 'e')
         UNION ALL
         SELECT p.proowner FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_proc'::regclass AND d.objid = p.oid AND d.deptype = 'e')
         UNION ALL
         SELECT t.typowner FROM pg_type t WHERE t.typnamespace = 'public'::regnamespace AND t.typrelid = 0
           AND NOT EXISTS (SELECT 1 FROM pg_type a WHERE a.typarray = t.oid)
           AND NOT EXISTS (SELECT 1 FROM pg_depend d WHERE d.classid = 'pg_type'::regclass AND d.objid = t.oid AND d.deptype = 'e')
         UNION ALL
         SELECT extowner FROM pg_extension WHERE extname IN ('pg_trgm', 'unaccent')
       ) made`,
    );
    return rows[0].owners as string;
  } finally {
    await c.end();
  }
}

/** The stand-in extension as the target sees it: its owner, its schema and how many objects it holds. */
async function standInExtension(url: string): Promise<string> {
  const c = new pg.Client({ connectionString: url });
  await c.connect();
  try {
    const { rows } = await c.query(
      `SELECT e.extname, pg_get_userbyid(e.extowner) AS owner, e.extnamespace::regnamespace::text AS schema,
              (SELECT count(*)::int FROM pg_depend d WHERE d.refobjid = e.oid AND d.deptype = 'e') AS members
       FROM pg_extension e WHERE e.extname = $1`,
      [STAND_IN_EXTENSION],
    );
    expect(rows[0], `the extension ${STAND_IN_EXTENSION} is gone`);
    const r = rows[0];
    return `${r.extname}, owner ${r.owner}, schema ${r.schema}, ${r.members} objects`;
  } finally {
    await c.end();
  }
}

/** The account's lines, the shared lines and the migrations match. The cleaned lines read one account and nothing else. */
function compareCounts(source: string[], target: string[]): void {
  expect(source.length === target.length, "counts.sql printed a different number of lines");
  for (const [i, line] of target.entries()) {
    if (line.startsWith("cleaned: ")) {
      const want = line.startsWith("cleaned: accounts") ? "1" : "0";
      expect(line.endsWith(`: ${want}`), `after the clean-up: ${line}`);
      expect(!source[i].endsWith(`: ${want}`), `the seed left nothing to clean in: ${source[i]}`);
    } else {
      expect(line === source[i], `before: ${source[i]}, after: ${line}`);
    }
  }
  ok(
    `counts.sql: ${target.filter((l) => !l.startsWith("cleaned")).length} lines equal, the 6 cleaned lines read 1 account and 0 rows`,
  );
}

async function signIn(
  targetUrl: string,
  newEmail: string,
  oldEmail: string,
  password: string,
  before: { day: unknown; week: unknown },
) {
  const extra = {
    RESEND_API_KEY: `re_${secret()}`,
    EMAIL_FROM: "Hovimestari <noreply@example.com>",
    SIGNUP_ALLOWED_EMAILS: newEmail,
    MCP_ENABLED: "true",
    MCP_WRITES_ENABLED: "true",
  };
  const server = await bootServer(targetUrl, extra);
  try {
    const health = await (await fetch(`${server.origin}/health`)).json();
    expect(JSON.stringify(health) === '{"status":"ok","db":"ok"}', `/health answered ${JSON.stringify(health)}`);
    ok(`/health answered ${JSON.stringify(health)}`);
    const login = (address: string) =>
      fetch(`${server.origin}/api/v1/auth/login`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-bff-secret": appEnv.BFF_SECRET ?? "",
          "x-client-ip": "203.0.113.7",
        },
        body: JSON.stringify({ email: address, password }),
      });
    const old = await login(oldEmail);
    expect(old.status === 401, `sign-in at the old address answered ${old.status}`);
    ok("sign-in at the old address answers 401");
    const res = await login(newEmail);
    const body = await res.text();
    expect(res.status === 200, `sign-in at the new address answered ${res.status}: ${body}`);
    const grant = JSON.parse(body) as { accessToken: string };
    ok("sign-in at the new address with the seeded password answers 200");
    const get = async (p: string) =>
      (
        await fetch(`${server.origin}/api/v1${p}`, { headers: { authorization: `Bearer ${grant.accessToken}` } })
      ).json();
    const week = await get(`/days?from=${WEEK[0]}&to=${WEEK[6]}`);
    expect(
      JSON.stringify(withoutToday(week)) === JSON.stringify(withoutToday(before.week)),
      "GET /days differs from the week in before.json",
    );
    ok("GET /days for the week equals the week in before.json");
    const day = await get(`/days/${WEEK[4]}`);
    expect(
      JSON.stringify(withoutToday(day)) === JSON.stringify(withoutToday(before.day)),
      "GET /days/:date differs from the day in before.json",
    );
    ok("GET /days/:date equals the day in before.json");
  } catch (err) {
    console.log(server.log());
    throw err;
  } finally {
    server.stop();
  }
}

// Last, so every function and constant above exists when the top-level await runs.
if (command === "seed") {
  const { seedSource } = await import("./seedSource.js");
  const seeded = await seedSource(process.env.DATABASE_URL!, args[0], process.env.GO_LIVE_PROOF_PASSWORD!);
  writeFileSync(args[1], JSON.stringify(seeded));
} else if (command === "read") {
  const { readBack } = await import("./readBack.js");
  writeFileSync(args[2], `${JSON.stringify(await readBack(args[0], args[1]), null, 2)}\n`);
} else {
  try {
    await prove();
    console.log("\nRESTORE PROOF PASSED");
  } catch (err) {
    console.error(`\nRESTORE PROOF FAILED: ${err instanceof ProofFailure ? err.message : String(err)}`);
    if (!(err instanceof ProofFailure)) console.error(err);
    process.exitCode = 1;
  }
}
