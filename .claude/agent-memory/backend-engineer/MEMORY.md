# backend-engineer memory

- [Stamp a feature doc after the formatter](stamp-after-format.md): prettier reflows doc tables at commit, which changes the app rules stamp.
- [A new MCP tool must be named in several places](new-tool-lists.md): the hand-kept tool lists and counts, and the recorded-file mock in writesOff.test.ts.
- [Editing the web catalog](web-catalog-edits.md): no-break spaces in en.json, and `next typegen` before `tsc` sees a new key.
- [A new user-owned table or Me field touches files outside the backend](new-user-table.md): go-live counts, auth fixtures, the error catalog, and db:generate flags without `--`.
- [A db suite that prints skipped did not run](db-suites-skip.md): set TEST_DATABASE_URL on the same command line as the test run.
- [Weakening a recorded write's user lock may survive every test](lock-mutations.md): the service's own lock hides it, hold the call open to prove it.
- [A web helper given its translator binds it to a typed alias](web-orphan-translator.md): or the orphan-keys sweep calls its keys orphans.
- [A CHECK change needs a plain db:generate](custom-migration-snapshot.md): `--custom` leaves the snapshot behind, and the next generate repeats the change.
