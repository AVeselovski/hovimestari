---
name: A db suite reporting "skipped" did not run
description: TEST_DATABASE_URL set with export in one Bash call is gone in the next; the db suites then skip quietly
type: gotcha
---

Each Bash call starts a fresh shell, so `export TEST_DATABASE_URL=...` does not carry over. A `*.db.test.ts` run then prints "N skipped" with no failure, which reads like a pass at a glance. Put the variable on the same command line as the test run, and read the Tests line for "skipped" before trusting it. Cost a round trip in G1's fix batch (2026-12-05).
