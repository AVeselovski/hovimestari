---
name: A new user-owned table or Me field touches files outside the backend
description: The places a new table, a new error code or a new Me field must also reach, found the hard way in the grocery list's G1
type: gotcha
---

Each of these failed the suite only after the feature itself was green:

- A new user-owned table: `seedOneOfEach.ts` (userCascade), and the go-live tools. `scripts/go-live/counts.sql` needs an `account:` line, and `afterRestore.db.test.ts` needs the table in MOVED. A column named `key`, `token`, `hash` or `secret` trips the secret-column test there; list it in NOT_SECRETS when it holds none.
- A new field on `MeSchema`: `apps/web/src/__tests__/helpers/auth.ts` (TEST_USER, for tsc), `apps/web/src/app/api/auth/__tests__/support.ts` (the grant fixture), and the exact `user` objects in `authFlow.db.test.ts`.
- A new error code: a line under `errors.<code>` in `apps/web/messages/en.json`, or the web's errorCopy test fails.
- `db:generate` flags go without `--`: `pnpm --filter @hovimestari/backend db:generate --custom --name <name>`. With `--`, drizzle-kit 0.31 stops with "Unrecognized options for command 'generate': --" (checked 2026-12-05). Regenerating a migration that is not live: delete its .sql, snapshot and journal entry, then `db:generate --name <same name>`.
- A key pattern shared by zod and a CHECK needs the canonical UUID shape, not `[0-9a-f-]{36}`: a loose pattern lets non-UUIDs reach a `uuid` column, which answers 500 (22P02).
