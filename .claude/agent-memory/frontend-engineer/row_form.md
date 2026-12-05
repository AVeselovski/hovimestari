---
name: Row form (full-bleed rows)
description: Why the row form is built the way it is, and the traps met building it.
type: project
---

# Row form, slice 1 of the UI feedback design

- **The wash is the main control's `::before`, placed on the `<li>`** (`listRow` is `relative isolate`, the control is not positioned). Artur's iPhone washes on the control's own `:active`, and `:has(:active)` is not trusted there (review 1). Do not move the wash to the `<li>` or use `:has()`.
- **The bleed is a variable pair set by the container** (`--row-bleed-l/-r`): `PageContainer`, `sheetPopupShape`, `cardPadClass`. A list only reads it (`rowList`). Only the outermost list takes `rowList`, or a nested list bleeds twice (R2-4).
- **A second control grows its hit area into the gutter but washes only an inner 44 px span** (`rowControlWash`, `control-*` variants keyed on `[data-row-control]`). Washing the whole button would paint the gutter too.
- **A second control's send never washes the row** (coordinator decision after ui-validation: one row form behaves one way). Only the control's ring turns in its shape. `rowMain` washes on its own `aria-busy` only, and nothing sets `data-busy` any more. The busy whole-row wash is for a main control's own send (FoodRow).
- **No gap on a `<li>` with a second control.** The control pads its own side (`pl-2`, the mark's `pr-1`), so the strip between body and control presses the control. The shared `expectRowList` helper (`src/__tests__/helpers/rowForm.ts`) fails on a `gap-` there.
- **`rowControlProps(className)` is a function, not a spread object**, so a caller adds its classes and the attribute in one go.
- **`rowBleedBox`** is the recipe for a surface that must cover bleeding rows (the sticky DayHeader) or a section rule that must run with them. Without it the header showed row rule stubs and a pressed row's wash at both screen edges.
- **Text buttons in rows take no 44 px shape.** Restore uses `rowControlButtonShape` with `px-5`, because master's `btnSecondary` `px-5` beat its own `px-3` in the cascade, and the text x must not move. Put back keeps `btnText`.
- **Mutation runs:** a jest path containing `(app)` must be regex-escaped, or the run matches no test and reads as a bogus red.
- **Local browser pass:** the database must be created `encoding 'UTF8' template template0`, or the first migration refuses it (SQL_ASCII default here), and `drizzle-kit migrate` fails silently. Migrate through drizzle-orm's `migrate()` to see the error. `NEXT_PUBLIC_API_URL` is baked at build time: rebuild the web with the env before `next start`.
- **The week table cannot bleed by margins alone.** It widens by `rowListTable`, the day `<col>` gets `+ var(--row-bleed-l)`, and a trailing edge `<col>` as wide as the bleed is spanned by each row's last cell (`EDGE_SPAN`, `EDGE_CELL` in `weekCells.ts`). Without the edge col, auto layout redistributes the content columns.
- **A two-state trailing slot must be one class in both states.** IngredientRows' chevron slot and Put back both use `rowTrailSlotEdge`, and the body pads only its start (`rowEdgeStart`) when the slot is there. CookSheet's test compares the slot's classes across states.
- **Tests that asserted the old look** (`FoodRow` busy `bg-surface-raised`, WeekSheet `w-12` day col) were rewritten to assert the same property through the new markup.
- **Measuring**: library segments are `role="tab"`, the search field is `input[inputmode="search"]`, FoodDetail's portions are reached through the log sheet's favourites (the Library opens OwnFoodSheet). StartPortions needs an Open Food Facts lookup with portions and cannot be measured offline.
