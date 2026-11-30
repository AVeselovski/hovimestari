// The one clock of the restore proof. Every read before and after the move
// runs at this instant, so the two reads can be compared byte for byte. The
// seeded week lies before it, and before any real date the proof runs on, so
// every day of it reads as past to the restored server too.

export const FIXED_NOW = new Date("2026-11-28T10:00:00Z");
export const TIME_ZONE = "Europe/Helsinki";
/** The seeded week, Monday to Sunday. */
export const WEEK = ["2026-11-16", "2026-11-17", "2026-11-18", "2026-11-19", "2026-11-20", "2026-11-21", "2026-11-22"];
