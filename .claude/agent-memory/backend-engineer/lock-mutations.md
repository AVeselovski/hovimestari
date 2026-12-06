# Weakening a recorded write's user lock may survive every test

G2 (2026-12-05): changing `recordedSetGroceryDays`' user lock from "no key update" to "key share" passed every suite. The service's own `FOR NO KEY UPDATE` still queues two creates, and `FOR NO KEY UPDATE` does not conflict with `FOR KEY SHARE`, so only the record's before-read can go stale. Do not count a lock as tested because a race test passes: hold the first call open inside the service (`serviceHolder` in writeReplays.db.test.ts) to prove it. Filed in TODO.md.
