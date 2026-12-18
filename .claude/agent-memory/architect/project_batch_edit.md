---
name: Batch (cook) editing decisions
description: Why a batch edit reaches eaten past entries, and why restore reads the cook's basis instead of the edit rewriting removed_entries
type: project
---

A batch edit (PUT /cooks/:id, update_cook) rewrites every entry from the batch, eaten and past included. Owner asked for editing on 2026-12-18 after delete-and-relog pain; FR-REC-13 names every entry. This closed recipes.md decision 0.2, which TODO.md held open.

**Why:** the owner's own workaround (delete and relog) already rewrote past days; a batch is the day's record, not a library source.

Restore of an entry with a cook_id takes the cook's current basis (cook FOR SHARE), rather than the edit patching removed_entries JSON: the latter leaves remove/restore races open whatever the statement order.

**How to apply:** any later change to batches or restore keeps the one-basis-per-batch invariant through the cook row. Also: the worktree may lack node_modules, so the pre-commit prettier hook fails until `pnpm install --frozen-lockfile --offline`.
