// ---------------------------------------------------------------------------
// Shared class recipes. One theme reaches every primitive through these, so
// a view composes recipes and tokens and never repeats a raw value. The
// tokens they use live in src/app/globals.css (docs/app/colors.md).
//
// Solid surfaces only: no glass, no blur, no decorative shadow.
//
// One file per area, all read through this index as `@/components/ui/styles`.
// A recipe file that builds on another's recipe imports that sibling file,
// never this index, so no import runs in a circle. `shared.ts` holds pieces
// two files share and is not exported here. A view imports this index and
// never a file inside the folder.
// ---------------------------------------------------------------------------

export * from "./base";
export * from "./buttons";
export * from "./camera";
export * from "./cards";
export * from "./chips";
export * from "./fields";
export * from "./lists";
export * from "./rows";
export * from "./segmented";
export * from "./sheets";
export * from "./toasts";
