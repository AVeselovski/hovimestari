---
name: Go-live design choices (2026-11-30)
description: Why fra and MPG Developer, sign-up allow list, the data move is a full pg_dump restore plus clean-up SQL (not a per-account tool), deploy only the green tip of master
type: project
---

Design in `docs/design/go-live.md` (branch feat/go-live), amended after review round 1. Recommendations, all owner-vetoable:

- Region `fra` (Fly) + `fra1` (Vercel functions): Managed Postgres is not offered in `arn`, Vercel has no ams. MPG Developer, PG 16, role `fly-user`, db `fly-db`, direct URL, so the pool's startup session settings keep working.
- Sign-up gate: `SIGNUP_ALLOWED_EMAILS`, required in production, `*` = anyone, checked before the existing-account check, Google create path too. Sign-in never consults it.
- **Data move (orchestrator's ruling after review):** plain `pg_dump` from the compose container (PG 16, `--no-owner --no-privileges --no-comments`), restored with `fly mpg connect -f ... -- -q --single-transaction` into the empty DB **before the first deploy**, so the release command finds `drizzle.__drizzle_migrations` complete. Then committed `scripts/go-live/after-restore.sql` deletes other users, tokens, reset links, connections (changes cascade), removed_entries, and can change the address (the app has no change-of-address screen). CI job `restore` proves it byte-for-byte via read services into a DB owned by a non-superuser role.
- My first draft's per-account export/import tool was rejected for go-live: its Fineli matching broke on foods retired locally that a fresh release import lacks (review blocker X1). Its design, with the fix, lives in the doc's appendix.
- Deploys: `workflow_run` after green CI, no path filter, skip unless head_sha is still the tip of master, job-level concurrency.

**Why:** Artur: "not a production grade app". The orchestrator applied the requirements-vs-solution rule to my own tool: when the target is empty, the simplest mechanism wins.

**How to apply:** for a first move into an empty database, weigh a whole-database restore before designing a merge tool. Check mechanisms against the simplest one, including my own proposals. If claude.ai 403s on /mcp, the planned fix is an `MCP_ALLOWED_ORIGINS` list.
