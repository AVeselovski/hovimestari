---
name: Batch (cook) editing decisions
description: A batch edit reaches every serving of that batch (Artur, final word 2026-12-28); the one-entry route stays for a later choice at the edit
type: project
---

Edit batch changes the whole batch: every entry from it, eaten and planned, on any day, and no entry of another batch. Way: `PUT /cooks/:id`. `PUT /entries/:id/cook` changes one entry by splitting its batch off, has no caller on screen now, and waits for the choice "this serving or the whole batch" (`TODO.md`). Design: `docs/design/batch-edit-one-entry.md`, "What now holds".

**Why:** it was built whole (2026-12-18), turned to one entry (#146) and back within one day. Artur had said "when I edit a logged batch, I want to edit that entry only", without knowing that one pot's servings can stand on several days. He feared that separate batches of one recipe changed each other. The one-entry version was live for a few hours.

**How to apply:** when he answers against a rule, check first that he knows the thing the rule is about. Ask with a worked example from his week that names how he would get there on screen ("one pot, Add servings on another day, Monday and Tuesday"), and say what does not happen too. An answer to a question he misread costs two pull requests.

Still true: one basis per batch, and a restore takes the batch's basis under `FOR SHARE`.
