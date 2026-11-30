import { afterAll, describe, expect, it } from "@jest/globals";
import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describeWithDb, journal } from "../../../db/__tests__/support/throwawayDb.js";

// dump-local.sh as the runbook runs it: in compose mode, where every pg_dump
// and psql call goes through `docker compose exec -T db`. support/docker
// stands in for Docker on a machine without a daemon and runs the real local
// tools with exactly the arguments the script built, so an argument the
// real pg_dump or psql refuses fails here as it does on the owner's Mac.

const SCRIPT = path.resolve("../../scripts/go-live/dump-local.sh");
const STAND_IN = path.resolve("src/scripts/goLive/__tests__/support");

// The container runs Postgres 16. Its tools are used where the machine has
// them in Debian's and Ubuntu's place, and else the ones on PATH.
const PG16_BIN = existsSync("/usr/lib/postgresql/16/bin/pg_dump") ? "/usr/lib/postgresql/16/bin" : "";
const pgDump = PG16_BIN ? path.join(PG16_BIN, "pg_dump") : "pg_dump";
const pgDump16 = /\(PostgreSQL\) 16\./.test(spawnSync(pgDump, ["--version"], { encoding: "utf8" }).stdout ?? "");
if (!pgDump16 && !process.env.CI) {
  console.warn("[dumpLocal] SKIPPED: no pg_dump 16 in /usr/lib/postgresql/16/bin or on PATH.");
}

const out = mkdtempSync(path.join(tmpdir(), "dump-local-"));

if (!pgDump16 && !process.env.CI) {
  describe.skip("goLiveDumpLocal", () => it("needs pg_dump 16", () => {}));
} else {
  await describeWithDb("goLiveDumpLocal", (suite) => {
    afterAll(() => rmSync(out, { recursive: true, force: true }));

    function dump(file: string) {
      const url = new URL(suite.url);
      const env = { ...process.env, PATH: `${STAND_IN}:${process.env.PATH}` } as NodeJS.ProcessEnv;
      delete env.GO_LIVE_SOURCE_URL;
      Object.assign(env, {
        PGHOST: url.hostname,
        PGPORT: url.port || "5432",
        STAND_IN_DATABASE: url.pathname.slice(1),
        STAND_IN_BIN: PG16_BIN,
      });
      return spawnSync("bash", [SCRIPT, path.join(out, file)], { env, encoding: "utf8" });
    }

    it("dumps a migrated database through docker compose exec, with nothing on standard output", async () => {
      await suite.client.query("INSERT INTO users (email, password_hash) VALUES ('dump@example.com', 'bcrypt-hash')");
      const r = dump("whole.sql");
      expect({ status: r.status, stderr: r.stderr }).toEqual({ status: 0, stderr: expect.stringContaining("wrote ") });
      expect(r.stdout).toBe("");
      expect(r.stderr).toContain("dump-local: pg_dump: pg_dump (PostgreSQL) 16.");
      expect(r.stderr).toContain(`database: ${journal.entries.length} migrations applied`);
      const sql = readFileSync(path.join(out, "whole.sql"), "utf8");
      expect(sql).toContain("CREATE TABLE public.users");
      expect(sql).toContain("dump@example.com");
      expect(sql).toMatch(/PostgreSQL database dump complete/);
      expect(sql).not.toMatch(/OWNER TO|^GRANT |^COMMENT ON /m);
    });

    it("refuses a database behind the checkout, and writes nothing", async () => {
      const { rows } = await suite.client.query(
        "DELETE FROM drizzle.__drizzle_migrations WHERE created_at = (SELECT max(created_at) FROM drizzle.__drizzle_migrations) RETURNING hash, created_at",
      );
      try {
        const r = dump("behind.sql");
        expect(r.status).toBe(1);
        expect(r.stderr).toContain("The database is behind this checkout.");
        expect(existsSync(path.join(out, "behind.sql"))).toBe(false);
      } finally {
        await suite.client.query("INSERT INTO drizzle.__drizzle_migrations (hash, created_at) VALUES ($1, $2)", [
          rows[0].hash,
          rows[0].created_at,
        ]);
      }
    });
  });
}
