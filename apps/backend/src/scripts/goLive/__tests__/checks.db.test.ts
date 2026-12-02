import { afterAll, beforeAll, describe, expect, it } from "@jest/globals";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import pg from "pg";
import {
  createThrowawayDb,
  realDatabaseAvailable,
  testDatabaseUrl,
  type ThrowawayDb,
} from "../../../db/__tests__/support/throwawayDb.js";

// scripts/go-live/checks.sql as the runbook runs it: through psql, on an
// empty database. The restore proof (proof/restoreProof.ts) runs it too, on
// the proof's target. This suite covers what the proof cannot: a psql too old
// to read the dump, and a login role that Postgres switches to another role,
// as Fly's Managed Postgres does.
//
// The psql is the Postgres 16 client when it is installed, the oldest client
// CI runs, and the one on PATH otherwise. An older client is stood in for
// with -v VERSION_NUM, which psql takes over its own value, so the file's
// check runs unchanged.

const CHECKS = path.resolve("../../scripts/go-live/checks.sql");
const PG16_PSQL = "/usr/lib/postgresql/16/bin/psql";
const PSQL = existsSync(PG16_PSQL) ? PG16_PSQL : "psql";
const STOP_SENTENCE = "A check above reads STOP. Do not restore until it reads OK.";

/** The newest release in each major whose psql cannot read \restrict, and the first that can. */
const TOO_OLD = [120022, 130021, 140018, 150013, 160009, 170005];
const NEW_ENOUGH = [130022, 140019, 150014, 160010, 170006, 180000, 180001, 190000];

const run = await realDatabaseAvailable("goLiveChecks");

(run ? describe : describe.skip)("goLiveChecks", () => {
  const suffix = `${process.pid}_${Date.now()}`;
  const login = `hovi_checks_login_${suffix}`;
  const acting = `hovi_checks_admin_${suffix}`;
  let target: ThrowawayDb;
  let dbName: string;
  let admin: pg.Client;

  beforeAll(async () => {
    target = await createThrowawayDb(`hovi_golivechecks_${suffix}`);
    dbName = new URL(target.url).pathname.slice(1);
    // Fly's setup: a login role that is a member of a role without login,
    // and every session of the login role acts as that other role.
    admin = new pg.Client({ connectionString: testDatabaseUrl() });
    await admin.connect();
    await admin.query(`CREATE ROLE "${acting}" NOLOGIN`);
    await admin.query(`CREATE ROLE "${login}" LOGIN IN ROLE "${acting}"`);
    await admin.query(`ALTER ROLE "${login}" SET role = "${acting}"`);
    await admin.query(`GRANT CREATE ON DATABASE "${dbName}" TO "${acting}"`);
    await target.client.query(`GRANT CREATE ON SCHEMA public TO "${acting}"`);
  });

  afterAll(async () => {
    await target?.drop();
    await admin?.query(`DROP ROLE IF EXISTS "${login}"`);
    await admin?.query(`DROP ROLE IF EXISTS "${acting}"`);
    await admin?.end();
  });

  function checks(args: string[] = [], user?: string) {
    const url = new URL(target.url);
    if (user) url.username = user;
    return spawnSync(PSQL, ["-X", "--dbname", url.toString(), ...args, "-f", CHECKS], { encoding: "utf8" });
  }
  const lines = (stdout: string) => stdout.trimEnd().split("\n");

  it("reads OK on this psql, first, and every check after it reads OK", () => {
    const version = spawnSync(PSQL, ["--version"], { encoding: "utf8" }).stdout;
    const [, major, minor] = /\(PostgreSQL\) (\d+)\.(\d+)/.exec(version)!;
    const r = checks();
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: "" });
    const out = lines(r.stdout);
    expect(out[0]).toBe(`OK    psql version: ${major}.${minor}`);
    expect(out[1]).toMatch(/^OK {4}server version: /);
    expect(out.filter((l) => l.startsWith("OK    "))).toHaveLength(11);
    expect(out.at(-1)).toBe("All checks read OK. The database is ready for the restore.");
  });

  it("stops on a psql that cannot read the dump, before any other check, and says what to do", () => {
    const r = checks(["-v", "VERSION_NUM=140017"]);
    expect(r.status).toBe(3);
    expect(lines(r.stdout)).toEqual([
      "STOP  psql version: 14.17, which cannot read the dump",
      "Put the psql from Homebrew's libpq first on PATH, check it with psql --version, and run the checks again.",
    ]);
    expect(r.stderr).toContain(STOP_SENTENCE);
  });

  it.each(TOO_OLD)("stops on psql %p, the newest in its major without \\restrict", (num) => {
    const r = checks(["-v", `VERSION_NUM=${num}`]);
    expect({ status: r.status, first: lines(r.stdout)[0] }).toEqual({
      status: 3,
      first: `STOP  psql version: ${Math.floor(num / 10000)}.${num % 10000}, which cannot read the dump`,
    });
  });

  it.each(NEW_ENOUGH)("reads OK on psql %p, which has \\restrict", (num) => {
    const r = checks(["-v", `VERSION_NUM=${num}`]);
    expect({ status: r.status, first: lines(r.stdout)[0] }).toEqual({
      status: 0,
      first: `OK    psql version: ${Math.floor(num / 10000)}.${num % 10000}`,
    });
  });

  it("still names the role once, as before, when the login role acts as itself", () => {
    const r = checks();
    const user = new URL(target.url).username;
    expect(lines(r.stdout).filter((l) => l.includes(" as "))).toEqual([
      `OK    create in database ${dbName} as ${user}: allowed`,
      `OK    create in schema public as ${user}: allowed`,
    ]);
  });

  it("names the login role and the role it acts as when Postgres switches them", () => {
    const r = checks([], login);
    expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: "" });
    expect(lines(r.stdout).filter((l) => l.includes(" as "))).toEqual([
      `OK    create in database ${dbName} as ${login} (acting as ${acting}): allowed`,
      `OK    create in schema public as ${login} (acting as ${acting}): allowed`,
    ]);
  });
});
