---
name: A CHECK change needs a plain db:generate, not --custom
description: db:generate --custom writes an empty snapshot, so the next generate makes a second migration for the same CHECK
type: gotcha
---

Widening `assistant_changes_action` (gap slice c, 0016): `db:generate --custom` gave the hand-written SQL a snapshot without the new CHECK, so the next `db:generate` produced 0017 for the same change. After changing the CHECK in the schema, a plain `db:generate --name <name>` writes the same drop-and-add SQL and a correct snapshot. Use `--custom` only for SQL the schema cannot express, such as an owner change. Confirm with a second `db:generate` that says "No schema changes".
