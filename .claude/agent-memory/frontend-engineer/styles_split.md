---
name: Styles split
description: The class recipes live in components/ui/styles/ by area; how the split was proven and the rules it set.
type: project
---

# Styles split

- `components/ui/styles.ts` became `components/ui/styles/` (index.ts plus one file per area). `@/components/ui/styles` and `../styles` resolve to `styles/index.ts` under tsc Bundler resolution, Jest (`@/` mapper) and the Next production build with no config change. The old file is deleted, so there is one source.
- The index re-exports with `export *`. A private piece two files share (`secondaryFill`) sits in `shared.ts`, which the index does not export, so the public name set stayed exactly what it was. Adding a new internal helper used by two files: put it there, not in an area file, or `export *` leaks it.
- Area files import siblings (`./base`, `./shared`), never `./index`, so no cycle.
- `rowBleedSheet` moved to `sheets.ts`, its only reader. `figuresLine*` moved into `figures/PerOneFiguresLine.tsx`, as `kindSlot`/`kindLine` sit in `KindMark.tsx`.
- Proof that cost nothing to repeat: a tsx script (`node node_modules/.pnpm/tsx@*/node_modules/tsx/dist/cli.mjs --tsconfig apps/web/tsconfig.json dump.mts <modules>`, an `.mts` file because tsx compiles `.ts` to CJS and refuses top-level await) dumping every export name and value to JSON, run on `git show <base>:…/styles.ts` and on the new index; plus the built CSS from `.next/static` hashed against a base-commit worktree build (`pnpm install --offline --frozen-lockfile` there takes seconds). Both were identical.
- Lines were moved by a script slicing the old file's line ranges, with a coverage check that every non-blank line landed exactly once. Hand-copying 900 lines of class strings invites a one-character slip.
