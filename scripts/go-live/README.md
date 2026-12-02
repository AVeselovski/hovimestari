# Moving the local database to production

These files move the whole local database to the empty production database once, before the backend's first deploy. A person follows the steps in [the move runbook](../../docs/setup/move-your-data.md). This page says what each file is.

## The files

- `dump-local.sh` dumps the local database to a file outside the repository. It first checks the database's migrations against this checkout and refuses one that is behind or ahead.
- `checks.sql` checks the `psql` that runs it, then the empty production database, before the restore. Each line reads OK or STOP, and any STOP ends it with an error. The first line stops a `psql` too old to read the dump's `\restrict` line before any other check runs. The role lines name the login role, and the role it acts as when the two differ, as Fly's `fly-user` acts as `schema_admin`. Two INFO lines name the extensions already there and the database's owner. Fly keeps `plpgsql`, `pg_stat_monitor` and `pgaudit` in every database, and they are expected.
- `after-restore.sql` keeps one account, removes every other account, every session, reset link, assistant connection and undo entry, and sets the kept account's address. It refuses, changing nothing, in four cases:
  - no account has `keep_email`
  - that account has no password
  - `new_email` is not an address the app accepts
  - deleting the other accounts would also take a row of the kept account or a shared food

  To run it again, give the new address as both `keep_email` and `new_email`.

- `counts.sql` prints the row counts to compare on both sides, one line each.
- `start-over.sql` empties the production database again after a restore that moved the wrong thing. It drops only what the restore made and leaves every other extension. It refuses unless `confirm` names the database it runs on, when the database holds objects but not the app's tables, and when the role does not own what it would drop.

## The order

1. `counts.sql` on the laptop, with the local address.
2. `dump-local.sh` on the laptop.
3. `checks.sql` on production.
4. The restore of the dump on production, with psql.
5. `after-restore.sql` on production.
6. `counts.sql` on production, with the new address.

`start-over.sql` runs only to undo steps 4 and 5. After it, the order starts again at step 3.

## Rules

- Every SQL file stops at its first error and exits with a non-zero code. Any line with the word `error`, in any case, means the step failed and changed nothing, and the first such line names the cause. The database's errors read `ERROR:`, and `psql`'s own read `error:`.
- The dump holds password hashes. It is written outside the repository and readable by its owner only, and `.gitignore` ignores `hovimestari-*.sql` as well.
- `dump-local.sh` runs in the compose container by default. `GO_LIVE_SOURCE_URL`, `GO_LIVE_PG_DUMP` and `GO_LIVE_PSQL` point it at a Postgres outside Docker, with the same flags.
- CI's `restore` job runs these same files through the restore proof, described in [the backend README](../../apps/backend/README.md). It is the one run of `dump-local.sh` through real Docker. In the normal test run, `dumpLocal.db.test.ts` runs it through a stand-in `docker`, `checks.db.test.ts` runs the checks through `psql` on an empty database, and `afterRestore.db.test.ts` tests the clean-up's rules.
