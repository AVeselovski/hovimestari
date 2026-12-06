# A new MCP tool must be named in several places

Adding a tool (R3a, 2026-11-20) failed four suites in the full run that the tool's own suite never touched. Every list below names each tool or counts them, by hand, on purpose:

- `src/mcp/__tests__/registries.test.ts`: the counts and the write tools in order.
- `src/mcp/__tests__/readToolSupport.ts`: `READ_TOOL_NAMES`.
- `src/mcp/__tests__/router.test.ts`: the destructive write tools by name. Counts there and in `writesOff.test.ts` and `readTools.db.test.ts` were dropped in G2 (2026-12-06), so `registries.test.ts` holds the only pin.
- `src/mcp/__tests__/writesOff.test.ts`: a NEW `services/writes/recorded/*.ts` file must be mocked there with all its exports, or the suite fails to load ("does not provide an export named goneAsNull").
- `src/mcp/__tests__/importBoundary.test.ts` and `services/writes/recorded/__tests__/screenPath.test.ts`: the lists of write tool files and recorded files.
- `src/scripts/mcpSmoke/checks.ts`: `READ_TOOL_NAMES` and `WRITE_TOOL_NAMES`, in registry order.

Grep for the last tool's name before the first full run.

A new recorded file also goes in the record's CHECK through `db:generate`, since the action enum feeds it.

The sentence of what a writing key can change, the first line of `WRITE_RULES`, is pinned word for word in both `appRules.test.ts` and `batchName.test.ts`.
