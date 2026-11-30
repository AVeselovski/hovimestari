# Moving the local database to production

These files move the whole local database to the empty production database once, before the backend's first deploy. A person follows the steps in [the move runbook](../../docs/setup/move-your-data.md). This page says what each file is.

## The files

- `dump-local.sh` dumps the local database to a file outside the repository. It first checks the database's migrations against this checkout and refuses one that is behind or ahead.
- `checks.sql` checks the empty production database before the restore. Each line reads OK or STOP, and any STOP ends it with an error.
- `after-restore.sql` keeps one account, removes every other account, every session, reset link, assistant connection and undo entry, and sets the kept account's address. It refuses, changing nothing, when the account is missing or has no password.
- `counts.sql` prints the row counts to compare on both sides, one line each.
- `start-over.sql` empties the production database again after a restore that moved the wrong thing. It refuses unless `confirm` names the database it runs on.

## The order

1. `counts.sql` on the laptop, with the local address.
2. `dump-local.sh` on the laptop.
3. `checks.sql` on production.
4. The restore of the dump on production, with psql.
5. `after-restore.sql` on production.
6. `counts.sql` on production, with the new address.

`start-over.sql` runs only to undo steps 4 and 5. After it, the order starts again at step 3.

## Rules

- Every SQL file stops at its first error and exits with a non-zero code. Any line with `ERROR` means the step failed, and the first such line names the cause.
- The dump holds password hashes. It is written outside the repository and readable by its owner only.
- `dump-local.sh` runs in the compose container by default. `GO_LIVE_SOURCE_URL`, `GO_LIVE_PG_DUMP` and `GO_LIVE_PSQL` point it at a Postgres outside Docker, with the same flags.
- CI's `restore` job runs these same files through the restore proof, described in [the backend README](../../apps/backend/README.md). `afterRestore.db.test.ts` tests the clean-up's rules in the normal test run.
