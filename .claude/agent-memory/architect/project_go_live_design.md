---
name: Go-live design choices (2026-11-30)
description: Why fra and MPG Developer, sign-up allow list, the data move keeps own ids and matches shared rows, deploy after green CI, what only Artur can do
type: project
---

Design in `docs/design/go-live.md` (branch feat/go-live). Recommendations, all owner-vetoable:

- Region `fra` (Fly) + `fra1` (Vercel functions), because Managed Postgres is not offered in `arn` and Vercel has no ams. MPG Developer plan, PG 16, direct URL, so the pool's startup session settings keep working.
- Sign-up gate: `SIGNUP_ALLOWED_EMAILS`, required in production, `*` = anyone, refused before the existing-account check (403 `sign_up_closed`), Google create path too. Chosen over a closing switch because a household member needs no open window; also keeps the OFF licence question closed.
- Data move: operator CLI under `src/scripts/userData/`, export locally, sftp to the Fly machine, import there (DB password stays on Fly, same path as the Fineli runbook). **Own rows keep their UUIDs** (no remap, second run recognised by ids); shared rows matched: Fineli by fineli_id with equal values (strict stop), Fineli portions by (fineli_id, unit), OFF by barcode padded to 14 (inserted if missing). Target must be empty. Self-check compares read-service day totals and recipe figures before commit. A table guard test makes every new user-owned table declare moved or staying.
- Deploys: backend via `workflow_run` after green CI on master, inert until repo variable `DEPLOY_BACKEND=true`; web by Vercel Git; a one-deploy compatibility rule instead of gating.

**Why:** Artur: "not a production grade app", tests live and gives feedback often; he wants Claude to operate the app (writes on, Activity-sheet bug fixed first).

**How to apply:** a later design touching user-owned tables must update the data move's table list. If claude.ai connections 403 on /mcp, the planned fix is an `MCP_ALLOWED_ORIGINS` list, not dropping the Origin check.
