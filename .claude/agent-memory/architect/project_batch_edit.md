---
name: Batch (cook) editing decisions
description: Artur overruled "a batch edit reaches every entry" on 2026-12-28; an edit changes one entry, by splitting its batch off, through PUT /entries/:id/cook
type: project
---

Edit batch changes only the entry it was opened from. A batch that feeds another entry (or a removed row) is split: the entry gets a new batch, the old one stays byte-equal. Design: `docs/design/batch-edit-one-entry.md`.

**Why:** the first design (2026-12-18) rewrote every entry, eaten and past, because FR-REC-13 said so by name and delete-and-relog did the same. Artur answered: "The whole idea of logging a batch is that batch is unique." He thinks of a batch as the thing on that one day, not as a shared pot. The fork sat in `TODO.md` for ten days in abstract words, and he only saw it when the report asked him directly.

**How to apply:** a write that reaches past days or other entries is asked with a worked example from his week ("Monday's edit also changes Tuesday"), not in terms of batches and entries. A requirement's literal text is weak evidence for a surprising side effect. Name a write by the thing the person has open, not by the shared row behind it: a repeat after a lost answer is then idempotent with no key, and an old server answers 404 where an extra body field would be stripped without a word.

Still true: one basis per batch, and a restore takes the batch's basis under `FOR SHARE`. The worktree may lack node_modules, and the pre-commit prettier hook then fails until `pnpm install --frozen-lockfile --offline`.
