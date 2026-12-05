---
name: Design review checks that found real defects
description: Checks that caught defects in a design doc before code: shared-types import cycles, schema fields the device needs, old builds meeting new enum values
type: feedback
---

When a design adds a module to `packages/types`, draw the import graph. A schema value used at top level in both directions (days.ts <-> gap.ts) is a TDZ crash under ESM. Split the shared piece into a third module. When a design adds an enum value the web renders (change-record actions, entry kinds), check what an older web build does with an unknown value. An exhaustive `never` switch returns the raw value at runtime and can crash the consumer. A guard has to ship one deploy before the value. When the device "recomputes" a server answer, check that the answer carries every input the recomputation needs, not just the result.

**Why:** found in the review of the gap design (2026-12-05). A careful read of the prose missed all three.

**How to apply:** for every new shared schema, list what imports it. For every new enum value, grep its exhaustive switches on the web. For every device-side recompute, match the function's arguments to the answer's fields.
