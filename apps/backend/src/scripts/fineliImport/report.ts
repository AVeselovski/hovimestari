import { fineliAisle, GROCERY_AISLES, type GroceryAisle } from "@hovimestari/types";
import type { ImportResult } from "./applyRelease.js";
import type { Release } from "./readRelease.js";
import type { NameDifference } from "./recipeCounts.js";
import { RECIPE_FILE } from "./recipeFile.js";

/** The credit the licence asks for, printed with every report. */
export const FINELI_CREDIT =
  "Food composition data: Fineli, Finnish Institute for Health and Welfare (THL), CC BY 4.0. THL does not produce or endorse Hovimestari.";

/** How many foods the "Most used" list names. */
export const REPORTED_MOST_USED = 5;

/**
 * With committed counts, whether their release's most used foods keep their
 * names in the folder's release. A warning, never a stop: the person decides.
 */
function nameLines(committedRelease: string, differences: NameDifference[]): string[] {
  if (differences.length === 0)
    return [`The most used foods of release ${committedRelease} have the same names in this release.`];
  return [
    `Warning: ${differences.length} of the most used foods of release ${committedRelease} are named differently in this release. ` +
      "An id that names another food here has the wrong counts. Check each:",
    ...differences.map(
      (d) =>
        `  ${d.fineliId}: "${d.committed}" in release ${committedRelease}, ` +
        (d.here === null ? "not in this release" : `"${d.here}" here`),
    ),
  ];
}

/**
 * The recipe counts block: where the counts came from, how many recipe rows
 * were water or salt, how many foods have a count, and the foods most
 * recipes use, by the name this release gives them.
 * With committed counts the block also says whether their release's most
 * used foods keep their names here, the check that an id still names the
 * same food in this release.
 */
function recipeLines(release: Release, result: ImportResult): string[] {
  const c = release.recipeCounts;
  if (c === null) return ["Recipe counts: none. Stored counts are left as they are."];
  const read = release.foods.length + release.skipped.length;
  const mostUsed = release.foods
    .filter((f) => f.recipeUses > 0)
    .sort((a, b) => b.recipeUses - a.recipeUses || a.name.localeCompare(b.name, "fi"))
    .slice(0, REPORTED_MOST_USED);
  return [
    c.from === "release"
      ? `Recipe counts: from ${RECIPE_FILE} in the folder (${c.rowsRead} rows read)`
      : `Recipe counts: committed counts of release ${c.release}. The folder has no ${RECIPE_FILE} and is ${release.label ? `release ${release.label}` : "an unnamed release"}`,
    // Only a folder's own file is counted here, so only it can show a release that names water and salt differently.
    ...(c.from === "release" ? [`Recipe rows left out as water or salt: ${c.rowsNotFood}`] : []),
    `Foods with a count: ${c.foodsWithCount} of ${read} read. Counts for ids not in this release: ${c.idsNotInRelease}`,
    ...(c.from === "committed" ? nameLines(c.release, c.namesThatDiffer) : []),
    "Most used:",
    ...mostUsed.map((f) => `  ${f.name} ${f.recipeUses}`),
    `Stored counts changed: ${result.recipeCountsChanged}`,
  ];
}

/** The aisles as the report names them, in a shop's walking order. */
const AISLE_NAMES: Record<GroceryAisle, string> = {
  produce: "Fruit and vegetables",
  bakery: "Bread",
  "meat-fish": "Meat and fish",
  dairy: "Dairy and eggs",
  frozen: "Frozen",
  pantry: "Pantry",
  drinks: "Drinks",
  other: "Other",
};

/**
 * The aisles block: how many foods read have a class, and the foods and the
 * recipe uses each aisle gets from the classes. A release without classes
 * puts every food in Other, which this block shows at once.
 */
function aisleLines(release: Release): string[] {
  const counts = new Map<GroceryAisle, { foods: number; uses: number }>(
    GROCERY_AISLES.map((a) => [a, { foods: 0, uses: 0 }]),
  );
  for (const f of release.foods) {
    const c = counts.get(fineliAisle(f.fineliType, f.fineliProcess, f.igClass, f.fuClass))!;
    c.foods++;
    c.uses += f.recipeUses;
  }
  const classed = release.foods.filter((f) => f.igClass !== null || f.fuClass !== null).length;
  return [
    `Foods given a class: ${classed} of ${release.foods.length}`,
    "Grocery aisles:",
    ...GROCERY_AISLES.map((a) => {
      const { foods, uses } = counts.get(a)!;
      return `  ${AISLE_NAMES[a]} ${foods} ${foods === 1 ? "food" : "foods"}, ${uses} recipe ${uses === 1 ? "use" : "uses"}`;
    }),
  ];
}

/**
 * The import report a person reads. The lines under "Foods read" partition
 * the release: every food read is counted exactly once, and the sum line
 * at the end says so. Retirements of foods the release no longer gives are
 * listed apart, because they are catalogue foods, not foods read.
 */
export function formatReport(dir: string, release: Release, result: ImportResult): string {
  const f = result.foods;
  const p = result.portions;
  const read = release.foods.length + release.skipped.length;
  const left = release.skipped.length;
  const leftOutRetired = result.retired.leftOut;
  const lines = [
    `Fineli import from ${dir}`,
    `Release: ${release.label ?? "no release number found in descript.txt"}`,
    `Encodings: ${Object.entries(release.encodings)
      .map(([file, encoding]) => `${file} ${encoding}`)
      .join(", ")}`,
    "",
    `Foods read: ${read}`,
    `  Added: ${f.inserted}`,
    `  Changed: ${f.updated}`,
    `  Unchanged: ${f.unchanged}`,
    `  Back after being retired: ${f.revived}`,
    `  Retired, the name now starts with "(arc)": ${f.archived}`,
    `  Left out: ${left}`,
    ...release.skipped.map((s) => `    ${s.fineliId} ${s.name ?? "(no name)"}: ${s.reason}`),
    `Of the foods read, ${release.foods.filter((x) => x.archived).length} are named "(arc)" and stay retired, out of search.`,
    "",
    "Retired from the catalogue:",
    `  No longer in the release: ${result.retired.absent}`,
    `  Still in the release, but without usable values: ${leftOutRetired.length}`,
    ...leftOutRetired.map((r) => `    ${r.fineliId} ${r.name}: ${r.reason}`),
    "",
    `Portions: ${p.inserted} added, ${p.updated} changed, ${p.unchanged} unchanged, ${p.removed} removed`,
    ...Object.entries(release.skippedPortions).map(([reason, count]) => `  Left out, ${reason}: ${count}`),
    "",
    ...recipeLines(release, result),
    "",
    ...aisleLines(release),
    "",
    `Names changed in case only: ${result.namesChangedInCaseOnly}`,
    result.renamed.length === 0
      ? "Renamed under the same id: none"
      : `Renamed under the same id: ${result.renamed.length}. Check that each is still the same food.`,
    ...result.renamed.map((r) => `  ${r.fineliId}: "${r.from}" is now "${r.to}"`),
    "",
    `${read} read = ${f.inserted} added + ${f.updated} changed + ${f.unchanged} unchanged + ${f.revived} back + ${f.archived} newly "(arc)" + ${left} left out`,
    result.dryRun ? "Dry run: nothing was written." : "Written to the database.",
    FINELI_CREDIT,
  ];
  return lines.join("\n");
}
